"""Automatic TRC20 (TRON) USDT sweep from derived advertiser addresses to treasury.

Mirrors ``bep20_sweep_service.py``. Security model:
* ``ACCOUNT_XPRV_TRC20`` is the only private key material held by the service
  for this network. It is read from the environment and never persisted
  elsewhere. It is a *separate* secret from ``ACCOUNT_XPRV`` (BSC) — TRON and
  BSC derive from different BIP-44 coin paths (195' vs 60'), so the same
  extended key cannot be reused across the two.
* The gas wallet (``TRC_GAS_WALLET_PRIVATE_KEY``) is a separate hot wallet
  whose only job is to send small TRX amounts to derived addresses so they
  can pay the transfer's ``fee_limit``.
* After the sweep, any leftover TRX above a configurable dust threshold is
  returned to the gas wallet.
* All on-chain operations are recorded in the ``trc20_sweeps`` table.
"""

from __future__ import annotations

import asyncio
import logging
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any

from app.config import settings
from app.core.errors import ConfigurationError
from app.models.finance import Deposit, Trc20Sweep, WalletAddress

logger = logging.getLogger(__name__)

USDT_DECIMALS = Decimal("1000000")
TRX_DECIMALS = Decimal("1000000")

TRC20_PATH = "m/44'/195'/0'/0/{index}"


def _assert_configured() -> None:
    if not settings.ACCOUNT_XPRV_TRC20:
        raise ConfigurationError("TRC20 sweep requires ACCOUNT_XPRV_TRC20.")
    if not settings.TRC_GAS_WALLET_PRIVATE_KEY:
        raise ConfigurationError("TRC20 sweep requires TRC_GAS_WALLET_PRIVATE_KEY.")
    if not settings.TRC_TREASURY_ADDRESS:
        raise ConfigurationError("TRC20 sweep requires TRC_TREASURY_ADDRESS.")
    if not settings.TRONGRID_API_KEY:
        raise ConfigurationError("TRC20 sweep requires TRONGRID_API_KEY.")


def _tron_client() -> Any:
    from tronpy import Tron
    from tronpy.providers import HTTPProvider

    provider = HTTPProvider(
        endpoint_uri=settings.TRONGRID_BASE_URL,
        api_key=settings.TRONGRID_API_KEY,
    )
    return Tron(provider=provider)


def _derive_tron_keypair(xprv: str, index: int) -> tuple[bytes, str]:
    """Return (private_key_bytes, address) for the given BIP-44 index."""
    from bip_utils import Bip44, Bip44Changes, Bip44Coins

    ctx = Bip44.FromExtendedKey(xprv, Bip44Coins.TRON)
    child = ctx.Change(Bip44Changes.CHAIN_EXT).AddressIndex(index)
    priv = child.PrivateKey().Raw().ToBytes()
    addr = child.PublicKey().ToAddress()
    return priv, addr


def _usdt_contract(client: Any) -> Any:
    return client.get_contract(settings.USDT_TRC20_CONTRACT)


def _usdt_balance(client: Any, address: str) -> Decimal:
    contract = _usdt_contract(client)
    balance = int(contract.functions.balanceOf(address))
    return Decimal(balance) / USDT_DECIMALS


def _trx_balance(client: Any, address: str) -> Decimal:
    from tronpy.exceptions import AddressNotFound

    try:
        return Decimal(str(client.get_account_balance(address)))
    except AddressNotFound:  # new address that never received TRX
        return Decimal("0")


def _broadcast(txn: Any) -> str:
    """Broadcast and wait for the result; a failed contract call is an error."""
    result = txn.broadcast()
    info = result.wait(timeout=180)
    outcome = (info.get("receipt") or {}).get("result")
    if info.get("result") == "FAILED" or outcome not in (None, "SUCCESS"):
        raise RuntimeError(f"Transaction failed: {result.get('txid')} {outcome}")
    return result["txid"]


