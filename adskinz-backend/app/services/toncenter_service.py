"""TON Center: incoming USDT transfers (API v3) and webhook signatures."""

from __future__ import annotations

import base64
import hashlib
import hmac
import logging
import time
import uuid
from decimal import Decimal
from typing import Any

import httpx

from app.config import settings

logger = logging.getLogger(__name__)

# Signing secret of the webhook created at startup (memory only, single worker).
_webhook_secret = ""


def webhook_url() -> str:
    return f"{settings.PUBLIC_API_BASE_URL.rstrip('/')}/billing/ton-webhook"


async def register_webhook() -> str | None:
    """Delete our previous subscription, create a new one and resume it."""
    global _webhook_secret
    if not (settings.TONCENTER_API_KEY and settings.TON_DEPOSIT_ADDRESS):
        return None
    base = settings.TONCENTER_WEBHOOKS_URL
    url = webhook_url()
    auth = {"X-API-Key": settings.TONCENTER_API_KEY}

    def write() -> dict[str, str]:
        return {**auth, "Idempotency-Key": str(uuid.uuid4())}

    async with httpx.AsyncClient(timeout=30) as client:
        listing = await client.get(base, headers=auth, params={"limit": 100})
        listing.raise_for_status()
        for sub in listing.json().get("subscriptions", []):
            if sub.get("url") == url:
                (await client.delete(f"{base}/{sub['id']}", headers=write())).raise_for_status()
        created = await client.post(
            base,
            headers=write(),
            json={
                "url": url,
                "event_type": "jetton_transfers",
                "start_mc_seqno": "latest",
                "addresses": [settings.TON_DEPOSIT_ADDRESS.strip()],
                "filters": {
                    "direction": "incoming",
                    "jetton_masters": [settings.USDT_TON_JETTON_MASTER],
                },
            },
        )
        created.raise_for_status()
        data = created.json()
        _webhook_secret = data["secret"]
        sub_id = data["subscription"]["id"]
        (await client.post(f"{base}/{sub_id}/resume", headers=write())).raise_for_status()
    return sub_id


def hash_hex(value: str) -> str:
    """TON Center gives hashes in base64; we store and compare them in hex."""
    try:
        raw = base64.b64decode(value + "=" * (-len(value) % 4))
    except ValueError:
        return value.lower()
    return raw.hex() if len(raw) == 32 else value.lower()


def raw_address(value: Any) -> str:
    text = str(value or "").strip()
    if not text:
        return ""
    try:
        from pytoniq_core import Address

        return Address(text).to_str(is_user_friendly=False).lower()
    except Exception:  # noqa: BLE001
        return text.lower()


def _comment(item: dict) -> str | None:
    decoded = item.get("decoded_forward_payload")
    if isinstance(decoded, dict) and isinstance(decoded.get("comment"), str):
        return decoded["comment"].strip() or None
    payload = item.get("forward_payload")
    if not payload:
        return None
    try:
        from pytoniq_core import Cell

        cell = Cell.one_from_boc(base64.b64decode(payload)).begin_parse()
        if cell.load_uint(32) != 0:  # 0 = text comment
            return None
        return cell.load_snake_string().strip() or None
    except Exception:  # noqa: BLE001
        return None


async def _tonapi_comments(client: httpx.AsyncClient, address: str) -> dict[tuple[str, int], str]:
    """Optional fallback (only if TONAPI_API_KEY is set) for transfers whose
    comment TON Center does not return. Used for the comment ONLY: the
    transaction identity always comes from TON Center, so no double credit."""
    if not settings.TONAPI_API_KEY:
        return {}
    try:
        response = await client.get(
            f"{settings.TONAPI_BASE_URL.rstrip('/')}/v2/accounts/{address}/events",
            params={"limit": 100, "subject_only": "true"},
            headers={"Authorization": f"Bearer {settings.TONAPI_API_KEY}"},
        )
        response.raise_for_status()
        found: dict[tuple[str, int], str] = {}
        for event in response.json().get("events") or []:
            for action in event.get("actions") or []:
                details = action.get("JettonTransfer") or {}
                comment = str(details.get("comment") or "").strip()
                if comment:
                    key = (str(event.get("event_id", "")).lower(), int(details.get("amount", 0)))
                    found[key] = comment
        return found
    except (httpx.HTTPError, ValueError, TypeError) as exc:
        logger.warning("toncenter.tonapi_fallback_failed error=%s", exc)
        return {}


async def incoming_usdt(client: httpx.AsyncClient, address: str) -> list[dict]:
    """Return ``[{tx_hash, amount, memo}]`` for USDT received by ``address``."""
    headers = {"X-API-Key": settings.TONCENTER_API_KEY} if settings.TONCENTER_API_KEY else {}
    response = await client.get(
        f"{settings.TONCENTER_V3_URL.rstrip('/')}/jetton/transfers",
        params={
            "owner_address": address,
            "jetton_master": settings.USDT_TON_JETTON_MASTER,
            "direction": "in",
            "limit": 100,
            "sort": "desc",
        },
        headers=headers,
    )
    response.raise_for_status()
    master = raw_address(settings.USDT_TON_JETTON_MASTER)
    mine = raw_address(address)
    fallback: dict[tuple[str, int], str] | None = None
    out: list[dict] = []
    for item in response.json().get("jetton_transfers") or []:
        if (
            item.get("transaction_aborted")
            or raw_address(item.get("jetton_master")) != master
            or raw_address(item.get("destination")) != mine
            or not item.get("transaction_hash")
        ):
            continue
        units = int(item.get("amount") or 0)
        if units <= 0:
            continue
        memo = _comment(item)
        if memo is None:
            if fallback is None:
                fallback = await _tonapi_comments(client, address)
            memo = fallback.get((hash_hex(str(item.get("trace_id") or "")), units))
        if memo is None:
            logger.warning("toncenter.transfer_without_memo tx=%s", item["transaction_hash"])
            continue
        out.append(
            {
                "tx_hash": hash_hex(item["transaction_hash"]),
                "amount": Decimal(units) / Decimal(10**6),
                "memo": memo,
            }
        )
    return out


def verify_webhook(body: bytes, msg_id: str, timestamp: str, signatures: str) -> bool:
    """Standard Webhooks signature check, as used by TON Center."""
    secret = _webhook_secret
    if not (secret and msg_id and timestamp.isdigit() and signatures):
        return False
    if abs(time.time() - int(timestamp)) > 300:
        return False
    key = base64.b64decode(secret.removeprefix("whsec_"))
    signed = f"{msg_id}.{timestamp}.".encode() + body
    expected = "v1," + base64.b64encode(hmac.new(key, signed, hashlib.sha256).digest()).decode()
    return any(hmac.compare_digest(expected, sig) for sig in signatures.split())
