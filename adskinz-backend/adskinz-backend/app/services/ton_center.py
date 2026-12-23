"""TON Center: incoming USDT transfers (API v3) and signed webhook (v1).

The webhook is (re)created at every startup, so its signing secret only lives in
memory (single worker). Anything missed in between is picked up by the
scheduled deposit watcher.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import logging
import time
import uuid

import httpx

from app.config import settings

logger = logging.getLogger(__name__)

_secret: str | None = None


def webhook_url() -> str:
    return f"{settings.PUBLIC_API_BASE_URL.rstrip('/')}/billing/ton-webhook"


def _headers() -> dict[str, str]:
    return {"X-API-Key": settings.TONCENTER_API_KEY} if settings.TONCENTER_API_KEY else {}


def decode_comment(payload: str | None) -> str | None:
    """Text comment from a jetton ``forward_payload`` (base64 BoC, opcode 0)."""
    if not payload:
        return None
    try:
        from pytoniq_core import Cell

        data = Cell.one_from_boc(base64.b64decode(payload)).begin_parse()
        if data.load_uint(32) != 0:
            return None
        return data.load_snake_string().strip() or None
    except Exception:  # noqa: BLE001 - not a text comment
        return None


async def incoming_usdt(client: httpx.AsyncClient, address: str) -> list[dict]:
    response = await client.get(
        f"{settings.TONCENTER_ROOT_URL}/api/v3/jetton/transfers",
        params={
            "owner_address": address,
            "jetton_master": settings.USDT_TON_JETTON_MASTER,
            "direction": "in",
            "limit": 100,
            "sort": "desc",
        },
        headers=_headers(),
    )
    response.raise_for_status()
    return response.json().get("jetton_transfers") or []


async def register_webhook() -> str | None:
    """Replace our subscription and resume it. Returns its id."""
    global _secret
    if not (settings.TONCENTER_API_KEY and settings.TON_DEPOSIT_ADDRESS):
        logger.warning("ton_webhook.skipped TONCENTER_API_KEY or TON_DEPOSIT_ADDRESS missing")
        return None
    base = f"{settings.TONCENTER_ROOT_URL}/api/webhooks/v1/subscriptions"
    url = webhook_url()

    def headers() -> dict[str, str]:
        return {**_headers(), "Idempotency-Key": uuid.uuid4().hex}

    async with httpx.AsyncClient(timeout=20) as client:
        listing = await client.get(base, params={"limit": 100}, headers=_headers())
        listing.raise_for_status()
        for sub in listing.json().get("subscriptions", []):
            if sub.get("url") == url:
                (await client.delete(f"{base}/{sub['id']}", headers=headers())).raise_for_status()

        created = await client.post(
            base,
            headers=headers(),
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
        _secret = data["secret"]
        sub_id = data["subscription"]["id"]
        (await client.post(f"{base}/{sub_id}/resume", headers=headers(), json={})).raise_for_status()
    return sub_id


def verify_signature(headers, body: bytes) -> bool:
    """Standard Webhooks signature, 5 minutes of clock tolerance."""
    msg_id = headers.get("webhook-id", "")
    stamp = headers.get("webhook-timestamp", "")
    received = headers.get("webhook-signature", "")
    if not (_secret and msg_id and stamp.isdigit() and received):
        return False
    if abs(time.time() - int(stamp)) > 300:
        return False
    key = base64.b64decode(_secret.removeprefix("whsec_"))
    digest = hmac.new(key, f"{msg_id}.{stamp}.".encode() + body, hashlib.sha256).digest()
    expected = "v1," + base64.b64encode(digest).decode()
    return any(hmac.compare_digest(expected.encode(), part.encode()) for part in received.split())
