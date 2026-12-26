"""Read model and Exchange step of the unified wallet.

The money itself stays on the two profiles (see ``UserAccount``):
``Advertiser.balance_usd`` is the DEPOSITED balance and
``Publisher.available_balance_usd`` the EARNED one. This module only presents
them together and converts earnings to FCFA.
"""

from __future__ import annotations

from decimal import Decimal

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.core.enums import LedgerEntryType
from app.core.errors import BusinessRuleError, ConfigurationError, InsufficientBalanceError
from app.models.accounts import Advertiser, LedgerEntry, Publisher, UserAccount
from app.schemas.wallet import (
    ExchangeResponse,
    WalletLedgerItem,
    WalletLedgerResponse,
    WalletRates,
    WalletResponse,
)
from app.services import account_service, billing_service, wallet_math

_ZERO = Decimal("0.00")
_WALLET_BY_ACCOUNT_TYPE = {
    "advertiser": "deposited",
    "publisher": "earned",
    "publisher_fcfa": "fcfa",
}


def _rates() -> WalletRates:
    return WalletRates(
        depositFcfaPerUsdt=settings.FCFA_PER_USDT_DEPOSIT,
        withdrawFcfaPerUsdt=settings.FCFA_PER_USDT_WITHDRAW,
    )


async def build_wallet(session: AsyncSession, account: UserAccount) -> WalletResponse:
    """Wallet of the account. Reads only: it never creates a profile."""
    advertiser = await account_service.get_advertiser(session, account)
    publisher = await account_service.get_publisher(session, account)

    deposited = billing_service.q2(advertiser.balance_usd) if advertiser else _ZERO
    earned = billing_service.q2(publisher.available_balance_usd) if publisher else _ZERO
    held = billing_service.q2(publisher.held_balance_usd) if publisher else _ZERO

    committed = (
        await billing_service.committed_active_budget(session, advertiser.id)
        if advertiser
        else _ZERO
    )
    threshold = billing_service.q2(committed * settings.LOW_BALANCE_ALERT_RATIO)
    spendable = deposited + earned

    return WalletResponse(
        deposited=deposited,
        earned=earned,
        held=held,
        total=billing_service.q2(deposited + earned + held),
        withdrawable=earned,
        campaignsBudget=committed,
        lifetimeSpend=advertiser.lifetime_spend_usd if advertiser else _ZERO,
        lifetimeEarnings=publisher.lifetime_earnings_usd if publisher else _ZERO,
        fcfa=int(publisher.fcfa_balance) if publisher else 0,
        lowBalance=committed > 0 and spendable < threshold,
        lowBalanceThreshold=threshold,
        minWithdrawalUsd=Decimal(str(settings.MIN_WITHDRAWAL)),
        minExchangeUsd=settings.MIN_EXCHANGE_USD,
        exchangeEnabled=settings.ENABLE_EXCHANGE,
        mobileMoneyEnabled=settings.ENABLE_MOBILE_MONEY,
        btcEnabled=bool(settings.ENABLE_BTC_DEPOSITS and settings.XPUB_BTC),
        rates=_rates(),
    )


async def build_ledger(
    session: AsyncSession,
    account: UserAccount,
    *,
    offset: int,
    limit: int,
    wallet: str | None = None,
) -> WalletLedgerResponse:
    advertiser = await account_service.get_advertiser(session, account)
    publisher = await account_service.get_publisher(session, account)

    clauses = []
    if advertiser and wallet in (None, "deposited"):
        clauses.append(
            (LedgerEntry.account_type == "advertiser") & (LedgerEntry.account_id == advertiser.id)
        )
    if publisher and wallet in (None, "earned"):
        clauses.append(
            (LedgerEntry.account_type == "publisher") & (LedgerEntry.account_id == publisher.id)
        )
    if publisher and wallet in (None, "fcfa"):
        clauses.append(
            (LedgerEntry.account_type == "publisher_fcfa")
            & (LedgerEntry.account_id == publisher.id)
        )
    if not clauses:
        return WalletLedgerResponse(items=[], total=0)

    condition = or_(*clauses)
    total = (
        await session.execute(select(func.count()).select_from(LedgerEntry).where(condition))
    ).scalar_one()
    rows = (
        (
            await session.execute(
                select(LedgerEntry)
                .where(condition)
                .order_by(LedgerEntry.created_at.desc())
                .offset(offset)
                .limit(limit)
            )
        )
        .scalars()
        .all()
    )
    return WalletLedgerResponse(
        items=[
            WalletLedgerItem(
                id=str(row.id),
                type=row.entry_type,
                wallet=_WALLET_BY_ACCOUNT_TYPE.get(row.account_type, "earned"),  # type: ignore[arg-type]
                amount=row.amount_usd,
                amountFcfa=row.amount_fcfa,
                balanceAfter=row.balance_after_usd,
                description=row.description,
                createdAt=row.created_at,
            )
            for row in rows
        ],
        total=total,
    )


async def exchange_earnings(
    session: AsyncSession, account: UserAccount, amount_usd: Decimal
) -> ExchangeResponse:
    """Exchange step 1/2: earned USD -> FCFA balance (withdrawn to Mobile Money after).

    Only EARNED money can be exchanged — never the deposited balance. Disabled
    until Mobile Money payouts exist, so nobody converts into a dead end.
    """
    if not settings.ENABLE_EXCHANGE:
        raise ConfigurationError("Exchange is not available yet.")

    amount = billing_service.q2(amount_usd)
    if amount < settings.MIN_EXCHANGE_USD:
        raise BusinessRuleError(f"The minimum exchange is ${settings.MIN_EXCHANGE_USD}.")

    ensured = await account_service.ensure_publisher(session, account, commit=False)
    publisher = (
        await session.execute(
            select(Publisher).where(Publisher.id == ensured.id).with_for_update()
        )
    ).scalar_one()

    available = billing_service.q2(publisher.available_balance_usd)
    if amount > available:
        raise InsufficientBalanceError(
            f"You can only exchange your earnings (${available} available)."
        )

    rate = settings.FCFA_PER_USDT_WITHDRAW
    fcfa = wallet_math.fcfa_for_usd(amount, rate)
    if fcfa <= 0:
        raise BusinessRuleError("This amount is too small to exchange.")

    publisher.available_balance_usd = billing_service.q2(available - amount)
    publisher.fcfa_balance = int(publisher.fcfa_balance) + fcfa

    billing_service.add_ledger_entry(
        session,
        account_type="publisher",
        account_id=publisher.id,
        entry_type=LedgerEntryType.EXCHANGE_OUT.value,
        amount=-amount,
        balance_after=publisher.available_balance_usd,
        reference_type="exchange",
        reference_id=publisher.id,
        description=f"Exchanged ${amount} to FCFA (1 USDT = {rate} F)",
    )
    credit = billing_service.add_ledger_entry(
        session,
        account_type="publisher_fcfa",
        account_id=publisher.id,
        entry_type=LedgerEntryType.EXCHANGE_IN.value,
        amount=amount,
        balance_after=None,
        reference_type="exchange",
        reference_id=publisher.id,
        description=f"Received {fcfa} F CFA (1 USDT = {rate} F)",
    )
    credit.amount_fcfa = fcfa

    await session.commit()
    return ExchangeResponse(
        usdDebited=amount,
        fcfaCredited=fcfa,
        rate=rate,
        wallet=await build_wallet(session, account),
    )
