"""Paymento hosted checkout: USDC ETH, USDT ETH, USDT SOL and Bitcoin."""

from __future__ import annotations

import hashlib
import hmac
import json
import logging
import uuid
from datetime import UTC, datetime, timedelta
from decimal import Decimal

import httpx
from sqlalchemy import select

from app.config import settings
from app.core.enums import DepositStatus
from app.core.errors import AuthenticationError, ConfigurationError, ValidationError
from app.database import session_scope
from app.models.accounts import Advertiser
from app.models.finance import Deposit, PaymentoOrder
from app.schemas.billing import NETWORK_LABELS
from app.services import billing_service, email_service

logger = logging.getLogger(__name__)

NETWORKS = {
    "usdc_eth": ("USDC (Ethereum)", "USDC"),
    "usdt_eth": ("USDT (Ethereum)", "USDT"),
    "usdt_sol": ("USDT (Solana)", "USDT"),
    "btc": ("Bitcoin (BTC)", "BTC"),
}
NETWORK_LABELS.update({key: label for key, (label, _) in NETWORKS.items()})

APPROVED = 8
MAX_DEPOSIT_USD = Decimal("10000")


def enabled() -> bool:
    return bool(settings.PAYMENTO_API_KEY and settings.PAYMENTO_SECRET_KEY)


def min_amount(network: str) -> Decimal:
    return settings.BTC_MIN_DEPOSIT_USD if network == "btc" else settings.PAYMENTO_MIN_DEPOSIT_USD


def network_items() -> list[dict]:
    if not enabled():
        return []
    return [
        {"id": key, "label": label, "asset": asset, "provider": "paymento",
         "min_deposit": float(min_amount(key))}
        for key, (label, asset) in NETWORKS.items()
    ]


async def _post(path: str, payload: dict) -> dict:
    async with httpx.AsyncClient(timeout=20) as client:
        response = await client.post(
            f"{settings.PAYMENTO_BASE_URL.rstrip('/')}{path}",
            json=payload,
            headers={"Api-Key": settings.PAYMENTO_API_KEY, "Accept": "application/json"},
        )
    response.raise_for_status()
    return response.json()


def ipn_url() -> str:
    return f"{settings.PUBLIC_API_BASE_URL.rstrip('/')}/billing/paymento-ipn"


async def register_ipn() -> bool:
    """Tell Paymento where to send payment notifications (stored per store)."""
    if not enabled():
        return False
    data = await _post("/payment/settings", {"ipN_URL": ipn_url(), "ipN_Method": 1})
    if not data.get("success"):
        raise ConfigurationError(f"Paymento refused the IPN URL: {data.get('message')}")
    return True


async def create_order(advertiser_id: uuid.UUID, network: str, amount: Decimal) -> dict:
    if not enabled():
        raise ConfigurationError("Paymento deposits are not configured.")
    if network not in NETWORKS:
        raise ValidationError("Unsupported deposit network.")
    amount = amount.quantize(Decimal("0.01"))
    if not min_amount(network) <= amount <= MAX_DEPOSIT_USD:
        raise ValidationError(
            f"Amount must be between {min_amount(network)} and {MAX_DEPOSIT_USD} USD."
        )
    order_id = uuid.uuid4()
    data = await _post(
        "/payment/request",
        {
            "fiatAmount": str(amount),
            "fiatCurrency": "USD",
            "orderId": str(order_id),
            "returnUrl": f"{settings.PUBLIC_BASE_URL.rstrip('/')}/app/wallet/recharger",
            "riskSpeed": 1,
        },
    )
    token = data.get("body")
    if not data.get("success") or not token:
        logger.error("paymento.request_refused message=%s", data.get("message"))
        raise ValidationError("The payment page could not be created. Try again later.")
    async with session_scope() as session:
        session.add(
            PaymentoOrder(
                id=order_id, advertiser_id=advertiser_id, network=network,
                amount_usd=amount, token=token,
            )
        )
    return {"payment_url": f"https://app.paymento.io/gateway?token={token}"}


