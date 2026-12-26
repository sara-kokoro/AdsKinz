"""Watch-only wallet service.

Security model — this is the part of the system that must never be weakened:

* The service knows the **extended public keys** (``XPUB_TRC20``,
  ``XPUB_BEP20``) and one fixed ``TON_DEPOSIT_ADDRESS``. From an xpub it can
  derive receiving addresses, but it cannot derive any private key.
* The BIP-39 mnemonic seed is **never** present in this codebase, in the
  database, or in an environment variable. Consolidating deposits ("sweep") is
  a manual operation the operator runs locally with ``scripts/sweep.py``, which
  is deliberately excluded from the Docker image.
* No outgoing transaction is ever signed from a derived deposit address.
  Publisher payouts are sent from a completely separate hot wallet
  (``WALLET_2_PRIVATE_KEY``) that never receives advertiser deposits.
"""

from __future__ import annotations

import hashlib
import logging
import uuid
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.core.errors import ConfigurationError, ValidationError
from app.models.accounts import Advertiser
from app.models.finance import WalletAddress
from app.schemas.billing import (
    NETWORK_LABELS,
    NETWORK_WARNINGS,
    DepositAddressResponse,
)

logger = logging.getLogger(__name__)

TRC20_PATH = "m/44'/195'/0'/0/{index}"
BSC_PATH = "m/44'/60'/0'/0/{index}"

BTC_PATH_P2WPKH = "m/84'/0'/0'/0/{index}"
BTC_PATH_P2PKH = "m/44'/0'/0'/0/{index}"



def btc_enabled() -> bool:
    """Bitcoin deposits need the flag AND an extended public key."""
    return bool(settings.ENABLE_BTC_DEPOSITS and settings.XPUB_BTC)


# --------------------------------------------------------------------------- #
# Address derivation
# --------------------------------------------------------------------------- #
def _derive_tron(xpub: str, index: int) -> str:
    """Derive a TRON receiving address from the account-level xpub."""
    from bip_utils import Bip44, Bip44Changes, Bip44Coins

    ctx = Bip44.FromExtendedKey(xpub, Bip44Coins.TRON)
    return (
        ctx.Change(Bip44Changes.CHAIN_EXT)
        .AddressIndex(index)
        .PublicKey()
        .ToAddress()
    )


def _derive_bsc(xpub: str, index: int) -> str:
    """Derive a BNB Smart Chain (BEP20) receiving address."""
    from bip_utils import Bip44, Bip44Changes, Bip44Coins

    ctx = Bip44.FromExtendedKey(xpub, Bip44Coins.BINANCE_SMART_CHAIN)
    return (
        ctx.Change(Bip44Changes.CHAIN_EXT)
        .AddressIndex(index)
        .PublicKey()
        .ToAddress()
    )


def _derive_btc(xpub: str, index: int) -> str:
    """Derive a Bitcoin receiving address from the account-level public key.

    ``BTC_ADDRESS_TYPE=p2wpkh`` expects a BIP84 ``zpub`` (bc1q… addresses);
    ``p2pkh`` expects a plain ``xpub`` (1… addresses).
    """
    from bip_utils import Bip44, Bip44Changes, Bip44Coins, Bip84, Bip84Coins

    if settings.BTC_ADDRESS_TYPE != "p2pkh" and xpub.startswith("xpub"):
        from bip_utils import Base58Decoder, Base58Encoder

        raw = Base58Decoder.CheckDecode(xpub)
        xpub = Base58Encoder.CheckEncode(bytes.fromhex("04b24746") + raw[4:])  # zpub
    if settings.BTC_ADDRESS_TYPE == "p2pkh":
        ctx = Bip44.FromExtendedKey(xpub, Bip44Coins.BITCOIN)
    else:
        ctx = Bip84.FromExtendedKey(xpub, Bip84Coins.BITCOIN)
    return ctx.Change(Bip44Changes.CHAIN_EXT).AddressIndex(index).PublicKey().ToAddress()


def _derive_ton(_index: int) -> str:
    if not settings.TON_DEPOSIT_ADDRESS:
        raise ConfigurationError("TON deposits are not configured on this instance.")
    # TON uses a single shared address; advertisers are told apart by memo.
    return settings.TON_DEPOSIT_ADDRESS.strip()


