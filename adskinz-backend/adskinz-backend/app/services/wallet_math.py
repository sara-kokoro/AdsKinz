"""Pure money rules of the unified wallet (stdlib only, easy to test).

* Spending takes the DEPOSITED balance first, then the EARNED one.
* A campaign remembers how much of its budget came from EARNED; an unspent
  budget goes back to the two balances in those proportions, so a deposit can
  never be turned into withdrawable earnings by passing through a campaign.
* The Exchange converts earned USD to whole francs, rounding down.
"""

from __future__ import annotations

from decimal import ROUND_DOWN, Decimal

CENT = Decimal("0.01")


def q2(value: Decimal | int | str | float) -> Decimal:
    return Decimal(str(value)).quantize(CENT, rounding=ROUND_DOWN)


def split_spend(amount: Decimal, deposited: Decimal, earned: Decimal) -> tuple[Decimal, Decimal]:
    """Return ``(from_deposit, from_earned)`` for paying ``amount``.

    Raises ``ValueError`` when the two balances together cannot cover it.
    """
    amount, deposited, earned = q2(amount), q2(deposited), q2(earned)
    if amount <= 0:
        return Decimal("0.00"), Decimal("0.00")
    if amount > deposited + earned:
        raise ValueError("insufficient balance")
    from_deposit = min(amount, deposited)
    return from_deposit, q2(amount - from_deposit)


def split_refund(
    amount: Decimal, total_budget: Decimal, earned_funded: Decimal
) -> tuple[Decimal, Decimal]:
    """Return ``(to_deposit, to_earned)`` for refunding ``amount`` of a campaign.

    ``earned_funded / total_budget`` is the share that was paid from EARNED.
    Rounding always favours the deposited side (never inflates earnings).
    """
    amount, total_budget, earned_funded = q2(amount), q2(total_budget), q2(earned_funded)
    if amount <= 0:
        return Decimal("0.00"), Decimal("0.00")
    share = (earned_funded / total_budget) if total_budget > 0 else Decimal("0")
    to_earned = min(q2(amount * share), earned_funded)
    return q2(amount - to_earned), to_earned


def fcfa_for_usd(amount_usd: Decimal, rate: int) -> int:
    """Whole francs for ``amount_usd`` at ``rate`` F per USDT (rounded down)."""
    return int((Decimal(str(amount_usd)) * Decimal(rate)).to_integral_value(rounding=ROUND_DOWN))
