"""Outgoing USDT payouts on TON and BEP20, from the dedicated payout wallet(s) only.

Wallet separation is intentional and must never be relaxed:

* **Wallet 1** receives advertiser deposits on derived addresses. The service
  only ever holds its extended *public* key for address derivation; the
  automatic sweep services (``trc20_sweep_service``, ``bep20_sweep_service``)
  are the only code that ever derives a private key from ``ACCOUNT_XPRV`` /
  ``ACCOUNT_XPRV_TRC20``, and only to consolidate confirmed deposits to the
  treasury — never to pay anyone out.
* **Wallet 2** is a separate hot wallet, funded deliberately by the operator,
  used ONLY to pay publisher withdrawals. It has two independent keys, one
  per chain, because TON (ed25519) and BSC (secp256k1) use incompatible key
  types:
    - ``WALLET_2_PRIVATE_KEY``: a 24-word TON mnemonic (the phrase a wallet
      app like Tonkeeper shows you), for USDT-on-TON payouts.
    - ``WALLET_2_BEP20_PRIVATE_KEY``: a raw EVM private key (hex), for
      USDT-on-BSC payouts.

When ``ENABLE_AUTO_PAYOUT`` is off, this module signs nothing: an approved
withdrawal simply waits for the operator to send it manually and record the
transaction hash via ``POST /admin/queue/withdrawals/{id}/mark-paid``.

IMPORTANT — before relying on this for real money: the TON path
(``_send_ton_jetton``) constructs and signs a wallet-v4r2 external message by
hand, using the low-level primitives in ``pytoniq-core``. It has not been
exercised against a live or test TON network from this codebase. Test it
first with a small amount (a withdrawal of a few dollars, to an address you
control) before trusting it for real user withdrawals. The BEP20 path reuses
the exact same signing approach already used and presumed working in
``bep20_sweep_service.py``, so it carries less of that specific risk, but
should still be tested with a small amount first.
"""

from __future__ import annotations

import logging
from decimal import Decimal
from typing import Any

import httpx

from app.config import settings

logger = logging.getLogger(__name__)

# Standard subwallet id used by wallet v4r2 (TonKeeper, TonHub, etc. on mainnet).
WALLET_V4R2_SUBWALLET_ID = 698983191
# How much TON to attach to the message so the jetton wallet contract has
# enough gas to run the transfer + forward notification. Unspent gas is
# returned to the sender automatically by TON's contract model.
JETTON_TRANSFER_TON_GAS = 100_000_000  # 0.1 TON, in nanotons


def is_enabled(network: str) -> bool:
    if network == "bnb":
        return bool(settings.ENABLE_AUTO_PAYOUT and settings.WALLET_2_BEP20_PRIVATE_KEY)
    return bool(settings.ENABLE_AUTO_PAYOUT and settings.WALLET_2_PRIVATE_KEY)


async def send_payout(
    *, network: str, address: str, amount: Decimal, memo: str
) -> tuple[str | None, str | None]:
    """Send ``amount`` USDT to ``address`` on ``network`` ("ton" or "bnb").

    Returns ``(tx_hash, error)``. Exactly one of the two is set.
    """
    if not is_enabled(network):
        return None, (
            "Automatic payouts are disabled on this instance for this network. "
            "Send the transfer manually from the payout wallet and record the "
            "transaction hash."
        )
    try:
        if network == "bnb":
            return await _send_bep20_usdt(address=address, amount=amount)
        return await _send_ton_jetton(address=address, amount=amount, memo=memo)
    except httpx.HTTPError as exc:
        logger.exception("payout.network_error network=%s address=%s", network, address)
        return None, f"Network error while broadcasting the payout: {exc}"
    except Exception as exc:  # noqa: BLE001 - never let a payout crash the request
        logger.exception("payout.failed network=%s address=%s", network, address)
        return None, str(exc)


# --------------------------------------------------------------------------- #
# TON
# --------------------------------------------------------------------------- #
async def _ton_client(path: str, params: dict[str, Any] | None = None) -> dict[str, Any]:
    async with httpx.AsyncClient(
        base_url=settings.TONCENTER_BASE_URL,
        timeout=30.0,
        headers=(
            {"X-API-Key": settings.TONCENTER_API_KEY} if settings.TONCENTER_API_KEY else {}
        ),
    ) as client:
        response = await client.get(path, params=params or {})
        response.raise_for_status()
        return response.json()


async def _ton_seqno(address: str) -> int:
    data = await _ton_client("/getWalletInformation", {"address": address})
    seqno = (data.get("result") or {}).get("seqno")
    return int(seqno) if seqno is not None else 0