def _derive_trc20(index: int) -> str:
    if not settings.XPUB_TRC20:
        raise ConfigurationError("TRC20 deposits are not configured on this instance.")
    return _derive_tron(settings.XPUB_TRC20, index)


def _derive_bnb(index: int) -> str:
    # A private key (xprv) must never be accepted here.
    if not settings.XPUB_BEP20.startswith("xpub"):
        raise ConfigurationError("BNB deposits are not configured on this instance.")
    return _derive_bsc(settings.XPUB_BEP20, index)


def _derive_eth(index: int) -> str:
    if not settings.MEGANODE_ETH_RPC_URL:
        raise ConfigurationError("Ethereum deposits are not configured on this instance.")
    return _derive_bnb(index)


def _derive_btc_network(index: int) -> str:
    if not btc_enabled():
        raise ConfigurationError("Bitcoin deposits are not enabled on this instance.")
    return _derive_btc(settings.XPUB_BTC, index)


# One line per deposit network. To add a coin later: write its ``_derive_xxx``
# function above, register it here, and add its label / warning in
# app/schemas/billing.py. Everything else (address refresh when a setting
# changes, validation of the network name) follows automatically.
_DERIVERS = {
    "ton": _derive_ton,
    "trc20": _derive_trc20,
    "bnb": _derive_bnb,
    "eth": _derive_eth,
    "btc": _derive_btc_network,
}
SUPPORTED_NETWORKS = tuple(_DERIVERS)


def available_networks() -> list[dict[str, str]]:
    """Networks whose settings are filled in right now (probed with index 0)."""
    out: list[dict[str, str]] = []
    for network in SUPPORTED_NETWORKS:
        try:
            _DERIVERS[network](0)
        except ConfigurationError:
            continue
        except Exception:  # noqa: BLE001 - a broken key must not hide the other networks
            logger.exception("wallet.network_probe_failed network=%s", network)
            continue
        out.append(
            {
                "id": network,
                "label": NETWORK_LABELS.get(network, network.upper()),
                "asset": "BTC" if network == "btc" else "USDT",
            }
        )
    return out


def derive_address(network: str, index: int) -> str:
    """Public entry point for derivation. Never touches a private key."""
    deriver = _DERIVERS.get(network)
    if deriver is None:
        raise ValidationError("Unsupported deposit network.")
    return deriver(index)


_MEMO_ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"
_MEMO_LENGTH = 27


def memo_for_advertiser(advertiser: Advertiser) -> str:
    """Deterministic, collision-free TON memo derived from the account.

    A long mixed-case/digit string (e.g. "URZGHJIURruttHjSGJI68852HJJ"), with
    no prefix or suffix: just a SHA-256 digest of the advertiser's id, encoded
    in the same base62-style alphabet seen on-chain. It never reveals the
    advertiser's internal id or HD index, and is stored once per advertiser
    in ``WalletAddress.memo`` when first generated, so changing this function
    never breaks a memo already shown to a user.
    """
    digest = hashlib.sha256(f"adskinz-ton-memo:{advertiser.id}".encode()).digest()
    value = int.from_bytes(digest, "big")
    base = len(_MEMO_ALPHABET)
    out: list[str] = []
    for _ in range(_MEMO_LENGTH):
        value, rem = divmod(value, base)
        out.append(_MEMO_ALPHABET[rem])
    return "".join(out)


def is_current_memo_format(memo: str | None) -> bool:
    """True for a memo made by ``memo_for_advertiser`` (27 letters/digits)."""
    return bool(memo) and len(memo) == _MEMO_LENGTH and memo.isalnum()  # type: ignore[arg-type]


def derivation_path(network: str, index: int) -> str | None:
    if network == "trc20":
        return TRC20_PATH.format(index=index)
    if network in ("bnb", "eth"):
        return BSC_PATH.format(index=index)
    if network == "btc":
        return (
            BTC_PATH_P2PKH if settings.BTC_ADDRESS_TYPE == "p2pkh" else BTC_PATH_P2WPKH
        ).format(index=index)
    return None


