"""Billing endpoints for advertisers.

    GET /billing/deposit-address?network=ton|trc20|bnb|btc
    GET /billing/deposits
"""

from __future__ import annotations

import logging
import time
import uuid
from decimal import Decimal

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy import func, select

from app.config import settings
from app.core.deps import (
    CurrentAdvertiserDep,
    PaginationDep,
    RateLimiter,
    SessionDep,
    verify_deposit_rate_limit,
)
from app.core.errors import AuthenticationError, NotFoundError
from app.models.accounts import LedgerEntry
from app.models.finance import Deposit
from app.schemas.billing import (
    NETWORK_LABELS,
    BalanceResponse,
    DepositAddressResponse,
    DepositItem,
    DepositListResponse,
    LedgerItem,
    LedgerResponse,
)
from app.services import billing_service, paymento_service, toncenter_service, wallet_service
from app.services import momo_service
from app.jobs.deposits import _required_confirmations
from app.models.finance import MomoOrder
from app.jobs.deposits import ton_webhook_trigger, verify_deposit_address

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/billing", tags=["billing"])

paymento_rate_limit = RateLimiter("paymento_order", 5, 60)


momo_rate_limit = RateLimiter("momo_order", 5, 60)
momo_refresh_rate_limit = RateLimiter("momo_refresh", 30, 60)


class MomoOrderRequest(BaseModel):
    amount: int
    country: str = Field(min_length=2, max_length=2)
    operator: str = Field(max_length=40)
    phone: str = Field(pattern=r"^\d{7,12}$")
    name: str = Field(min_length=2, max_length=80)


class PaymentoOrderRequest(BaseModel):
    network: str
    amount: Decimal


@router.get(
    "/deposit-networks",
    summary="Deposit networks currently available (those that are configured)",
)
async def deposit_networks(advertiser: CurrentAdvertiserDep) -> dict:
    """The list shown in the top-up dropdown. A network appears as soon as its
    setting is filled in (TON_DEPOSIT_ADDRESS, XPUB_*...), no front-end change."""
    return {"items": wallet_service.available_networks()}


@router.get(
    "/deposit-address",
    response_model=DepositAddressResponse,
    summary="Deposit address for a network",
)
async def deposit_address(
    advertiser: CurrentAdvertiserDep,
    session: SessionDep,
    network: str = Query(
        ..., description="Blockchain network to deposit USDT on"
    ),
) -> DepositAddressResponse:
    """Return the advertiser's watch-only deposit address.

    TON reuses one platform address plus a per-advertiser memo; TRC20 and BNB
    get a dedicated address derived from the corresponding extended public key.
    No private key is involved at any point.
    """
    return await wallet_service.build_deposit_address_response(
        session, advertiser, network
    )


@router.post(
    "/deposit-address/verify",
    dependencies=[Depends(verify_deposit_rate_limit)],
    summary="Check the chain right now for a deposit on this network",
)
async def deposit_address_verify(
    advertiser: CurrentAdvertiserDep,
    network: str = Query(
        ..., description="Blockchain network to check"
    ),
) -> dict:
    """On-demand check, for the "Verify" button on the deposit page — scans
    only this advertiser's own address instead of waiting for the next
    scheduled cycle (up to two minutes away)."""
    return await verify_deposit_address(advertiser.id, network)


@router.post("/ton-webhook", include_in_schema=False)
async def ton_webhook(request: Request):
    """TON Center webhook. The signature is checked, then the chain is re-read:
    amounts and memos are never taken from the request body."""
    body = await request.body()
    headers = request.headers
    if not toncenter_service.verify_webhook(
        body,
        headers.get("webhook-id", ""),
        headers.get("webhook-timestamp", ""),
        headers.get("webhook-signature", ""),
    ):
        raise AuthenticationError("Invalid webhook signature.")
    if b'"webhook.test"' in body:
        return {"ok": True}
    summary = await ton_webhook_trigger()
    if "scan_error" in summary:
        return JSONResponse({"ok": False}, status_code=503)  # TON Center retries
    return {"ok": True}


@router.post("/paymento-order", dependencies=[Depends(paymento_rate_limit)])
async def paymento_order(payload: PaymentoOrderRequest, advertiser: CurrentAdvertiserDep) -> dict:
    return await paymento_service.create_order(advertiser.id, payload.network, payload.amount)


@router.post("/paymento-check", dependencies=[Depends(verify_deposit_rate_limit)])
async def paymento_check(advertiser: CurrentAdvertiserDep) -> dict:
    return {"credited": await paymento_service.process_pending(advertiser.id)}


@router.api_route("/paymento-ipn", methods=["POST", "PUT"], include_in_schema=False)
async def paymento_ipn(request: Request) -> dict:
    await paymento_service.handle_callback(
        await request.body(), request.headers.get("x-hmac-sha256-signature", "")
    )
    return {"ok": True}


@router.post("/momo-order", dependencies=[Depends(momo_rate_limit)])
async def momo_order(payload: MomoOrderRequest, advertiser: CurrentAdvertiserDep) -> dict:
    return await momo_service.create_order(
        advertiser.id, amount_fcfa=payload.amount, country=payload.country,
        operator=payload.operator, phone=payload.phone, name=payload.name,
    )


@router.post("/momo-check", dependencies=[Depends(verify_deposit_rate_limit)])
async def momo_check(advertiser: CurrentAdvertiserDep) -> dict:
    return {"credited": await momo_service.process_pending(advertiser.id)}


@router.get("/momo-rates")
async def momo_rates() -> dict:
    return {
        "feeRate": float(settings.MOMO_DEPOSIT_FEE_RATE),
        "deposit": {"XOF": settings.FCFA_PER_USDT_DEPOSIT, **settings.LOCAL_DEPOSIT_RATES},
        "withdraw": {"XOF": settings.FCFA_PER_USDT_WITHDRAW, **settings.LOCAL_WITHDRAW_RATES},
    }