async def handle_callback(body: bytes, signature: str) -> None:
    """Authenticate, store durably, then process (order required by Paymento)."""
    expected = hmac.new(
        settings.PAYMENTO_SECRET_KEY.encode(), body, hashlib.sha256
    ).hexdigest().upper()
    if not settings.PAYMENTO_SECRET_KEY or not hmac.compare_digest(
        expected.encode(), signature.encode()
    ):
        raise AuthenticationError("Invalid Paymento signature.")
    token = str(json.loads(body).get("Token") or "")
    async with session_scope() as session:
        order = (
            await session.execute(select(PaymentoOrder).where(PaymentoOrder.token == token))
        ).scalar_one_or_none()
        if order is None:
            logger.warning("paymento.unknown_token")
            return
        order.callback_received_at = datetime.now(UTC)
        order_id = order.id
    try:
        await process_order(order_id)
    except Exception:  # noqa: BLE001 - stored, the scheduler retries it
        logger.exception("paymento.process_failed order=%s", order_id)


def _network_from(settlement: dict, default: str) -> str:
    asset = str(settlement.get("asset") or "").upper()
    standard = str(settlement.get("standard") or "").upper()
    if asset == "BTC":
        return "btc"
    return {
        ("USDC", "ERC20"): "usdc_eth",
        ("USDT", "ERC20"): "usdt_eth",
        ("USDT", "SPL"): "usdt_sol",
    }.get((asset, standard), default)


async def process_order(order_id: uuid.UUID) -> bool:
    """Verify one order with Paymento and credit it once. Row-locked."""
    async with session_scope() as session:
        order = (
            await session.execute(
                select(PaymentoOrder).where(PaymentoOrder.id == order_id).with_for_update()
            )
        ).scalar_one_or_none()
        if order is None or order.processed:
            return False
        data = await _post("/payment/verify", {"token": order.token})
        body = data.get("body") or {}
        order.status = int(body.get("orderStatus") or 0)
        if not data.get("success") or order.status != APPROVED:
            return False
        advertiser = await session.get(Advertiser, order.advertiser_id, with_for_update=True)
        if advertiser is None:
            return False
        settlement = body.get("settlement") or {}
        deposit = Deposit(
            advertiser_id=advertiser.id,
            network=_network_from(settlement, order.network),
            derived_address=str(settlement.get("toAddress") or "paymento")[:128],
            gross_amount_usd=order.amount_usd,
            fee_usd=Decimal("0"),
            amount_usd=order.amount_usd,
            tx_hash=f"paymento:{order.token}"[:128],
            confirmations=1,
            status=DepositStatus.CONFIRMED.value,
            confirmed_at=datetime.now(UTC),
            credited=True,
        )
        session.add(deposit)
        await session.flush()
        await billing_service.credit_deposit(
            session, advertiser=advertiser, net_amount=order.amount_usd,
            reference_id=deposit.id, network=deposit.network,
        )
        order.processed = True
        email, amount, network = advertiser.email, order.amount_usd, deposit.network
    await email_service.send_deposit_confirmed(email, amount=amount, network=network, fee=Decimal("0"))
    return True


async def process_pending(advertiser_id: uuid.UUID | None = None) -> int:
    """Without an advertiser: retry stored callbacks. With one: its "Verify" button."""
    if not enabled():
        return 0
    stmt = select(PaymentoOrder.id).where(
        PaymentoOrder.processed.is_(False),
        PaymentoOrder.created_at >= datetime.now(UTC) - timedelta(days=3),
    )
    if advertiser_id is None:
        stmt = stmt.where(PaymentoOrder.callback_received_at.is_not(None))
    else:
        stmt = stmt.where(PaymentoOrder.advertiser_id == advertiser_id).limit(10)
    async with session_scope() as session:
        ids = (await session.execute(stmt)).scalars().all()
    credited = 0
    for order_id in ids:
        try:
            credited += await process_order(order_id)
        except Exception:  # noqa: BLE001
            logger.exception("paymento.process_failed order=%s", order_id)
    return credited
