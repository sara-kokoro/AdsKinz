"""Unified wallet schemas (shared by the advertiser and publisher sides)."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import Field

from app.schemas.common import APIModel, RequestModel


class WalletRates(APIModel):
    depositFcfaPerUsdt: int
    withdrawFcfaPerUsdt: int
    updatedAt: datetime | None = None


class WalletResponse(APIModel):
    """One wallet per person.

    * ``deposited``  — topped-up money. Spend only, never withdrawable.
    * ``earned``     — publisher earnings + referral commissions. Withdrawable
      and also spendable on campaigns.
    * ``held``       — earnings reserved by a withdrawal in progress.
    * ``withdrawable`` equals ``earned`` ("Prêt retirable").
    * ``fcfa``       — francs produced by the Exchange step, waiting to be
      withdrawn to Mobile Money.
    """

    deposited: Decimal
    earned: Decimal
    held: Decimal
    total: Decimal
    withdrawable: Decimal
    campaignsBudget: Decimal
    lifetimeSpend: Decimal
    lifetimeEarnings: Decimal
    fcfa: int
    lowBalance: bool = False
    lowBalanceThreshold: Decimal = Decimal("0.00")
    minWithdrawalUsd: Decimal
    minExchangeUsd: Decimal
    exchangeEnabled: bool = False
    mobileMoneyEnabled: bool = False
    btcEnabled: bool = False
    rates: WalletRates


class WalletLedgerItem(APIModel):
    id: str
    type: str
    wallet: Literal["deposited", "earned", "fcfa"]
    amount: Decimal
    amountFcfa: int | None = None
    balanceAfter: Decimal | None = None
    description: str | None = None
    createdAt: datetime | None = None


class WalletLedgerResponse(APIModel):
    items: list[WalletLedgerItem] = Field(default_factory=list)
    total: int = 0


class ExchangeRequest(RequestModel):
    amount_usd: Decimal = Field(gt=0, alias="amountUsd")


class ExchangeResponse(APIModel):
    usdDebited: Decimal
    fcfaCredited: int
    rate: int
    wallet: WalletResponse
