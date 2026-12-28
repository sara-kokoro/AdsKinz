"""Prévient l'annonceur quand Telegram refuse le contenu de sa publication."""

from __future__ import annotations

from app.bot.rich import send_text
from app.models.accounts import Advertiser, UserAccount
from app.redis_client import claim_once

# Ces refus viennent des réglages du canal, pas de la pub.
_CHANNEL_ERRORS = ("rights", "chat not found", "kicked", "blocked", "not a member",
                   "too many requests", "chat_write_forbidden", "admin")


async def alert_refused_post(session, campaign, creative_id, error: str) -> None:
    low = error.lower()
    content = low.startswith("bad request") or "bloc" in low
    if not content or any(word in low for word in _CHANNEL_ERRORS):
        return
    if not await claim_once(f"postfail:{creative_id}", ttl=86400):
        return  # un seul avis par créatif et par jour
    advertiser = await session.get(Advertiser, campaign.advertiser_id)
    account = await session.get(UserAccount, advertiser.account_id) if advertiser else None
    if account and account.telegram_id:
        await send_text(
            account.telegram_id,
            f"AdsKinz : la publication de ta campagne « {campaign.name} » a été refusée par "
            f"Telegram et n'a pas été diffusée.\nMotif : {error}\nOuvre la campagne et modifie la pub.",
        )