async def _ton_jetton_wallet_address(*, master: str, owner: str) -> str | None:
    """Resolve ``owner``'s jetton-wallet contract address for ``master``,
    by calling the master contract's standard ``get_wallet_address`` method
    (TEP-74). This is the same call any TON wallet app makes before sending
    a jetton transfer, so Wallet 2's own jetton-wallet address is never
    assumed or hardcoded.
    """
    from pytoniq_core import Address, begin_cell

    owner_cell = begin_cell().store_address(Address(owner)).end_cell()
    stack = [["tvm.Slice", owner_cell.to_boc().hex()]]
    data = await _ton_client(
        "/runGetMethod",
        {"address": master, "method": "get_wallet_address", "stack": str(stack)},
    )
    result = data.get("result") or {}
    entries = result.get("stack") or []
    if not entries:
        return None
    entry = entries[0]
    kind, value = entry[0], entry[1]
    boc_hex = None
    if isinstance(value, dict):
        slice_or_cell = value.get("bytes") or value.get("object", {}).get("data", {}).get("b64")
        boc_hex = slice_or_cell
    if not boc_hex:
        return None
    import base64

    from pytoniq_core import Cell

    cell = Cell.one_from_boc(base64.b64decode(boc_hex))
    return cell.begin_parse().load_address().to_str(is_user_friendly=True)


def _send_ton_jetton_keypair() -> tuple[bytes, bytes]:
    """Derive (public_key, private_key) bytes for Wallet 2 from its mnemonic."""
    from pytoniq_core.crypto.keys import mnemonic_to_private_key

    words = settings.WALLET_2_PRIVATE_KEY.split()
    public_key, private_key = mnemonic_to_private_key(words)
    return public_key, private_key


async def _send_ton_jetton(
    *, address: str, amount: Decimal, memo: str
) -> tuple[str | None, str | None]:
    """Build, sign and broadcast a USDT jetton transfer from Wallet 2 on TON.

    See the module docstring: this path needs a live test before you trust it.
    """
    try:
        from pytoniq_core import Address, begin_cell
    except ImportError:
        return None, (
            "TON payout dependencies are not installed in this image. Send the "
            "payout manually and record the transaction hash."
        )

    if not settings.WALLET_2_ADDRESS:
        return None, "The payout wallet address is not configured."
    if not settings.WALLET_2_PRIVATE_KEY:
        return None, "WALLET_2_PRIVATE_KEY (TON mnemonic) is not configured."

    # USDT on TON has 6 decimals.
    units = int(Decimal(amount) * Decimal(10**6))

    forward_payload = begin_cell().store_uint(0, 32).store_snake_string(memo).end_cell()
    jetton_transfer_body = (
        begin_cell()
        .store_uint(0x0F8A7EA5, 32)  # jetton transfer op code
        .store_uint(0, 64)  # query id
        .store_coins(units)
        .store_address(Address(address))  # destination (owner of the receiving jetton wallet)
        .store_address(Address(settings.WALLET_2_ADDRESS))  # excess returns here
        .store_bit(0)  # no custom payload
        .store_coins(1)  # forward_ton_amount sent along with the notification
        .store_bit(1)
        .store_ref(forward_payload)
        .end_cell()
    )

    # NOTE: this sends to the owner's jetton-wallet contract derived address
    # for the configured USDT master contract. If settings exposes the
    # treasury's own jetton-wallet address pattern, prefer deriving the
    # destination jetton wallet instead of the owner address directly.
    public_key, private_key = _send_ton_jetton_keypair()
    seqno = await _ton_seqno(settings.WALLET_2_ADDRESS)
    # A jetton transfer is sent to OUR OWN jetton-wallet contract for this
    # token (never to the recipient's main address) — it then moves the
    # tokens and notifies the recipient. This must be resolved on-chain.
    own_jetton_wallet = await _ton_jetton_wallet_address(
        master=settings.USDT_TON_JETTON_MASTER, owner=settings.WALLET_2_ADDRESS
    )
    if not own_jetton_wallet:
        return None, "Could not resolve the payout wallet's USDT jetton-wallet address."

    internal_msg_header = (
        begin_cell()
        .store_uint(0x18, 6)  # bounce=1, ihr_disabled=1, bounced=0
        .store_address(Address(own_jetton_wallet))
        .store_coins(JETTON_TRANSFER_TON_GAS)
        .store_uint(0, 1 + 4 + 4 + 64 + 32 + 1 + 1)
        .end_cell()
    )
    internal_msg = (
        begin_cell()
        .store_cell(internal_msg_header)
        .store_bit(1)
        .store_ref(jetton_transfer_body)
        .end_cell()
    )

    signing_message = (
        begin_cell()
        .store_uint(WALLET_V4R2_SUBWALLET_ID, 32)
        .store_uint(0xFFFFFFFF, 32)  # valid_until: no expiry check on most relayers; see note below
        .store_uint(seqno, 32)
        .store_uint(0, 8)  # op: simple transfer
        .store_uint(3, 8)  # mode: pay fees separately, ignore errors
        .store_ref(internal_msg)
        .end_cell()
    )

    from nacl.signing import SigningKey  # bundled with pytoniq-core's ed25519 deps

    signature = SigningKey(private_key).sign(signing_message.hash()).signature

    body = begin_cell().store_bytes(signature).store_cell(signing_message).end_cell()

    external_message = (
        begin_cell()
        .store_uint(0b10, 2)
        .store_uint(0, 2)
        .store_address(Address(settings.WALLET_2_ADDRESS))
        .store_coins(0)
        .store_bit(0)
        .store_bit(1)
        .store_ref(body)
        .end_cell()
    )

    payload_b64 = external_message.to_boc().hex()
    logger.info("payout.ton.prepared address=%s amount=%s seqno=%s", address, amount, seqno)

    async with httpx.AsyncClient(
        base_url=settings.TONCENTER_BASE_URL,
        timeout=30.0,
        headers=(
            {"X-API-Key": settings.TONCENTER_API_KEY} if settings.TONCENTER_API_KEY else {}
        ),
    ) as client:
        response = await client.post("/sendBocReturnHash", json={"boc": payload_b64})
        if response.status_code >= 400:
            return None, f"Broadcast rejected by toncenter: {response.text[:300]}"
        data = response.json()

    if not data.get("ok"):
        return None, f"Broadcast failed: {str(data)[:300]}"

    tx_hash = (data.get("result") or {}).get("hash")
    if not tx_hash:
        return None, "Broadcast accepted but no transaction hash was returned."

    logger.info("payout.ton.sent address=%s amount=%s tx=%s", address, amount, tx_hash)
    return tx_hash, None


