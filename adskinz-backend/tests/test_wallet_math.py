"""Money rules of the unified wallet (no database needed)."""

from decimal import Decimal as D

import pytest

from app.services.wallet_math import fcfa_for_usd, split_refund, split_spend


def test_spend_uses_deposit_first():
    assert split_spend(D("30"), D("50"), D("20")) == (D("30.00"), D("0.00"))


def test_spend_overflows_into_earned():
    assert split_spend(D("60"), D("50"), D("20")) == (D("50.00"), D("10.00"))


def test_spend_exact_total_and_insufficient():
    assert split_spend(D("70"), D("50"), D("20")) == (D("50.00"), D("20.00"))
    with pytest.raises(ValueError):
        split_spend(D("70.01"), D("50"), D("20"))


def test_spend_with_no_deposit_comes_from_earned():
    assert split_spend(D("12.34"), D("0"), D("20")) == (D("0.00"), D("12.34"))


def test_refund_is_proportional_to_funding():
    # Budget 100, 40 of it came from earned: refunding 50 gives 20 back to earned.
    assert split_refund(D("50"), D("100"), D("40")) == (D("30.00"), D("20.00"))


def test_refund_of_pure_deposit_never_becomes_earned():
    assert split_refund(D("80"), D("100"), D("0")) == (D("80.00"), D("0.00"))


def test_refund_never_exceeds_earned_funded():
    to_deposit, to_earned = split_refund(D("100"), D("100"), D("40"))
    assert to_earned == D("40.00") and to_deposit == D("60.00")


def test_refund_rounding_favours_deposit():
    to_deposit, to_earned = split_refund(D("0.99"), D("3"), D("1"))
    assert to_earned == D("0.33") and to_deposit == D("0.66")
    assert to_deposit + to_earned == D("0.99")


def test_refund_of_empty_budget():
    assert split_refund(D("5"), D("0"), D("0")) == (D("5.00"), D("0.00"))


def test_exchange_rounds_down_to_whole_francs():
    assert fcfa_for_usd(D("20"), 512) == 10240
    assert fcfa_for_usd(D("0.01"), 512) == 5
    assert fcfa_for_usd(D("5.55"), 512) == 2841  # 2841.6 -> 2841