# --------------------------------------------------------------------------- #
# Persistence
# --------------------------------------------------------------------------- #
async def get_or_create_address(
    session: AsyncSession, advertiser: Advertiser, network: str
) -> WalletAddress:
    """Return the advertiser's deposit address for a network, deriving once.

    The row is a cache: derivation is deterministic, but persisting it lets the
    deposit watcher scan a small indexed table instead of re-deriving thousands
    of addresses on every poll.
    """
    network = network.strip().lower()
    if network not in SUPPORTED_NETWORKS:
        raise ValidationError(
            f"Unsupported deposit network. Use one of: {', '.join(SUPPORTED_NETWORKS)}."
        )

    existing = (
        await session.execute(
            select(WalletAddress).where(
                WalletAddress.advertiser_id == advertiser.id,
                WalletAddress.network == network,
            )
        )
    ).scalar_one_or_none()
    if existing is not None:
        await refresh_record(session, existing, advertiser)
        return existing

    index = advertiser.hd_wallet_index
    record = WalletAddress(
        advertiser_id=advertiser.id,
        network=network,
        address=derive_address(network, index),
        memo=memo_for_advertiser(advertiser) if network == "ton" else None,
        derivation_path=derivation_path(network, index),
        derivation_index=index if network != "ton" else None,
    )
    session.add(record)
    await session.commit()
    await session.refresh(record)
    logger.info(
        "wallet.address_derived advertiser=%s network=%s index=%s",
        advertiser.id, network, index,
    )
    return record


def _refresh_fields(record: WalletAddress, advertiser: Advertiser) -> bool:
    """Bring a stored row in line with the *current* settings. True if changed.

    The row is only a cache, so it must never override the configuration: when
    TON_DEPOSIT_ADDRESS / XPUB_* change, the next read (or the startup sync)
    updates the stored address, and old-format TON memos (e.g. ``AK000001``)
    are replaced by the current 27-character memo.
    """
    changed = False
    index = advertiser.hd_wallet_index
    try:
        expected = derive_address(record.network, index)
    except ConfigurationError:
        # Network switched off: keep what we have instead of breaking the page.
        return False
    if record.address != expected:
        record.address = expected
        record.derivation_path = derivation_path(record.network, index)
        record.derivation_index = index if record.network != "ton" else None
        changed = True
    if record.network == "ton" and not is_current_memo_format(record.memo):
        record.memo = memo_for_advertiser(advertiser)
        changed = True
    return changed


async def refresh_record(
    session: AsyncSession, record: WalletAddress, advertiser: Advertiser
) -> bool:
    if not _refresh_fields(record, advertiser):
        return False
    await session.commit()
    await session.refresh(record)
    logger.info(
        "wallet.address_refreshed advertiser=%s network=%s", advertiser.id, record.network
    )
    return True


async def sync_all_addresses(
    session: AsyncSession, networks: tuple[str, ...] | None = None
) -> int:
    """Refresh every stored deposit address after a settings change.

    Run at startup (all networks) and by the TON watcher (TON only), so a new
    ``TON_DEPOSIT_ADDRESS`` / ``XPUB_*`` is picked up without a migration or a
    manual reset, even for accounts that have not opened their deposit page.
    """
    stmt = select(WalletAddress, Advertiser).join(
        Advertiser, Advertiser.id == WalletAddress.advertiser_id
    )
    if networks:
        stmt = stmt.where(WalletAddress.network.in_(networks))
    changed = 0
    for record, advertiser in (await session.execute(stmt)).all():
        if _refresh_fields(record, advertiser):
            changed += 1
    if changed:
        await session.commit()
        logger.warning("wallet.addresses_synced changed=%s", changed)
    return changed


def _qr_payload(network: str, address: str, memo: str | None) -> str:
    """Contenu du QR code. Il doit envoyer le BON jeton, pas la monnaie native.

    * TON : lien ``ton://transfer`` avec ``jetton=`` (l'USDT est un jetton) ;
      sans ce paramètre Tonkeeper/Wallet enverraient des TON, jamais crédités.
    * TRC20 / BEP20 : l'adresse seule. Les URI ``tron:`` / ``ethereum:...@56``
      déclenchent l'envoi de TRX / BNB dans beaucoup de portefeuilles ;
      l'adresse nue est lue partout et l'utilisateur choisit l'USDT.
    * BTC : URI ``bitcoin:`` standard (BIP21).
    """
    if network == "ton":
        params = [f"jetton={settings.USDT_TON_JETTON_MASTER}"]
        if memo:
            params.append(f"text={memo}")
        return f"ton://transfer/{address}?{'&'.join(params)}"
    if network == "btc":
        return f"bitcoin:{address}"
    return address