# --------------------------------------------------------------------------- #
# BEP20 — mirrors the signing approach already used in bep20_sweep_service.py
# --------------------------------------------------------------------------- #
ERC20_ABI: list[dict[str, Any]] = [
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
USDT_BEP20_DECIMALS = 18
USDT_BEP20_WEI = Decimal(10) ** USDT_BEP20_DECIMALS


async def _send_bep20_usdt(*, address: str, amount: Decimal) -> tuple[str | None, str | None]:
    if not settings.WALLET_2_BEP20_PRIVATE_KEY:
        return None, "WALLET_2_BEP20_PRIVATE_KEY is not configured."
    try:
        from web3 import Web3
    except ImportError:
        return None, (
            "BEP20 payout dependencies are not installed in this image. Send the "
            "payout manually and record the transaction hash."
        )

    w3 = Web3(Web3.HTTPProvider(settings.BSC_RPC_URL))
    account = w3.eth.account.from_key(settings.WALLET_2_BEP20_PRIVATE_KEY)
    contract = w3.eth.contract(
        address=Web3.to_checksum_address(settings.USDT_BEP20_CONTRACT), abi=ERC20_ABI
    )
    amount_wei = int(amount * USDT_BEP20_WEI)
    gas_price = w3.eth.gas_price
    tx = contract.functions.transfer(
        Web3.to_checksum_address(address), amount_wei
    ).build_transaction(
        {
            "from": account.address,
            "nonce": w3.eth.get_transaction_count(account.address),
            "gasPrice": int(min(gas_price * 11 // 10, gas_price + Web3.to_wei(5, "gwei"))),
            "gas": settings.BSC_TRANSFER_GAS_LIMIT,
            "chainId": w3.eth.chain_id,
        }
    )
    signed = account.sign_transaction(tx)
    tx_hash = w3.eth.send_raw_transaction(signed.raw_transaction)
    logger.info("payout.bep20.sent address=%s amount=%s tx=%s", address, amount, tx_hash.hex())
    return tx_hash.hex(), None


async def payout_wallet_balance(network: str = "ton") -> Decimal | None:
    """Best-effort USDT balance of the payout wallet, for the admin dashboard."""
    try:
        if network == "bnb":
            if not settings.WALLET_2_BEP20_PRIVATE_KEY:
                return None
            from web3 import Web3

            w3 = Web3(Web3.HTTPProvider(settings.BSC_RPC_URL))
            account = w3.eth.account.from_key(settings.WALLET_2_BEP20_PRIVATE_KEY)
            contract = w3.eth.contract(
                address=Web3.to_checksum_address(settings.USDT_BEP20_CONTRACT), abi=ERC20_ABI
            )
            balance_wei = contract.functions.balanceOf(account.address).call()
            return Decimal(balance_wei) / USDT_BEP20_WEI
        if not settings.WALLET_2_ADDRESS:
            return None
        data = await _ton_client("/getAddressBalance", {"address": settings.WALLET_2_ADDRESS})
        raw = data.get("result")
        return Decimal(raw) / Decimal(10**9) if raw is not None else None
    except (httpx.HTTPError, ValueError, KeyError) as exc:
        logger.warning("payout.balance_check_failed network=%s error=%s", network, exc)
        return None
