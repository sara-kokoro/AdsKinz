"""Billing endpoints for advertisers.

    GET /billing/deposit-address?network=ton|trc20|bnb|btc
    GET /billing/deposits
"""

from __future__ import annotations

import json
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select

from app.core.deps import CurrentAdvertiserDep, PaginationDep, SessionDep, verify_deposit_rate_limit
from app.core.errors import AuthenticationError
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
from app.services import billing_service, paymento_service, ton_center, wallet_service
from app.jobs.deposits import ton_webhook_trigger, verify_deposit_address

router = APIRouter(prefix="/billing", tags=["billing"])

# Abandoned Paymento checkouts stay out of the history.
_visible = or_(Deposit.network != "paymento", Deposit.confirmations >= 1)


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
async def ton_webhook(request: Request) -> dict:
    """Signed TON Center batch. The body is only a signal: we re-read the chain."""
    body = await request.body()
    if not ton_center.verify_signature(request.headers, body):
        raise AuthenticationError("Invalid webhook signature.")
    if b'"webhook.test"' not in body:
        await ton_webhook_trigger()  # an error returns 5xx, TON Center retries
    return {"ok": True}


@router.api_route("/paymento-ipn", methods=["POST", "PUT"], include_in_schema=False)
async def paymento_ipn(request: Request) -> dict:
    body = await request.body()
    signature = request.headers.get("X-HMAC-SHA256-Signature", "")
    if not paymento_service.verify_signature(body, signature):
        raise AuthenticationError("Invalid signature.")
    await paymento_service.handle_ipn(json.loads(body))
    return {"ok": True}


class PaymentoCheckout(BaseModel):
    amount: Decimal = Field(gt=0, le=10_000)


@router.post(
    "/paymento/checkout",
    dependencies=[Depends(verify_deposit_rate_limit)],
    summary="Start a Paymento checkout (BTC, USDT ETH/SOL, USDC ETH)",
)
async def paymento_checkout(
    payload: PaymentoCheckout, advertiser: CurrentAdvertiserDep, session: SessionDep
) -> dict:
    return {"url": await paymento_service.create_checkout(session, advertiser, payload.amount)}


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
                .where(Deposit.advertiser_id == advertiser.id, _visible)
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
            .where(Deposit.advertiser_id == advertiser.id, _visible)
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
