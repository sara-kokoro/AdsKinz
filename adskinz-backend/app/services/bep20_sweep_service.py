"""Automatic BEP20 USDT sweep from derived advertiser addresses to treasury.

Security model:
* ``ACCOUNT_XPRV`` is the only private key material held by the service.
  It is read from the environment and never persisted elsewhere.
* The gas wallet (``BSC_GAS_WALLET_PRIVATE_KEY``) is a separate hot wallet
  whose only job is to send small BNB amounts to derived addresses so they
  can pay for the USDT sweep transaction.
* After the sweep, any leftover BNB above a configurable dust threshold is
  returned to the gas wallet.
* All on-chain operations are recorded in the ``bep20_sweeps`` table.
"""

from __future__ import annotations

import asyncio
import logging
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any

from app.config import settings
from app.core.errors import ConfigurationError
from app.models.finance import Bep20Sweep, Deposit, WalletAddress

logger = logging.getLogger(__name__)

# Minimal ERC-20 ABI for balanceOf and transfer.
ERC20_ABI: list[dict[str, Any]] = [
    {
        "constant": True,
        "inputs": [{"name": "_owner", "type": "address"}],
        "name": "balanceOf",
        "outputs": [{"name": "balance", "type": "uint256"}],
        "type": "function",
    },
    {
        "constant": False,
        "inputs": [
            {"name": "_to", "type": "address"},
            {"name": "_value", "type": "uint256"},
        ],
        "name": "transfer",
        "outputs": [{"name": "", "type": "bool"}],
        "type": "function",
    },
]

USDT_DECIMALS = 18
USDT_WEI = Decimal(10) ** USDT_DECIMALS
BNB_DECIMALS = 18
BNB_WEI = Decimal(10) ** BNB_DECIMALS

BSC_PATH = "m/44'/60'/0'/0/{index}"


def _assert_configured() -> None:
    if not settings.ACCOUNT_XPRV:
        raise ConfigurationError("BEP20 sweep requires ACCOUNT_XPRV.")
    from app.services.wallet_service import _derive_bnb

    if _derive_bsc_keypair(settings.ACCOUNT_XPRV, 0)[1] != _derive_bnb(0):
        raise ConfigurationError("ACCOUNT_XPRV does not match XPUB_BEP20.")
    if not settings.BSC_GAS_WALLET_PRIVATE_KEY:
        raise ConfigurationError("BEP20 sweep requires BSC_GAS_WALLET_PRIVATE_KEY.")
    if not settings.BSC_TREASURY_ADDRESS:
        raise ConfigurationError("BEP20 sweep requires BSC_TREASURY_ADDRESS.")


def _web3() -> Any:
    from web3 import Web3

    return Web3(Web3.HTTPProvider(settings.BSC_RPC_URL))


def _derive_bsc_keypair(xprv: str, index: int) -> tuple[str, str]:
    """Return (private_key_hex, address) for the given BIP-44 index."""
    from bip_utils import Bip44, Bip44Changes, Bip44Coins

    ctx = Bip44.FromExtendedKey(xprv, Bip44Coins.BINANCE_SMART_CHAIN)
    child = ctx.Change(Bip44Changes.CHAIN_EXT).AddressIndex(index)
    priv = child.PrivateKey().Raw().ToHex()
    addr = child.PublicKey().ToAddress()
    return priv, addr


def _usdt_contract(w3: Any) -> Any:
    from web3 import Web3

    return w3.eth.contract(
        address=Web3.to_checksum_address(settings.USDT_BEP20_CONTRACT),
        abi=ERC20_ABI,
    )


def _account(w3: Any, private_key: str) -> Any:
    from web3 import Web3

    return w3.eth.account.from_key(private_key)


def _gas_wallet_address() -> str:
    w3 = _web3()
    return _account(w3, settings.BSC_GAS_WALLET_PRIVATE_KEY).address


def _bnb_balance(w3: Any, address: str) -> Decimal:
    from web3 import Web3

    balance_wei = w3.eth.get_balance(Web3.to_checksum_address(address))
    return Decimal(balance_wei) / BNB_WEI


def _usdt_balance(w3: Any, address: str) -> Decimal:
    from web3 import Web3

    contract = _usdt_contract(w3)
    balance_wei = contract.functions.balanceOf(Web3.to_checksum_address(address)).call()
    return Decimal(balance_wei) / USDT_WEI


