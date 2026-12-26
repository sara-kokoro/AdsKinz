"""Creative management for multi-creative campaigns.

A campaign carries 1..settings.MAX_CREATIVES_PER_CAMPAIGN creatives. There is
no moderation step: creatives are live as soon as they are saved, and their
translations are generated right after in a background task (serving never
waits on, or calls, a translator).
"""

from __future__ import annotations

import asyncio
import logging
import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.core.errors import BusinessRuleError
from app.database import session_scope
from app.models.campaigns import Campaign, CampaignCreative, CampaignTranslation
from app.redis_client import cache_delete_pattern
from app.services import translation_service

logger = logging.getLogger(__name__)


# --------------------------------------------------------------------------- #
# Rules
# --------------------------------------------------------------------------- #
def ensure_can_add(campaign: Campaign) -> None:
    if len(campaign.creatives) >= settings.MAX_CREATIVES_PER_CAMPAIGN:
        raise BusinessRuleError(
            f"A campaign can have at most {settings.MAX_CREATIVES_PER_CAMPAIGN} creatives."
        )


def ensure_keeps_one_active(campaign: Campaign, creative: CampaignCreative) -> None:
    """Deleting or deactivating ``creative`` must leave at least one active one."""
    others_active = [c for c in campaign.creatives if c.id != creative.id and c.is_active]
    if not others_active:
        raise BusinessRuleError(
            "A campaign needs at least one active creative. "
            "Add another one first, or pause the campaign."
        )


def next_position(campaign: Campaign) -> int:
    return (max((c.position for c in campaign.creatives), default=-1)) + 1


# --------------------------------------------------------------------------- #
# Legacy mirror
# --------------------------------------------------------------------------- #
def sync_primary_creative(campaign: Campaign) -> None:
    """Mirror the first active creative onto the campaign's legacy columns.

    The admin console and older code still read ``campaign.ad_text`` & co.
    """
    pool = [c for c in campaign.creatives if c.is_active] or list(campaign.creatives)
    if not pool:
        return
    primary = min(pool, key=lambda c: c.position)
    campaign.title = primary.title
    campaign.brand_name = primary.brand_name
    campaign.ad_text = primary.ad_text
    campaign.button_label = primary.button_label
    campaign.destination_url = primary.destination_url
    campaign.image_url = primary.image_url
    campaign.ai_generated = primary.ai_generated
    campaign.translations_generated = any(c.translations_generated for c in campaign.creatives)


async def invalidate_selection_cache() -> None:
    """The eligible set changed: drop the short-lived Mini App winner cache."""
    await cache_delete_pattern(settings.ns("adsel", "*"))


# --------------------------------------------------------------------------- #
# Translations
# --------------------------------------------------------------------------- #
async def generate_creative_translations(
    session: AsyncSession, campaign: Campaign, creative: CampaignCreative
) -> int:
    """Translate one creative into every other supported language.

    Existing translations of this creative are replaced. A failure on one
    language does not abort the others — the ad falls back to its original
    copy for that language.
    """
    source_lang = translation_service.resolve_source_lang(
        campaign.target_language, creative.ad_text
    )
    targets = translation_service.target_languages(source_lang)
    if not targets:
        return 0

    google_source = "auto" if campaign.target_language == "all" else source_lang
    sem = asyncio.Semaphore(settings.TRANSLATION_CONCURRENCY)

    async def _one(lang: str):
        try:
            translated = await translation_service.translate_ad(
                text=creative.ad_text,
                button_label=creative.button_label,
                source_lang=source_lang,
                google_source=google_source,
                target_lang=lang,
                brand_name=creative.brand_name,
                sem=sem,
            )
            return lang, translated
        except Exception as exc:  # noqa: BLE001 - one language must not break the rest
            logger.warning(
                "translation.failed creative=%s lang=%s error=%s", creative.id, lang, exc
            )
            return None

    results = await asyncio.gather(*(_one(lang) for lang in targets))

    existing = (
        (
            await session.execute(
                select(CampaignTranslation).where(CampaignTranslation.creative_id == creative.id)
            )
        )
        .scalars()
        .all()
    )
    for row in existing:
        await session.delete(row)
    # DELETEs must hit the database before the INSERTs below (unit-of-work
    # order would otherwise collide on the (creative_id, lang_code) unique).
    await session.flush()

    created = 0
    for result in results:
        if result is None:
            continue
        lang, translated = result
        session.add(
            CampaignTranslation(
                campaign_id=campaign.id,
                creative_id=creative.id,
                lang_code=lang,
                translated_text=translated.text,
                translated_button_label=translated.button_label,
                source=translated.source,
            )
        )
        created += 1

    session.add(
        CampaignTranslation(
            campaign_id=campaign.id,
            creative_id=creative.id,
            lang_code=source_lang,
            translated_text=creative.ad_text,
            translated_button_label=creative.button_label,
            source="original",
        )
    )
    creative.translations_generated = created > 0
    campaign.translations_generated = any(c.translations_generated for c in campaign.creatives)
    logger.info(
        "translations.generated creative=%s source=%s count=%s", creative.id, source_lang, created
    )
    return created


async def translate_creative_background(creative_id: uuid.UUID) -> None:
    """Background entry point: own session, never raises into the request."""
    try:
        async with session_scope() as session:
            creative = await session.get(CampaignCreative, creative_id)
            if creative is None:
                return
            campaign = await session.get(Campaign, creative.campaign_id)
            if campaign is None:
                return
            await generate_creative_translations(session, campaign, creative)
    except Exception:  # noqa: BLE001
        logger.exception("translations.background_failed creative=%s", creative_id)