async def build_deposit_address_response(
    session: AsyncSession, advertiser: Advertiser, network: str
) -> DepositAddressResponse:
    record = await get_or_create_address(session, advertiser, network)
    fee = {"trc20": settings.TRC20_DEPOSIT_FEE_USDT, "eth": settings.ETH_DEPOSIT_FEE_USDT}.get(network, Decimal("0.00"))
    confirmations = {
        "ton": settings.DEPOSIT_MIN_CONFIRMATIONS_TON,
        "trc20": settings.DEPOSIT_MIN_CONFIRMATIONS_TRC20,
        "bnb": settings.DEPOSIT_MIN_CONFIRMATIONS_BEP20,
        "eth": settings.DEPOSIT_MIN_CONFIRMATIONS_ETH,
        "btc": settings.DEPOSIT_MIN_CONFIRMATIONS_BTC,
    }.get(network, 1)

    return DepositAddressResponse(
        network=network,  # type: ignore[arg-type]
        asset="BTC" if network == "btc" else "USDT",
        label=NETWORK_LABELS.get(network, network.upper()),
        address=record.address,
        memo=record.memo,
        memo_required=network == "ton",
        qr_payload=_qr_payload(network, record.address, record.memo),
        min_deposit={"btc": settings.BTC_MIN_DEPOSIT_USD, "eth": settings.ETH_MIN_DEPOSIT_USDT}.get(network, Decimal("1.00")),
        fee_usdt=fee,
        fee_note=(
            f"A {fee} USDT network fee is deducted from every TRC20 deposit."
            if fee > 0
            else None
        ),
        confirmations_required=confirmations,
        warning=NETWORK_WARNINGS.get(
            network, f"Send only the supported asset on the {network.upper()} network."
        ),
    )


async def address_index(session: AsyncSession) -> dict[str, tuple[uuid.UUID, str]]:
    """Map ``address|memo`` -> ``(advertiser_id, network)`` for the watcher."""
    rows = (await session.execute(select(WalletAddress))).scalars().all()
    index: dict[str, tuple[uuid.UUID, str]] = {}
    for row in rows:
        if row.network == "ton":
            if row.memo:
                index[f"ton:{row.memo.lower()}"] = (row.advertiser_id, "ton")
        else:
            index[f"{row.network}:{row.address.lower()}"] = (row.advertiser_id, row.network)
    return index


def net_credited_amount(network: str, gross: Decimal) -> tuple[Decimal, Decimal]:
    """Split an on-chain amount into ``(net_credited, fee_withheld)``."""
    fees = {"trc20": settings.TRC20_DEPOSIT_FEE_USDT, "eth": settings.ETH_DEPOSIT_FEE_USDT}
    if network in fees:
        fee = fees[network]
        net = gross - fee
        if net <= 0:
            return Decimal("0.00"), gross
        return net.quantize(Decimal("0.01")), fee
    return gross.quantize(Decimal("0.01")), Decimal("0.00")


# --------------------------------------------------------------------------- #
# Payouts (Wallet 2 only)
# --------------------------------------------------------------------------- #
def payout_wallet_configured() -> bool:
    """Whether the dedicated payout wallet is available.

    This wallet is entirely separate from the deposit wallet: its key signs
    outgoing publisher payouts and nothing else, and it never holds the funds
    received on derived deposit addresses.
    """
    return bool(settings.WALLET_2_PRIVATE_KEY) and settings.ENABLE_AUTO_PAYOUT


def assert_never_sweeps_deposits() -> None:
    """Documented guard rail.

    Deposit addresses derived from Wallet 1 are watch-only in this service.
    Any attempt to build a spending transaction from them is a programming
    error: consolidation is manual, local, and outside the deployed container.
    """
    raise ConfigurationError(
        "Sweeping deposit addresses is a manual operation and is not available "
        "from the deployed service."
    )
