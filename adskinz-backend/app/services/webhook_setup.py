"""Register payment webhooks at startup, then report them (logs + Saved Messages)."""

from __future__ import annotations

import asyncio
import logging

from app.config import settings
from app.services import toncenter_service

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

    from app.services import wallet_service

    # Says why a network is missing from the top-up page.
    for network in wallet_service.SUPPORTED_NETWORKS:
        try:
            lines.append(f"{network} : actif, index 0 = {wallet_service.derive_address(network, 0)}")
        except Exception as exc:  # noqa: BLE001
            lines.append(f"{network} : INACTIF - {exc}")

    from app.services import bep20_sweep_service, btc_sweep_service, eth_sweep_service

    for name, enabled, check in (
        ("BEP20", settings.ENABLE_BEP20_SWEEP, bep20_sweep_service._assert_configured),
        ("ETH", settings.ENABLE_ETH_SWEEP, eth_sweep_service.assert_configured),
        ("BTC", settings.ENABLE_BTC_SWEEP, btc_sweep_service.assert_configured),
    ):
        if not enabled:
            lines.append(f"Sweep {name} : desactive")
            continue
        try:
            check()
            lines.append(f"Sweep {name} : pret")
        except Exception as exc:  # noqa: BLE001
            lines.append(f"Sweep {name} : ERREUR {exc}")

    for line in lines:
        logger.info(line)

    if settings.ENABLE_MTPROTO:
        try:
            from app.mtproto.client import client_when_ready

            client = await client_when_ready()
            if client:
                await client.send_message(settings.WEBHOOK_REPORT_CHAT, "\n".join(lines))
        except Exception:  # noqa: BLE001
            logger.exception("webhooks.saved_message_failed")
