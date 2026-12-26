"""Dépôts Mobile Money via MoneyFusion (payin seulement, aucun retrait).

Le solde n'est crédité qu'après relecture du statut chez MoneyFusion :
le contenu du webhook n'est jamais cru.
"""

from __future__ import annotations

import logging
import uuid
from datetime import UTC, datetime, timedelta
from decimal import ROUND_DOWN, Decimal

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
STATUS_URL = "https://www.pay.moneyfusion.net/paiementNotif/{token}"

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


async def create_order(
    advertiser_id: uuid.UUID, *, amount_fcfa: int, country: str, operator: str, phone: str, name: str
) -> dict:
    if not settings.MONEYFUSION_PAYIN_URL:
        raise ConfigurationError("Mobile Money deposits are not configured.")
    if operator not in COUNTRIES.get(country, []):
        raise ValidationError("Unsupported country or operator.")
    if not settings.MOMO_MIN_DEPOSIT_FCFA <= amount_fcfa <= settings.MOMO_MAX_DEPOSIT_FCFA:
        raise ValidationError(
            f"Amount must be between {settings.MOMO_MIN_DEPOSIT_FCFA} and {settings.MOMO_MAX_DEPOSIT_FCFA} FCFA."
        )
    order_id = uuid.uuid4()
    amount_usd = (Decimal(amount_fcfa) / settings.FCFA_PER_USDT_DEPOSIT).quantize(Decimal("0.01"), ROUND_DOWN)
    public = settings.PUBLIC_BASE_URL.rstrip("/")
    payload = {
        "totalPrice": amount_fcfa,
        "article": [{"Recharge AdsKinz": amount_fcfa}],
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
        async with httpx.AsyncClient(timeout=20) as client:
            response = await client.get(STATUS_URL.format(token=order.token))
        response.raise_for_status()
        data = response.json().get("data") or {}
        order.status = str(data.get("statut") or "pending")[:16]
        if order.status != "paid":
            return False
        if Decimal(str(data.get("Montant") or 0)) < order.amount_fcfa:
            logger.error("momo.amount_mismatch order=%s paid=%s", order.id, data.get("Montant"))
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
    """Rattrape les webhooks manqués (3 derniers jours)."""
    stmt = select(MomoOrder.id).where(
        MomoOrder.processed.is_(False),
        MomoOrder.status.not_in(["failure", "no paid"]),
        MomoOrder.created_at >= datetime.now(UTC) - timedelta(days=3),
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
