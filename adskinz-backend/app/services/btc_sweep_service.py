"""Sweep all derived BTC addresses to the treasury once they hold enough.

No table: the explorer's unspent outputs are the source of truth, so an output
already spent (even unconfirmed) can never be sent twice.
"""

from __future__ import annotations

import logging
import math
from decimal import Decimal
from typing import Any

import httpx
from sqlalchemy import select

from app.config import settings
from app.core.errors import ConfigurationError
from app.database import session_scope
from app.models.finance import WalletAddress
from app.services import btc_tx

logger = logging.getLogger(__name__)

SATS = Decimal(100_000_000)
MAX_INPUTS = 150


def _key(index: int) -> tuple[bytes, Any, str]:
    """(public key, sign function, address) of one derived address."""
    from bip_utils import Base58Decoder, Base58Encoder, Bip44Changes, Bip84, Bip84Coins
    from coincurve import PrivateKey

    xprv = settings.ACCOUNT_XPRV_BTC
    if xprv.startswith("xprv"):  # same key, BIP84 prefix
        xprv = Base58Encoder.CheckEncode(bytes.fromhex("04b2430c") + Base58Decoder.CheckDecode(xprv)[4:])
    child = Bip84.FromExtendedKey(xprv, Bip84Coins.BITCOIN).Change(Bip44Changes.CHAIN_EXT).AddressIndex(index)
    secret = PrivateKey(child.PrivateKey().Raw().ToBytes())
    return (
        secret.public_key.format(compressed=True),
        lambda digest: secret.sign(digest, hasher=None),
        child.PublicKey().ToAddress(),
    )


def assert_configured() -> None:
    missing = [n for n in ("XPUB_BTC", "ACCOUNT_XPRV_BTC", "BTC_TREASURY_ADDRESS") if not getattr(settings, n)]
    if missing:
        raise ConfigurationError(f"BTC sweep requires {', '.join(missing)}.")
    if settings.BTC_ADDRESS_TYPE != "p2wpkh":
        raise ConfigurationError("BTC sweep only supports BTC_ADDRESS_TYPE=p2wpkh.")
    from app.services.wallet_service import derive_address

    if _key(0)[2] != derive_address("btc", 0):
        raise ConfigurationError("ACCOUNT_XPRV_BTC does not match XPUB_BTC.")
    btc_tx.script_for(settings.BTC_TREASURY_ADDRESS)


async def _pending(client: httpx.AsyncClient) -> list[tuple[str, int, int, str, int]]:
    """Confirmed unspent outputs: (txid, vout, sats, address, index)."""
    async with session_scope() as session:
        wallets = (
            await session.execute(
                select(WalletAddress.address, WalletAddress.derivation_index).where(
                    WalletAddress.network == "btc"
                )
            )
        ).all()
    base = settings.BTC_EXPLORER_BASE_URL
    tip = int((await client.get(f"{base}/blocks/tip/height")).raise_for_status().text)
    found = []
    for address, index in wallets:
        for u in (await client.get(f"{base}/address/{address}/utxo")).raise_for_status().json():
            status = u.get("status") or {}
            if not status.get("confirmed"):
                continue
            if tip - status["block_height"] + 1 < settings.DEPOSIT_MIN_CONFIRMATIONS_BTC:
                continue
            found.append((u["txid"], u["vout"], u["value"], address, index))
    return found


async def _fee_rate(client: httpx.AsyncClient) -> int:
    response = await client.get(f"{settings.BTC_EXPLORER_BASE_URL}/v1/fees/recommended")
    return max(1, int(response.raise_for_status().json()["halfHourFee"]))


async def status() -> dict[str, Any]:
    from app.jobs.deposits import _btc_usd_price

    async with httpx.AsyncClient(timeout=30) as client:
        utxos = await _pending(client)
        price = await _btc_usd_price(client)
    total = sum(u[2] for u in utxos)
    return {
        "pendingUsd": float((Decimal(total) / SATS * price).quantize(Decimal("0.01"))),
        "outputs": len(utxos),
    }


async def sweep() -> str | None:
    """Returns the transaction id, or None when below the threshold."""
    from app.jobs.deposits import _btc_usd_price

    assert_configured()
    async with httpx.AsyncClient(timeout=30) as client:
        rate = await _fee_rate(client)
        if rate > settings.BTC_MAX_FEE_RATE:
            raise RuntimeError(f"Fee rate {rate} sat/vB above BTC_MAX_FEE_RATE; will retry later.")
        # Outputs that cost more to spend than they hold are left alone.
        utxos = sorted((u for u in await _pending(client) if u[2] > 69 * rate), key=lambda u: -u[2])
        utxos = utxos[:MAX_INPUTS]
        price = await _btc_usd_price(client)
        total = sum(u[2] for u in utxos)
        if not utxos or Decimal(total) / SATS * price < settings.BTC_SWEEP_MIN_USD:
            return None
        inputs = []
        for txid, vout, sats, address, index in utxos:
            pubkey, sign, derived = _key(index)
            if derived != address:
                raise ConfigurationError(f"Derived address does not match {address}.")
            inputs.append((txid, vout, sats, pubkey, sign))
        fee = math.ceil((11 + 68 * len(inputs) + 43) * rate)
        if fee * 5 > total:
            raise RuntimeError("Fee would exceed 20% of the amount; will retry later.")
        raw = btc_tx.build_sweep(inputs, settings.BTC_TREASURY_ADDRESS, fee)
        response = await client.post(f"{settings.BTC_EXPLORER_BASE_URL}/tx", content=raw)
        if response.status_code != 200:
            raise RuntimeError(f"Broadcast refused: {response.text[:200]}")
    logger.info("btc.swept txid=%s inputs=%s sats=%s fee=%s", response.text, len(inputs), total, fee)
    return response.text.strip()
