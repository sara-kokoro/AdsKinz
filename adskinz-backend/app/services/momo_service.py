"""Dépôts Mobile Money via MoneyFusion (payin seulement, aucun retrait).

Le solde n'est crédité qu'après relecture du statut chez MoneyFusion :
le contenu du webhook n'est jamais cru.
"""

from __future__ import annotations

import logging
import uuid
from datetime import UTC, datetime, timedelta
from decimal import ROUND_DOWN, ROUND_UP, Decimal

import httpx
from sqlalchemy import select

from app.config import settings
from app.core.enums import DepositStatus
from app.core.errors import ConfigurationError, ValidationError
from app.database import session_scope
from app.models.accounts import Advertiser
from app.models.finance import Deposit, MomoOrder
from app.schemas.billing import NETWORK_LABELS
from app.services import billing_service, email_service

logger = logging.getLogger(__name__)

NETWORK_LABELS["momo"] = "Mobile Money"
# Deux adresses de statut : celle de la documentation, puis celle déjà utilisée par le relais.
STATUS_URLS = (
    "https://www.pay.moneyfusion.net/paiementNotif/{token}",
    "https://payin.moneyfusion.net/api/v1/pay/payment/{token}",
)
GIVE_UP_AFTER = timedelta(hours=1)  # ensuite : webhook tardif ou support


async def fetch_status(token: str) -> dict:
    async with httpx.AsyncClient(timeout=20, follow_redirects=True) as client:
        for url in STATUS_URLS:
            try:
                response = await client.get(url.format(token=token))
                response.raise_for_status()
                data = response.json().get("data")
                if isinstance(data, dict) and data.get("statut"):
                    return data
                logger.warning("momo.status_unreadable url=%s body=%s", url.split("{")[0], response.text[:300])
            except (httpx.HTTPError, ValueError, AttributeError) as exc:
                logger.warning("momo.status_failed url=%s error=%s", url.split("{")[0], exc)
    raise RuntimeError("MoneyFusion status unavailable")

COUNTRIES: dict[str, list[str]] = {
    "SN": ["Orange Money", "Free Money", "Wave", "Expresso", "Wizall"],
    "TG": ["T-Money", "Moov Money"],
    "BJ": ["MTN", "Moov Money"],
    "BF": ["Orange Money", "Moov Money"],
    "ML": ["Orange Money", "Moov Money"],
    "CM": ["Orange Money", "MTN"],
    "GA": ["Airtel Money", "Moov Money"],
    "NE": ["Airtel Money", "Amana", "Zamanicash", "Moov Money", "Nita"],
    "CG": ["MTN Money"],
    "CD": ["Airtel Money", "Orange Money", "M-Pesa", "Africell"],
    "GN": ["Orange Money", "MTN", "Kulu", "Soutra Money"],
    "TD": ["Airtel Money", "Moov Money"],
    "GH": ["Airtel", "MTN", "Telecel"],
    "KE": ["Airtel Money", "M-Pesa"],
    "CF": ["Orange Money"],
    "GW": ["Orange Money"],
}


LOCAL_CURRENCIES = {"GH": "GHS", "KE": "KES", "GN": "GNF", "CD": "CDF"}


async def create_order(
    advertiser_id: uuid.UUID, *, amount_fcfa: int, country: str, operator: str, phone: str, name: str
) -> dict:
    if not settings.MONEYFUSION_PAYIN_URL:
        raise ConfigurationError("Mobile Money deposits are not configured.")
    if operator not in COUNTRIES.get(country, []):
        raise ValidationError("Unsupported country or operator.")
    # « amount » est saisi dans la monnaie du pays ; MoneyFusion est appelé en FCFA.
    amount = amount_fcfa
    currency = LOCAL_CURRENCIES.get(country, "XOF")
    rate = Decimal(
        settings.FCFA_PER_USDT_DEPOSIT if currency == "XOF" else settings.LOCAL_DEPOSIT_RATES[currency]
    )
    amount_usd = (Decimal(amount) / rate).quantize(Decimal("0.01"), ROUND_DOWN)
    amount_fcfa = amount if currency == "XOF" else int(amount_usd * settings.FCFA_PER_USDT_DEPOSIT)
    if not settings.MOMO_MIN_DEPOSIT_FCFA <= amount_fcfa <= settings.MOMO_MAX_DEPOSIT_FCFA:
        raise ValidationError("Amount out of the allowed range (minimum 1 $).")
    factor = 1 + settings.MOMO_DEPOSIT_FEE_RATE
    total_fcfa = int((amount_fcfa * factor).to_integral_value(ROUND_UP))
    local_total = int((amount * factor).to_integral_value(ROUND_UP))
    order_id = uuid.uuid4()
    public = settings.PUBLIC_BASE_URL.rstrip("/")
    payload = {
        "totalPrice": total_fcfa,
        "article": [{"Recharge AdsKinz": total_fcfa}],
        "personal_Info": [{"orderId": str(order_id), "country": country, "operator": operator}],
        "numeroSend": phone,
        "nomclient": name,
        "return_url": f"{public}/app/wallet/recharger?momo=1",
        "webhook_url": f"{settings.PUBLIC_API_BASE_URL.rstrip('/')}/billing/momo-webhook",
    }
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.post(
                settings.MONEYFUSION_PAYIN_URL,
                json=payload,
                headers={"Origin": public, "Referer": f"{public}/"},
            )
        data = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        logger.error("momo.create_failed error=%s", exc)
        raise ValidationError("The payment page could not be created. Try again later.") from exc
    token, url = data.get("token"), data.get("url")
    if not data.get("statut") or not token or not url:
        logger.error("momo.create_refused message=%s", data.get("message"))
        raise ValidationError("The payment page could not be created. Try again later.")
    async with session_scope() as session:
        session.add(
            MomoOrder(
                id=order_id, advertiser_id=advertiser_id, amount_fcfa=amount_fcfa,
                amount_usd=amount_usd, country=country, operator=operator, phone=phone, token=token,
                total_fcfa=total_fcfa, currency=currency, local_total=local_total,
            )
        )
    return {"payment_url": url}


