"""Diffusion et suppression (24 h ou arrêt) des pubs maison."""

from __future__ import annotations

import logging
from datetime import UTC, datetime, timedelta

from sqlalchemy import or_, select

from app.bot import aiogram_bot
from app.config import settings
from app.database import session_scope
from app.models.accounts import Publisher
from app.models.house_ads import HouseAd, HousePost
from app.models.placements import Channel
from app.services import referral_service

logger = logging.getLogger(__name__)
LIFETIME = timedelta(hours=24)
BATCH = 30  # envois par passage, pour respecter les limites Telegram


async def run_house_ads() -> dict:
    now = datetime.now(UTC)
    summary = {"posted": 0, "failed": 0, "deleted": 0}

    # 1. Suppression : posts de plus de 24 h, ou pub arrêtée.
    async with session_scope() as session:
        due = (await session.execute(
            select(HousePost).join(HouseAd, HouseAd.id == HousePost.house_ad_id).where(
                HousePost.deleted.is_(False),
                HousePost.message_id.is_not(None),
                or_(HousePost.posted_at <= now - LIFETIME, HouseAd.status == "stopped"),
            ).limit(200)
        )).scalars().all()
        for post in due:
            ok, error = await aiogram_bot.delete_post(post.chat_id, post.message_id)
            if ok or "not found" in (error or "").lower():
                post.deleted = True
                summary["deleted"] += 1

    # 2. Diffusion des pubs en cours vers les chaînes pas encore servies.
    async with session_scope() as session:
        ads = (await session.execute(select(HouseAd).where(HouseAd.status == "running"))).scalars().all()
        for ad in ads:
            if ad.started_at + LIFETIME <= now:
                ad.status = "finished"
                continue
            served = select(HousePost.channel_id).where(
                HousePost.house_ad_id == ad.id, HousePost.posted_at >= ad.started_at
            )
            channels = (await session.execute(
                select(Channel).where(Channel.id.not_in(served), Channel.telegram_chat_id.is_not(None),
                                      Channel.bot_admin_verified.is_(True))
            )).scalars().all()
            sent = 0
            for channel in channels:
                if sent >= BATCH:
                    break
                if not channel.accepts_delivery():
                    continue
                publisher = await session.get(Publisher, channel.publisher_id)
                if publisher is None or publisher.is_blocked:
                    continue
                code = await referral_service.ensure_referral_code(session, publisher)
                english = not (channel.declared_language or "fr").lower().startswith("fr")
                message_id, error = await aiogram_bot.post_ad(
                    channel.telegram_chat_id,
                    ad.text_en if english else ad.text_fr,
                    "Join AdsKinz" if english else "Rejoindre AdsKinz",
                    f"{settings.TRACKING_BASE_URL.rstrip('/')}/r/{code}",
                    image_url=ad.image_url,
                    language=channel.declared_language,
                )
                session.add(HousePost(house_ad_id=ad.id, channel_id=channel.id,
                                      chat_id=channel.telegram_chat_id,
                                      message_id=message_id, posted_at=datetime.now(UTC)))
                await session.commit()
                sent += 1
                summary["posted" if message_id else "failed"] += 1
                if error:
                    logger.warning("house_ad.post_failed channel=%s error=%s", channel.id, error)
    return summary
