"""Automatic USDT ERC20 sweep: gas top-up, then transfer to the treasury.

Same keys as BEP20 (ACCOUNT_XPRV, same 0x addresses). Records are stored in
``bep20_sweeps``; its ``*_bnb`` columns hold ETH amounts for these rows.
"""

from __future__ import annotations

import asyncio
import logging
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import select

from app.config import settings
from app.core.errors import ConfigurationError
from app.models.finance import Bep20Sweep, Deposit, WalletAddress
from app.services import bep20_sweep_service as evm

logger = logging.getLogger(__name__)

USDT_UNITS = Decimal(10) ** 6  # USDT has 6 decimals on Ethereum
WEI = Decimal(10) ** 18


def assert_configured() -> None:
    missing = [
        name
        for name in ("ACCOUNT_XPRV", "MEGANODE_ETH_RPC_URL", "ETH_GAS_WALLET_PRIVATE_KEY", "ETH_TREASURY_ADDRESS")
        if not getattr(settings, name)
    ]
    if missing:
        raise ConfigurationError(f"ETH sweep requires {', '.join(missing)}.")
    from app.services.wallet_service import _derive_bnb

    if evm._derive_bsc_keypair(settings.ACCOUNT_XPRV, 0)[1] != _derive_bnb(0):
        raise ConfigurationError("ACCOUNT_XPRV does not match XPUB_BEP20.")


def _send(w3: Any, key: str, tx: dict[str, Any]) -> str:
    signed = w3.eth.account.from_key(key).sign_transaction(tx)
    return evm._wait(w3, w3.eth.send_raw_transaction(signed.raw_transaction))


def _sweep_chain(index: int, expected: str) -> dict:
    """All blocking RPC calls (run in a thread)."""
    from web3 import Web3

    key, address = evm._derive_bsc_keypair(settings.ACCOUNT_XPRV, index)
    if address.lower() != expected.lower():
        raise ConfigurationError(f"Derived address {address} does not match {expected}.")
    w3 = Web3(Web3.HTTPProvider(settings.MEGANODE_ETH_RPC_URL))
    contract = w3.eth.contract(
        address=Web3.to_checksum_address(settings.USDT_ETH_CONTRACT), abi=evm.ERC20_ABI
    )
    units = contract.functions.balanceOf(address).call()
    result: dict[str, Any] = {"swept_amount_usd": Decimal(units) / USDT_UNITS}
    if units <= 0:
        return result

    gas_price = int(w3.eth.gas_price * 11 // 10)
    if gas_price > Web3.to_wei(settings.ETH_MAX_GAS_GWEI, "gwei"):
        raise RuntimeError("Ethereum gas price above ETH_MAX_GAS_GWEI; will retry later.")
    transfer = contract.functions.transfer(
        Web3.to_checksum_address(settings.ETH_TREASURY_ADDRESS), units
    )
    gas = transfer.estimate_gas({"from": address}) * 12 // 10
    missing = gas * gas_price - w3.eth.get_balance(address)
    if missing > 0:
        gas_key = settings.ETH_GAS_WALLET_PRIVATE_KEY
        sender = w3.eth.account.from_key(gas_key).address
        result["gas_topup_tx_hash"] = _send(
            w3,
            gas_key,
            {
                "to": address,
                "value": missing,
                "gas": 21_000,
                "gasPrice": gas_price,
                "chainId": w3.eth.chain_id,
                "nonce": w3.eth.get_transaction_count(sender, "pending"),
            },
        )
        result["gas_topup_amount_bnb"] = Decimal(missing) / WEI
    tx = transfer.build_transaction(
        {
            "from": address,
            "gas": gas,
            "gasPrice": gas_price,
            "chainId": w3.eth.chain_id,
            "nonce": w3.eth.get_transaction_count(address, "pending"),
        }
    )
    result["sweep_tx_hash"] = _send(w3, key, tx)
    return result


async def sweep_eth_deposit(session: Any, deposit: Deposit, wallet: WalletAddress) -> None:
    assert_configured()
    record = (
        await session.execute(select(Bep20Sweep).where(Bep20Sweep.deposit_id == deposit.id))
    ).scalar_one_or_none()
    if record is None:
        record = Bep20Sweep(
            deposit_id=deposit.id,
            derived_address=wallet.address,
            derivation_index=wallet.derivation_index or 0,
            treasury_address=settings.ETH_TREASURY_ADDRESS,
            gross_amount_usd=deposit.gross_amount_usd,
            status="pending",
        )
        session.add(record)
        await session.flush()
        await session.refresh(record)
    if record.status == "swept":
        return
    try:
        if wallet.derivation_index is None:
            raise ValueError("WalletAddress has no derivation_index.")
        result = await asyncio.to_thread(_sweep_chain, wallet.derivation_index, wallet.address)
        for name, value in result.items():
            setattr(record, name, value)
        record.status, record.error = "swept", None
    except Exception as exc:  # noqa: BLE001
        record.status, record.error = "failed", str(exc)
        record.updated_at = datetime.now(UTC)
        logger.exception("eth.sweep_failed deposit=%s", deposit.id)
    await session.flush()
