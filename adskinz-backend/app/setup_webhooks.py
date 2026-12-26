"""Run once in the Koyeb console:  python -m app.setup_webhooks

Creates the TON Center webhook, registers the Paymento IPN URL and checks that
XPUB_BEP20 and ACCOUNT_XPRV belong to the same wallet.
"""

from __future__ import annotations

import asyncio
import uuid

import httpx

from app.config import settings

BASE = settings.PUBLIC_API_BASE_URL.rstrip("/")
WEBHOOKS = "https://toncenter.com/api/webhooks/v1/subscriptions"


def check_bep20() -> None:
    if not (settings.XPUB_BEP20 and settings.ACCOUNT_XPRV):
        print("BEP20: XPUB_BEP20 or ACCOUNT_XPRV is missing.")
        return
    from app.services.bep20_sweep_service import _derive_bsc_keypair
    from app.services.wallet_service import _derive_bsc

    same = _derive_bsc(settings.XPUB_BEP20, 0) == _derive_bsc_keypair(settings.ACCOUNT_XPRV, 0)[1]
    print("BEP20 keys match." if same else "ERROR: XPUB_BEP20 and ACCOUNT_XPRV do NOT match.")


async def setup_ton(client: httpx.AsyncClient) -> None:
    if not settings.TONCENTER_API_KEY:
        print("TON: TONCENTER_API_KEY is missing.")
        return
    headers = {"X-API-Key": settings.TONCENTER_API_KEY}
    url = f"{BASE}/billing/ton-webhook"
    listing = await client.get(WEBHOOKS, headers=headers)
    listing.raise_for_status()
    for sub in listing.json().get("subscriptions", []):
        if sub["url"] == url:
            print(f"TON webhook already exists: id={sub['id']} status={sub['status']}")
            print("Secret lost or status expired? Delete it and run this again.")
            return
    created = await client.post(
        WEBHOOKS,
        headers={**headers, "Idempotency-Key": str(uuid.uuid4())},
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
    if created.is_error:
        print("TON webhook refused:", created.status_code, created.text)
        return
    data = created.json()
    sub_id = data["subscription"]["id"]
    print(f"TON webhook created: id={sub_id}")
    print(f"Add this to Koyeb:  TON_WEBHOOK_SECRET={data['secret']}")
    resumed = await client.post(
        f"{WEBHOOKS}/{sub_id}/resume", headers={**headers, "Idempotency-Key": str(uuid.uuid4())}
    )
    print("Delivery started." if resumed.is_success else f"Resume failed: {resumed.text}")


async def setup_paymento(client: httpx.AsyncClient) -> None:
    if not settings.PAYMENTO_API_KEY:
        print("Paymento: PAYMENTO_API_KEY is missing.")
        return
    response = await client.post(
        f"{settings.PAYMENTO_BASE_URL.rstrip('/')}/payment/settings",
        headers={"Api-Key": settings.PAYMENTO_API_KEY},
        json={"IPN_Url": f"{BASE}/billing/paymento-ipn", "IPN_Method": 1},
    )
    print("Paymento IPN:", response.status_code, response.text)


async def main() -> None:
    check_bep20()
    async with httpx.AsyncClient(timeout=30) as client:
        await setup_ton(client)
        await setup_paymento(client)


if __name__ == "__main__":
    asyncio.run(main())