def _estimate_gas_price(w3: Any) -> int:
    """Return a gas price with a small premium to improve inclusion speed."""
    from web3 import Web3

    base = w3.eth.gas_price
    # 10% premium, capped to avoid runaway values.
    return int(min(base * 11 // 10, base + Web3.to_wei(5, "gwei")))


def _wait(w3: Any, tx_hash: Any) -> str:
    """Block until mined; a reverted transaction is an error."""
    receipt = w3.eth.wait_for_transaction_receipt(tx_hash, timeout=180)
    if receipt.status != 1:
        raise RuntimeError(f"Transaction reverted: {tx_hash.hex()}")
    return tx_hash.hex()


def _send_raw_transaction(
    w3: Any,
    private_key: str,
    to: str,
    value_wei: int = 0,
    data: bytes = b"",
    gas: int | None = None,
) -> str:
    from web3 import Web3

    account = _account(w3, private_key)
    nonce = w3.eth.get_transaction_count(account.address, "pending")
    tx: dict[str, Any] = {
        "from": account.address,
        "to": Web3.to_checksum_address(to),
        "value": value_wei,
        "data": data,
        "nonce": nonce,
        "gasPrice": _estimate_gas_price(w3),
        "chainId": w3.eth.chain_id,
    }
    if gas is not None:
        tx["gas"] = gas
    else:
        tx["gas"] = w3.eth.estimate_gas(tx)

    signed = account.sign_transaction(tx)
    return _wait(w3, w3.eth.send_raw_transaction(signed.raw_transaction))


def _send_bnb(private_key: str, to: str, amount_bnb: Decimal) -> str:
    w3 = _web3()
    value_wei = int(amount_bnb * BNB_WEI)
    return _send_raw_transaction(w3, private_key, to, value_wei=value_wei, gas=21_000)


def _sweep_usdt(private_key: str, to: str, amount_wei: int) -> str:
    from web3 import Web3

    w3 = _web3()
    contract = _usdt_contract(w3)
    account = _account(w3, private_key)
    tx = contract.functions.transfer(Web3.to_checksum_address(to), amount_wei).build_transaction(
        {
            "from": account.address,
            "nonce": w3.eth.get_transaction_count(account.address, "pending"),
            "gasPrice": _estimate_gas_price(w3),
            "gas": settings.BSC_TRANSFER_GAS_LIMIT,
            "chainId": w3.eth.chain_id,
        }
    )
    signed = account.sign_transaction(tx)
    return _wait(w3, w3.eth.send_raw_transaction(signed.raw_transaction))


def _calculate_gas_topup(needed_gas_bnb: Decimal) -> Decimal:
    """Send enough BNB to cover the USDT sweep plus a small safety margin."""
    margin = Decimal("0.00005")
    return (needed_gas_bnb + margin).quantize(Decimal("0.000000000000000001"))


async def get_or_create_sweep_record(
    session: Any, deposit: Deposit, wallet: WalletAddress
) -> Bep20Sweep:
    from sqlalchemy import select

    existing = (
        await session.execute(select(Bep20Sweep).where(Bep20Sweep.deposit_id == deposit.id))
    ).scalar_one_or_none()
    if existing is not None:
        return existing

    record = Bep20Sweep(
        deposit_id=deposit.id,
        derived_address=wallet.address,
        derivation_index=wallet.derivation_index or 0,
        treasury_address=settings.BSC_TREASURY_ADDRESS,
        gross_amount_usd=deposit.gross_amount_usd,
        status="pending",
    )
    session.add(record)
    await session.flush()
    await session.refresh(record)
    return record


def _sweep_chain(index: int, expected: str) -> dict:
    """All blocking RPC calls (run in a thread)."""
    private_key, address = _derive_bsc_keypair(settings.ACCOUNT_XPRV, index)
    if address.lower() != expected.lower():
        raise ConfigurationError(f"Derived address {address} does not match {expected}.")
    w3 = _web3()
    balance = _usdt_balance(w3, address)
    result: dict[str, Any] = {"swept_amount_usd": balance}
    if balance <= 0:
        return result  # already moved by an earlier sweep of this address

    gas_cost = Decimal(_estimate_gas_price(w3) * settings.BSC_TRANSFER_GAS_LIMIT) / BNB_WEI
    if _bnb_balance(w3, address) < gas_cost:
        topup = _calculate_gas_topup(gas_cost)
        result["gas_topup_tx_hash"] = _send_bnb(settings.BSC_GAS_WALLET_PRIVATE_KEY, address, topup)
        result["gas_topup_amount_bnb"] = topup

    result["sweep_tx_hash"] = _sweep_usdt(
        private_key, settings.BSC_TREASURY_ADDRESS, int(balance * USDT_WEI)
    )
    try:  # leftover BNB: a failure here must not mark the sweep as failed
        leftover = _bnb_balance(w3, address) - settings.BSC_GAS_DUST_BNB
        if leftover > 0:
            result["dust_return_tx_hash"] = _send_bnb(private_key, _gas_wallet_address(), leftover)
            result["dust_return_amount_bnb"] = str(leftover)
    except Exception as exc:  # noqa: BLE001
        logger.warning("bep20.dust_return_failed address=%s error=%s", address, exc)
    return result


async def sweep_bep20_deposit(session: Any, deposit: Deposit, wallet: WalletAddress) -> Bep20Sweep:
    """Move one confirmed BEP20 USDT deposit to the treasury."""
    _assert_configured()
    record = await get_or_create_sweep_record(session, deposit, wallet)
    if record.status == "swept":
        return record
    try:
        if wallet.derivation_index is None:
            raise ValueError("WalletAddress has no derivation_index.")
        result = await asyncio.to_thread(_sweep_chain, wallet.derivation_index, wallet.address)
        for key, value in result.items():
            setattr(record, key, value)
        record.status, record.error = "swept", None
    except Exception as exc:  # noqa: BLE001
        record.status, record.error = "failed", str(exc)
        record.updated_at = datetime.now(UTC)  # spaces out retries
        logger.exception("bep20.sweep_failed deposit=%s", deposit.id)
    await session.flush()
    return record