@router.get("/deposit-history")
async def deposit_history(advertiser: CurrentAdvertiserDep, session: SessionDep) -> dict:
    orders = (
        await session.execute(
            select(MomoOrder).where(MomoOrder.advertiser_id == advertiser.id)
            .order_by(MomoOrder.created_at.desc()).limit(30)
        )
    ).scalars().all()
    deposits = (
        await session.execute(
            select(Deposit).where(Deposit.advertiser_id == advertiser.id, Deposit.network != "momo")
            .order_by(Deposit.created_at.desc()).limit(30)
        )
    ).scalars().unique().all()
    items = [momo_service.view(order) for order in orders]
    for d in deposits:
        state = "credited" if d.credited else "cancelled" if d.status == "failed" else "pending"
        items.append({
            "id": str(d.id), "kind": "crypto", "status": state, "network": d.network,
            "operator": None, "country": None, "phone": None,
            "amountUsd": float(d.amount_usd or 0), "currency": None, "localTotal": None,
            "createdAt": d.created_at.isoformat(), "confirmations": d.confirmations,
            "required": _required_confirmations(d.network), "txHash": d.tx_hash,
        })
    items.sort(key=lambda item: item["createdAt"], reverse=True)
    return {"items": items[:40]}


_momo_checked: dict[uuid.UUID, float] = {}


@router.post("/momo-orders/{order_id}/refresh", dependencies=[Depends(momo_refresh_rate_limit)])
async def momo_refresh(order_id: uuid.UUID, advertiser: CurrentAdvertiserDep, session: SessionDep) -> dict:
    order = await session.get(MomoOrder, order_id)
    if order is None or order.advertiser_id != advertiser.id:
        raise NotFoundError("Payment not found.")
    # Au plus un appel MoneyFusion toutes les 30 s par paiement, et plus rien après 1 h.
    now = time.monotonic()
    if momo_service.view(order)["status"] == "pending" and now - _momo_checked.get(order_id, -60.0) >= 30:
        _momo_checked[order_id] = now
        try:
            await momo_service.process_order(order_id)
        except Exception:  # noqa: BLE001 - MoneyFusion indisponible : on réessaiera
            logger.warning("momo.refresh_failed order=%s", order_id, exc_info=True)
        await session.refresh(order)
    return momo_service.view(order)


@router.post("/momo-webhook", include_in_schema=False)
async def momo_webhook(request: Request) -> dict:
    try:
        token = str((await request.json()).get("tokenPay") or "")
    except (ValueError, AttributeError):
        return {"ok": False}
    await momo_service.handle_webhook(token)
    return {"ok": True}


@router.get(
    "/deposits",
    response_model=DepositListResponse,
    summary="Deposit history",
)
async def list_deposits(
    advertiser: CurrentAdvertiserDep,
    session: SessionDep,
    page: PaginationDep,
) -> DepositListResponse:
    rows = (
        (
            await session.execute(
                select(Deposit)
                .where(Deposit.advertiser_id == advertiser.id)
                .order_by(Deposit.created_at.desc())
                .offset(page.offset)
                .limit(page.limit)
            )
        )
        .scalars()
        .unique()
        .all()
    )
    total = (
        await session.execute(
            select(func.count())
            .select_from(Deposit)
            .where(Deposit.advertiser_id == advertiser.id)
        )
    ).scalar_one()

    items = [
        DepositItem(
            id=str(row.id),
            network=row.network,  # type: ignore[arg-type]
            networkLabel=NETWORK_LABELS.get(row.network, row.network.upper()),
            amount=row.amount_usd,
            grossAmount=row.gross_amount_usd,
            fee=row.fee_usd,
            status=row.status,  # type: ignore[arg-type]
            txHash=row.tx_hash,
            address=row.derived_address,
            memo=row.memo,
            createdAt=row.created_at,
            confirmedAt=row.confirmed_at,
        )
        for row in rows
    ]
    return DepositListResponse(
        items=items, total=total, balance=advertiser.balance_usd
    )


@router.get("/balance", response_model=BalanceResponse, summary="Current balance")
async def balance(
    advertiser: CurrentAdvertiserDep,
    session: SessionDep,
) -> BalanceResponse:
    from app.config import settings

    committed = await billing_service.committed_active_budget(session, advertiser.id)
    threshold = billing_service.q2(committed * settings.LOW_BALANCE_ALERT_RATIO)
    return BalanceResponse(
        balance=advertiser.balance_usd,
        activeBudget=committed,
        lifetimeSpend=advertiser.lifetime_spend_usd,
        lowBalance=committed > 0 and advertiser.balance_usd < threshold,
        lowBalanceThreshold=threshold,
    )


@router.get("/ledger", response_model=LedgerResponse, summary="Balance movements")
async def ledger(
    advertiser: CurrentAdvertiserDep,
    session: SessionDep,
    page: PaginationDep,
) -> LedgerResponse:
    rows = (
        (
            await session.execute(
                select(LedgerEntry)
                .where(
                    LedgerEntry.account_type == "advertiser",
                    LedgerEntry.account_id == advertiser.id,
                )
                .order_by(LedgerEntry.created_at.desc())
                .offset(page.offset)
                .limit(page.limit)
            )
        )
        .scalars()
        .all()
    )
    return LedgerResponse(
        items=[
            LedgerItem(
                id=str(row.id),
                type=row.entry_type,
                amount=row.amount_usd,
                balanceAfter=row.balance_after_usd,
                description=row.description,
                createdAt=row.created_at,
            )
            for row in rows
        ],
        total=len(rows),
    )
