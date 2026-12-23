"""Register payment webhooks at startup, then report them (logs + Saved Messages)."""

from __future__ import annotations

import asyncio
import logging

from app.config import settings
from app.services import paymento_service, ton_center

logger = logging.getLogger("adskinz.webhooks")


async def setup_webhooks() -> None:
    await asyncio.sleep(5)  # let the HTTP server start answering
    lines = ["AdsKinz - webhooks"]
    try:
        sub_id = await ton_center.register_webhook()
        lines.append(f"TON Center: {'actif' if sub_id else 'non configuré'} - {ton_center.webhook_url()}"
                     + (f" (id {sub_id})" if sub_id else ""))
    except Exception as exc:  # noqa: BLE001
        lines.append(f"TON Center: ECHEC {exc}")
    try:
        ok = await paymento_service.register_ipn()
        lines.append(f"Paymento: {'actif' if ok else 'non configuré'} - {paymento_service.ipn_url()}")
    except Exception as exc:  # noqa: BLE001
        lines.append(f"Paymento: ECHEC {exc}")
    if settings.ENABLE_BEP20_SWEEP:
        try:
            from app.services import bep20_sweep_service

            bep20_sweep_service._assert_configured()
            lines.append("BEP20: xpub et xprv correspondent")
        except Exception as exc:  # noqa: BLE001
            lines.append(f"BEP20: ERREUR {exc}")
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
