"""Paymento hosted checkout: BTC, USDT (Ethereum, Solana), USDC (Ethereum).

One ``deposits`` row per checkout (``tx_hash = "pm:<token>"``). A signed IPN marks
it as received (``confirmations = 1``) and is committed *before* Verify, because
Paymento stops retrying once Verify has run. ``retry_pending`` covers crashes.
"""

from __future__ import annotations

import hashlib
import hmac
import logging
import uuid
from datetime import UTC, datetime
from decimal import Decimal

import httpx
from sqlalchemy import select
from sqlalchemy.orm import lazyload

from app.config import settings
from app.core.enums import DepositStatus
from app.core.errors import ConfigurationError, ValidationError
from app.database import session_scope
from app.models.accounts import Advertiser
from app.models.finance import Deposit
from app.services import billing_service, email_service

logger = logging.getLogger(__name__)

API = "https://api.paymento.io/v1"
NETWORK = "paymento"


def enabled() -> bool:
    return bool(settings.PAYMENTO_API_KEY and settings.PAYMENTO_SECRET_KEY)


def ipn_url() -> str:
    return f"{settings.PUBLIC_API_BASE_URL.rstrip('/')}/billing/paymento-ipn"


async def _post(path: str, payload: dict) -> dict:
    async with httpx.AsyncClient(timeout=20) as client:
        response = await client.post(
            f"{API}{path}",
            json=payload,
            headers={"Api-Key": settings.PAYMENTO_API_KEY, "Accept": "application/json"},
        )
    response.raise_for_status()
    return response.json()


async def register_ipn() -> bool:
    if not enabled():
        return False
    data = await _post("/payment/settings", {"ipN_URL": ipn_url(), "ipN_Method": 1})
    return bool(data.get("success"))


async def create_checkout(session, advertiser: Advertiser, amount: Decimal) -> str:
    if not enabled():
        raise ConfigurationError("Paymento deposits are not configured on this instance.")
    amount = amount.quantize(Decimal("0.01"))
    if amount < settings.PAYMENTO_MIN_DEPOSIT_USD:
        raise ValidationError(f"Minimum deposit is {settings.PAYMENTO_MIN_DEPOSIT_USD} USD.")
    deposit = Deposit(
        advertiser_id=advertiser.id,
        network=NETWORK,
        derived_address=NETWORK,
        gross_amount_usd=amount,
        fee_usd=Decimal("0"),
        amount_usd=amount,
    )
    session.add(deposit)
    await session.flush()
    try:
        data = await _post(
            "/payment/request",
            {
                "fiatAmount": f"{amount:.2f}",
                "fiatCurrency": "USD",
                "orderId": str(deposit.id),
                "returnUrl": f"{settings.PUBLIC_BASE_URL.rstrip('/')}/app/wallet/recharger",
                "riskSpeed": 1,
            },
        )
    except httpx.HTTPError as exc:
        raise ValidationError("Payment provider unreachable, try again.") from exc
    token = data.get("body")
    if not data.get("success") or not token:
        logger.warning("paymento.request_refused message=%s", data.get("message"))
        raise ValidationError("The payment provider refused the request.")
    deposit.tx_hash = f"pm:{token}"
    await session.commit()
    return f"https://app.paymento.io/gateway?token={token}"


def verify_signature(body: bytes, received: str) -> bool:
    if not settings.PAYMENTO_SECRET_KEY or not received:
        return False
    expected = hmac.new(settings.PAYMENTO_SECRET_KEY.encode(), body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected.upper().encode(), received.upper().encode())


async def handle_ipn(payload: dict) -> None:
    if int(payload.get("OrderStatus", -1)) not in (7, 8):
        return  # pending, partial, timeout...: nothing to credit
    async with session_scope() as session:
        deposit = (
            await session.execute(
                select(Deposit).where(Deposit.tx_hash == f"pm:{payload.get('Token')}")
            )
        ).scalar_one_or_none()
        if deposit is None or str(deposit.id) != str(payload.get("OrderId")):
            logger.warning("paymento.unknown_order order=%s", payload.get("OrderId"))
            return
        deposit.confirmations = 1
        deposit_id = deposit.id
    try:
        await process(deposit_id)
    except Exception:  # noqa: BLE001 - stored above, the retry job takes over
        logger.exception("paymento.process_failed deposit=%s", deposit_id)


async def process(deposit_id: uuid.UUID) -> None:
    notice = None
    async with session_scope() as session:
        deposit = (
            await session.execute(
                select(Deposit)
                .options(lazyload(Deposit.advertiser))
                .where(Deposit.id == deposit_id)
                .with_for_update()
            )
        ).scalar_one_or_none()
        if deposit is None or deposit.credited:
            return
        data = await _post("/payment/verify", {"token": deposit.tx_hash.removeprefix("pm:")})
        body = data.get("body") or {}
        order_id = body.get("orderId")
        paid = data.get("success") is True or body.get("orderStatus") in (7, 8)
        if not paid or (order_id and str(order_id) != str(deposit.id)):
            logger.warning("paymento.not_verified deposit=%s status=%s", deposit.id, body.get("orderStatus"))
            return
        advertiser = await session.get(Advertiser, deposit.advertiser_id, with_for_update=True)
        if advertiser is None:
            return
        credited = await billing_service.credit_deposit(
            session,
            advertiser=advertiser,
            net_amount=Decimal(deposit.amount_usd),
            reference_id=deposit.id,
            network=NETWORK,
        )
        if credited > 0:
            deposit.credited = True
            deposit.status = DepositStatus.CONFIRMED.value
            deposit.confirmed_at = datetime.now(UTC)
            notice = (advertiser.email, Decimal(deposit.amount_usd))
    if notice:
        await email_service.send_deposit_confirmed(
            notice[0], amount=notice[1], network="Crypto (Paymento)", fee=0
        )


async def retry_pending() -> None:
    if not enabled():
        return
    async with session_scope() as session:
        ids = (
            (
                await session.execute(
                    select(Deposit.id).where(
                        Deposit.network == NETWORK,
                        Deposit.credited.is_(False),
                        Deposit.confirmations >= 1,
                    )
                )
            )
            .scalars()
            .all()
        )
    for deposit_id in ids:
        try:
            await process(deposit_id)
        except Exception:  # noqa: BLE001
            logger.exception("paymento.retry_failed deposit=%s", deposit_id)