def _gas_wallet_address(client: Any) -> str:
    from tronpy.keys import PrivateKey

    key = PrivateKey(bytes.fromhex(settings.TRC_GAS_WALLET_PRIVATE_KEY.removeprefix("0x")))
    return key.public_key.to_base58check_address()


def _send_trx(client: Any, private_key_hex: str, to: str, amount_trx: Decimal) -> str:
    from tronpy.keys import PrivateKey

    key = PrivateKey(bytes.fromhex(private_key_hex.removeprefix("0x")))
    from_address = key.public_key.to_base58check_address()
    amount_sun = int(amount_trx * TRX_DECIMALS)
    txn = (
        client.trx.transfer(from_address, to, amount_sun)
        .build()
        .sign(key)
    )
    return _broadcast(txn)


def _sweep_usdt(client: Any, private_key_bytes: bytes, from_address: str, to: str, amount_wei: int) -> str:
    from tronpy.keys import PrivateKey

    contract = _usdt_contract(client)
    key = PrivateKey(private_key_bytes)
    txn = (
        contract.functions.transfer(to, amount_wei)
        .with_owner(from_address)
        .fee_limit(settings.TRC20_TRANSFER_FEE_LIMIT_SUN)
        .build()
        .sign(key)
    )
    return _broadcast(txn)


async def get_or_create_sweep_record(
    session: Any, deposit: Deposit, wallet: WalletAddress
) -> Trc20Sweep:
    from sqlalchemy import select

    existing = (
        await session.execute(select(Trc20Sweep).where(Trc20Sweep.deposit_id == deposit.id))
    ).scalar_one_or_none()
    if existing is not None:
        return existing

    record = Trc20Sweep(
        deposit_id=deposit.id,
        derived_address=wallet.address,
        derivation_index=wallet.derivation_index or 0,
        treasury_address=settings.TRC_TREASURY_ADDRESS,
        gross_amount_usd=deposit.gross_amount_usd,
        status="pending",
    )
    session.add(record)
    await session.flush()
    await session.refresh(record)
    return record


def _sweep_chain(index: int, expected: str) -> dict:
    """All blocking node calls (run in a thread)."""
    private_key, address = _derive_tron_keypair(settings.ACCOUNT_XPRV_TRC20, index)
    if address != expected:
        raise ConfigurationError(f"Derived address {address} does not match {expected}.")
    client = _tron_client()
    balance = _usdt_balance(client, address)
    result: dict[str, Any] = {"swept_amount_usd": balance}
    if balance <= 0:
        return result  # already moved by an earlier sweep of this address

    if _trx_balance(client, address) < settings.TRC20_GAS_MIN_TRX:
        topup = settings.TRC20_GAS_TOPUP_TRX
        result["gas_topup_tx_hash"] = _send_trx(
            client, settings.TRC_GAS_WALLET_PRIVATE_KEY, address, topup
        )
        result["gas_topup_amount_trx"] = topup

    result["sweep_tx_hash"] = _sweep_usdt(
        client, private_key, address, settings.TRC_TREASURY_ADDRESS, int(balance * USDT_DECIMALS)
    )
    try:  # leftover TRX: a failure here must not mark the sweep as failed
        leftover = _trx_balance(client, address) - settings.TRC20_GAS_DUST_TRX
        if leftover > 0:
            result["dust_return_tx_hash"] = _send_trx(
                client, private_key.hex(), _gas_wallet_address(client), leftover
            )
            result["dust_return_amount_trx"] = str(leftover)
    except Exception as exc:  # noqa: BLE001
        logger.warning("trc20.dust_return_failed address=%s error=%s", address, exc)
    return result


async def sweep_trc20_deposit(session: Any, deposit: Deposit, wallet: WalletAddress) -> Trc20Sweep:
    """Move one confirmed TRC20 USDT deposit to the treasury."""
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
        logger.exception("trc20.sweep_failed deposit=%s", deposit.id)
    await session.flush()
    return record
