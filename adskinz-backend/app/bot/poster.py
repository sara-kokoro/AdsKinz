"""Native Telegram-channel posting pipeline used by the scheduler job."""

from __future__ import annotations

import logging
from datetime import UTC, datetime, timedelta

from app.bot.aiogram_bot import post_ad
from app.config import settings
from app.bot.rich import FORMATS, post_rich, render
from app.core.ad_links import rewrite_links
from app.core.rich_blocks import BlockError, render_blocks
from app.services.post_alerts import alert_refused_post
from app.core.security import generate_tracking_id
from app.database import session_scope
from app.models.tracking import ScheduledPost, TrackingLink
from app.redis_client import incr_channel_daily_posts
from app.services import ad_selection_service

logger = logging.getLogger(__name__)
_RICH_FOOTER = '<footer><a href="https://adskinz.me/">Sponsorisé via AdsKinz</a></footer>'


async def dispatch_posts(limit: int = 50) -> dict:
    """Select and publish at most ``limit`` channel-native AdsKinz posts."""
    summary = {
        "channels_considered": 0,
        "posts_created": 0,
        "posts_posted": 0,
        "errors": 0,
    }
    if limit <= 0:
        return summary

    async with session_scope() as session:
        channels = await ad_selection_service.eligible_channels(session)
        for channel in channels[:limit]:
            summary["channels_considered"] += 1
            campaign = await ad_selection_service.select_for_channel(session, channel)
            if campaign is None:
                continue

            creative = ad_selection_service.pick_creative(campaign)
            if creative is None:
                continue

            text, button_label, language_served = await ad_selection_service.resolve_creative(
                session, campaign, creative, channel.declared_language
            )
            tracking_id = generate_tracking_id()
            scheduled_post = ScheduledPost(
                campaign_id=campaign.id,
                channel_id=channel.id,
                telegram_chat_id=channel.telegram_chat_id,
                tracking_id=tracking_id,
                language_served=language_served,
            )
            session.add(scheduled_post)
            await session.flush()
            session.add(
                TrackingLink(
                    tracking_id=tracking_id,
                    campaign_id=campaign.id,
                    creative_id=creative.id,
                    scheduled_post_id=scheduled_post.id,
                    placement_type="channel",
                    placement_id=channel.id,
                    destination_url=creative.destination_url,
                )
            )
            # Liens écrits dans le texte : même destination que le bouton = même
            # lien ; sinon un lien de suivi propre à cette publication.
            short_links = {creative.destination_url.rstrip("/"): settings.tracking_link(tracking_id)}

            def shorten(url: str) -> str:
                key = url.rstrip("/")
                if key not in short_links:
                    extra_id = generate_tracking_id()
                    session.add(
                        TrackingLink(
                            tracking_id=extra_id,
                            campaign_id=campaign.id,
                            creative_id=creative.id,
                            scheduled_post_id=scheduled_post.id,
                            placement_type="channel",
                            placement_id=channel.id,
                            destination_url=url,
                        )
                    )
                    short_links[key] = settings.tracking_link(extra_id)
                return short_links[key]

            text = rewrite_links(text, shorten)
            await ad_selection_service.mark_served(session, creative)
            summary["posts_created"] += 1

            message_id, error = None, None
            rich_html = None
            if creative.blocks:
                try:
                    rich_html = render_blocks(creative.blocks, shorten) + _RICH_FOOTER
                except BlockError as exc:
                    error = str(exc)
            elif creative.ad_format in FORMATS[1:]:
                rich_html = render(
                    creative.ad_format, creative.button_color,
                    creative.brand_name or campaign.name, text, creative.image_url,
                    button_label, settings.tracking_link(tracking_id),
                )
            # Jamais de remplacement silencieux : l'annonceur a validé cette mise
            # en page. Refusée, elle n'est pas publiée et l'échec est journalisé.
            wants_rich = bool(creative.blocks) or creative.ad_format in FORMATS[1:]
            if rich_html:
                message_id, error = await post_rich(channel.telegram_chat_id, rich_html)
            if not wants_rich:
                message_id, error = await post_ad(
                    channel.telegram_chat_id,
                    text,
                    button_label,
                    settings.tracking_link(str(tracking_id)),
                    image_url=creative.image_url,
                    language=language_served,
                )
            if error or message_id is None:
                scheduled_post.post_error = error or "Telegram did not return a message id."
                summary["errors"] += 1
                logger.warning(
                    "posting.failed channel=%s campaign=%s error=%s",
                    channel.id,
                    campaign.id,
                    scheduled_post.post_error,
                )
                if wants_rich:
                    await alert_refused_post(session, campaign, creative.id, scheduled_post.post_error)
                continue

            posted_at = datetime.now(UTC)
            scheduled_post.telegram_message_id = message_id
            scheduled_post.posted_at = posted_at
            # Post lifetime is deliberately independent of campaign budget.
            scheduled_post.delete_at = posted_at + timedelta(hours=settings.POST_LIFETIME_HOURS)
            channel.last_ad_posted_at = posted_at
            await incr_channel_daily_posts(channel.id, posted_at.strftime("%Y-%m-%d"))
            summary["posts_posted"] += 1

    return summary
