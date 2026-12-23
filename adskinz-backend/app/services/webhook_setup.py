"""Register payment webhooks at startup, then report them (logs + Saved Messages)."""

from __future__ import annotations

import asyncio
import logging

from app.config import settings
from app.services import paymento_service, toncenter_service

logger = logging.getLogger("adskinz.webhooks")


async def setup_webhooks() -> None:
    await asyncio.sleep(10)  # let the HTTP server start answering
    lines = ["AdsKinz - webhooks"]

    try:
        sub_id = await toncenter_service.register_webhook()
        state = f"actif (id {sub_id})" if sub_id else "non configure (TONCENTER_API_KEY)"
        lines.append(f"TON Center : {state} - {toncenter_service.webhook_url()}")
    except Exception as exc:  # noqa: BLE001 - never stop the API for this
        lines.append(f"TON Center : ECHEC {exc}")

    try:
        ok = await paymento_service.register_ipn()
        state = "actif" if ok else "non configure (PAYMENTO_API_KEY / PAYMENTO_SECRET_KEY)"
        lines.append(f"Paymento : {state} - {paymento_service.ipn_url()}")
    except Exception as exc:  # noqa: BLE001
        lines.append(f"Paymento : ECHEC {exc}")

    try:
        from app.services.wallet_service import _derive_bnb

        lines.append(f"BEP20 : adresse index 0 = {_derive_bnb(0)}")
        if settings.ENABLE_BEP20_SWEEP:
            from app.services import bep20_sweep_service

            bep20_sweep_service._assert_configured()
            lines.append("BEP20 sweep : xpub et xprv correspondent")
    except Exception as exc:  # noqa: BLE001
        lines.append(f"BEP20 : ERREUR {exc}")

    for line in lines:
        logger.info(line)

    if settings.ENABLE_MTPROTO:
        try:
            from app.mtproto.client import client_when_ready

            client = await client_when_ready()
            if client:
                await client.send_message("me", "\n".join(lines))
        except Exception:  # noqa: BLE001
            logger.exception("webhooks.saved_message_failed")
