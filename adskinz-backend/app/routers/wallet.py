"""Unified wallet: one balance for both sides of the platform.

    GET  /wallet            deposited / earned / held / withdrawable / FCFA / rates
    GET  /wallet/ledger     every movement, tagged by wallet (deposited / earned / fcfa)
    POST /wallet/exchange   earned USD -> FCFA (step 1 of 2; off until payouts exist)

Deposits stay under ``/billing`` and USDT withdrawals under ``/publisher``.
"""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter

from app.core.deps import CurrentUserDep, PaginationDep, SessionDep
from app.schemas.wallet import (
    ExchangeRequest,
    ExchangeResponse,
    WalletLedgerResponse,
    WalletResponse,
)
from app.services import wallet_overview_service

router = APIRouter(prefix="/wallet", tags=["wallet"])


@router.get("", response_model=WalletResponse, summary="The unified wallet")
async def get_wallet(user: CurrentUserDep, session: SessionDep) -> WalletResponse:
    return await wallet_overview_service.build_wallet(session, user.account)


@router.get("/ledger", response_model=WalletLedgerResponse, summary="Wallet movements")
async def get_ledger(
    user: CurrentUserDep,
    session: SessionDep,
    pagination: PaginationDep,
    wallet: Literal["deposited", "earned", "fcfa"] | None = None,
) -> WalletLedgerResponse:
    return await wallet_overview_service.build_ledger(
        session,
        user.account,
        offset=pagination.offset,
        limit=pagination.limit,
        wallet=wallet,
    )


@router.post("/exchange", response_model=ExchangeResponse, summary="Exchange earnings to FCFA")
async def exchange(
    payload: ExchangeRequest, user: CurrentUserDep, session: SessionDep
) -> ExchangeResponse:
    return await wallet_overview_service.exchange_earnings(
        session, user.account, payload.amount_usd
    )