async def process_order(order_id: uuid.UUID) -> bool:
    """Relit le statut chez MoneyFusion et crédite une seule fois (ligne verrouillée)."""
    async with session_scope() as session:
        order = (
            await session.execute(select(MomoOrder).where(MomoOrder.id == order_id).with_for_update())
        ).scalar_one_or_none()
        if order is None or order.processed:
            return False
        data = await fetch_status(order.token)
        order.status = str(data.get("statut") or "pending")[:16]
        if order.status != "paid":
            return False
        # MoneyFusion peut renvoyer le montant NET de ses frais (ex. 601 pour 620).
        # Le prix est fixé par notre serveur, le payeur ne peut pas le modifier.
        expected = order.total_fcfa or order.amount_fcfa
        paid = Decimal(str(data.get("Montant") or 0))
        fees = Decimal(str(data.get("frais") or 0))
        if paid + fees < expected and paid < expected * Decimal("0.95"):
            logger.error("momo.amount_mismatch order=%s paid=%s fees=%s", order.id, paid, fees)
            return False
        advertiser = await session.get(Advertiser, order.advertiser_id, with_for_update=True)
        if advertiser is None:
            return False
        deposit = Deposit(
            advertiser_id=advertiser.id,
            network="momo",
            derived_address="moneyfusion",
            gross_amount_usd=order.amount_usd,
            fee_usd=Decimal("0"),
            amount_usd=order.amount_usd,
            tx_hash=f"momo:{order.token}"[:128],
            confirmations=1,
            status=DepositStatus.CONFIRMED.value,
            confirmed_at=datetime.now(UTC),
            credited=True,
        )
        session.add(deposit)
        await session.flush()
        await billing_service.credit_deposit(
            session, advertiser=advertiser, net_amount=order.amount_usd,
            reference_id=deposit.id, network="momo",
        )
        order.processed = True
        email, amount = advertiser.email, order.amount_usd
    await email_service.send_deposit_confirmed(email, amount=amount, network="momo", fee=Decimal("0"))
    return True


async def handle_webhook(token: str) -> None:
    async with session_scope() as session:
        order_id = (
            await session.execute(select(MomoOrder.id).where(MomoOrder.token == token))
        ).scalar_one_or_none()
    if order_id is not None:
        await process_order(order_id)  # une erreur remonte : MoneyFusion peut renvoyer


async def process_pending(advertiser_id: uuid.UUID | None = None) -> int:
    """Rattrape les webhooks manqués (paiements de moins d'une heure)."""
    stmt = select(MomoOrder.id).where(
        MomoOrder.processed.is_(False),
        MomoOrder.status != "failure",
        MomoOrder.created_at >= datetime.now(UTC) - GIVE_UP_AFTER,
    )
    if advertiser_id is not None:
        stmt = stmt.where(MomoOrder.advertiser_id == advertiser_id)
    async with session_scope() as session:
        ids = (await session.execute(stmt.order_by(MomoOrder.created_at.desc()).limit(50))).scalars().all()
    credited = 0
    for order_id in ids:
        try:
            credited += await process_order(order_id)
        except Exception:  # noqa: BLE001
            logger.exception("momo.process_failed order=%s", order_id)
    return credited


def view(order: MomoOrder) -> dict:
    if order.processed:
        state = "credited"
    elif order.status == "failure":
        state = "cancelled"
    elif order.created_at < datetime.now(UTC) - GIVE_UP_AFTER:
        state = "expired"
    else:
        state = "pending"
    return {
        "id": str(order.id), "kind": "momo", "status": state, "network": "momo",
        "operator": order.operator, "country": order.country, "phone": order.phone,
        "amountUsd": float(order.amount_usd), "currency": order.currency,
        "localTotal": order.local_total or order.amount_fcfa,
        "createdAt": order.created_at.isoformat(), "confirmations": None, "required": None, "txHash": None,
    }
