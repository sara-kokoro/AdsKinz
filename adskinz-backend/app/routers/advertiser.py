"""Advertiser endpoints.

    GET    /advertiser/campaigns
    POST   /advertiser/campaigns
    GET    /advertiser/campaigns/{campaign_id}
    PATCH  /advertiser/campaigns/{campaign_id}
    POST   /advertiser/campaigns/{campaign_id}/creatives
    PATCH  /advertiser/campaigns/{campaign_id}/creatives/{creative_id}
    DELETE /advertiser/campaigns/{campaign_id}/creatives/{creative_id}
    GET    /advertiser/campaigns/{campaign_id}/translations
    GET    /advertiser/campaigns/{campaign_id}/recent-placements
    GET    /advertiser/stats
    POST   /advertiser/creatives/generate
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from fastapi import APIRouter, BackgroundTasks, Depends, Query, status
from sqlalchemy import func, select

from app.config import settings
from app.bot.aiogram_bot import create_invite_link
from app.services import telegram_web
from app.core.deps import RateLimiter
from app.core.deps import (
    ClientIPHashDep,
    CurrentAdvertiserDep,
    SessionDep,
    generate_rate_limit,
)
from app.core.enums import CampaignStatus
from app.core.errors import (
    BusinessRuleError,
    ConflictError,
    NotFoundError,
)
from app.models.accounts import Advertiser
from app.models.campaigns import (
    Campaign,
    CampaignCreative,
    CampaignDailySpend,
    CampaignTranslation,
    campaign_format_from_frontend,
    campaign_format_to_frontend,
    campaign_status_to_frontend,
)
from app.models.placements import Channel
from app.models.tracking import ScheduledPost
from app.schemas.common import ReferralSummaryResponse
from app.schemas.advertiser import (
    AdvertiserStatsResponse,
    CampaignCreateRequest,
    CampaignListResponse,
    CampaignResponse,
    CampaignTranslationsResponse,
    CampaignUpdateRequest,
    CreativeInput,
    CreativeResponse,
    CreativeUpdateRequest,
    EmojifyRequest,
    EmojifyResponse,
    GenerateCopyRequest,
    GenerateCopyResponse,
    ImageUploadRequest,
    RecentPlacementItem,
    RecentPlacementsResponse,
    TranslationItem,
    _clean_category,
    check_cpm_for_format,
)
from app.services.stats_series import build_series
from app.services import (
    billing_service,
    creative_service,
    mixrouter_service,
    openrouter_service,
    upload_service,
)

router = APIRouter(prefix="/advertiser", tags=["advertiser"])


def _creative_to_response(creative: CampaignCreative) -> CreativeResponse:
    return CreativeResponse(
        id=str(creative.id),
        position=creative.position,
        title=creative.title,
        brandName=creative.brand_name,
        copy=creative.ad_text,
        buttonLabel=creative.button_label,
        destinationUrl=creative.destination_url,
        imageUrl=creative.image_url,
        aiGenerated=creative.ai_generated,
        isActive=creative.is_active,
        served=creative.served_count,
        clicks=creative.clicks,
        translationsGenerated=creative.translations_generated,
    )


def _to_response(campaign: Campaign) -> CampaignResponse:
    """Map an ORM campaign onto the exact shape the frontend expects."""
    return CampaignResponse(
        id=str(campaign.id),
        name=campaign.name,
        language=campaign.target_language,
        status=campaign_status_to_frontend(campaign.status),  # type: ignore[arg-type]
        format=campaign_format_to_frontend(campaign.format),  # type: ignore[arg-type]
        category=campaign.category,
        cpm=campaign.cpm_bid,
        cpc=campaign.cpc_bid,
        budget=campaign.total_budget,
        spent=campaign.spent_usd,
        clicks=campaign.clicks,
        impressions=campaign.impressions,
        rejectionReason=campaign.rejection_reason,
        creatives=[_creative_to_response(c) for c in campaign.creatives],
        dailyBudget=campaign.daily_budget,
        destinationUrl=campaign.destination_url,
        buttonLabel=campaign.button_label,
        title=campaign.title,
        brandName=campaign.brand_name,
        copy=campaign.ad_text,
        imageUrl=campaign.image_url,
        createdAt=campaign.created_at,
        updatedAt=campaign.updated_at,
        approvedAt=campaign.approved_at,
        aiGenerated=campaign.ai_generated,
    )


async def _reload(session: SessionDep, campaign: Campaign) -> None:
    """Refresh the campaign and its creatives after a commit."""
    await session.refresh(campaign)
    await session.refresh(campaign, attribute_names=["creatives"])


async def _owned_campaign(
    session: SessionDep, advertiser_id: uuid.UUID, campaign_id: uuid.UUID
) -> Campaign:
    campaign = await session.get(Campaign, campaign_id)
    if campaign is None or campaign.advertiser_id != advertiser_id:
        raise NotFoundError("Campaign not found.")
    return campaign


def _post_link(channel: Channel, telegram_message_id: int | None) -> str | None:
    """Build a clickable Telegram deep link to a specific published post.

    Public channels use the friendly ``t.me/<username>/<id>`` form; a
    channel without a public username (private) still gets a working link
    via the ``t.me/c/<internal_id>/<id>`` form, which resolves for anyone
    who is already a member of that chat.
    """
    if telegram_message_id is None:
        return None
    if channel.telegram_username:
        handle = channel.telegram_username.lstrip("@")
        return f"https://t.me/{handle}/{telegram_message_id}"
    if channel.telegram_chat_id is not None:
        raw = str(channel.telegram_chat_id)
        internal_id = raw[4:] if raw.startswith("-100") else raw.lstrip("-")
        return f"https://t.me/c/{internal_id}/{telegram_message_id}"
    return None


# --------------------------------------------------------------------------- #
# Campaigns
# --------------------------------------------------------------------------- #
@router.get("/campaigns", response_model=CampaignListResponse, summary="List campaigns")
async def list_campaigns(
    advertiser: CurrentAdvertiserDep,
    session: SessionDep,
    status_filter: str | None = None,
) -> CampaignListResponse:
    stmt = (
        select(Campaign)
        .where(Campaign.advertiser_id == advertiser.id)
        .order_by(Campaign.created_at.desc())
    )
    if status_filter and status_filter != "all":
        # Accept the frontend's vocabulary as well as the internal one.
        internal = (
            CampaignStatus.PAUSED_INSUFFICIENT_BALANCE.value
            if status_filter == "paused_balance"
            else status_filter
        )
        stmt = stmt.where(Campaign.status == internal)

    rows = (await session.execute(stmt)).scalars().unique().all()
    return CampaignListResponse(
        items=[_to_response(row) for row in rows], total=len(rows)
    )


def _new_creative(payload: CreativeInput, position: int) -> CampaignCreative:
    return CampaignCreative(
        position=position,
        title=payload.title,
        brand_name=payload.brand_name,
        ad_text=payload.ad_text,
        button_label=payload.button_label,
        destination_url=payload.destination_url,
        image_url=payload.image_url,
        ai_generated=payload.ai_generated,
        is_active=payload.is_active,
    )


@router.post(
    "/campaigns",
    response_model=CampaignResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a campaign (paused until the advertiser starts it)",
)
async def create_campaign(
    payload: CampaignCreateRequest,
    advertiser: CurrentAdvertiserDep,
    session: SessionDep,
    ip_hash: ClientIPHashDep,
    background_tasks: BackgroundTasks,
) -> CampaignResponse:
    """A new campaign is ``active`` at once and starts with $0 budget.

    It only starts serving once funded: the budget is an isolated pot, and no
    money moves at creation. The advertiser funds the campaign afterwards with
    a top-up (``PATCH .../campaigns/{id}`` with ``addBudget``). The campaign
    carries 1 to 6 creatives that rotate evenly; price, budget, language and
    category are shared by all of them.
    """
    if payload.format == "interstitial":
        raise BusinessRuleError("The interstitial format is coming soon. Choose Mixed or Channel.")
    assert payload.cpm_bid is not None  # set by the request validator
    campaign = Campaign(
        advertiser_id=advertiser.id,
        name=payload.name,
        format=campaign_format_from_frontend(payload.format),
        status=CampaignStatus.PAUSED.value,
        target_language=payload.target_language,
        category=payload.category,
        cpm_bid=payload.cpm_bid,
        cpc_bid=payload.cpc_bid,
        total_budget=Decimal("0.00"),
        daily_budget=payload.daily_budget,
        submitted_ip_hash=ip_hash,
        # Legacy columns are mirrored from the first creative just below.
        ad_text=payload.creatives[0].ad_text,
        button_label=payload.creatives[0].button_label,
        destination_url=payload.creatives[0].destination_url,
    )
    campaign.creatives = [_new_creative(c, i) for i, c in enumerate(payload.creatives)]
    creative_service.sync_primary_creative(campaign)
    session.add(campaign)
    await session.commit()
    await _reload(session, campaign)

    for creative in campaign.creatives:
        background_tasks.add_task(creative_service.translate_creative_background, creative.id)
    await creative_service.invalidate_selection_cache()
    return _to_response(campaign)


@router.get(
    "/campaigns/{campaign_id}",
    response_model=CampaignResponse,
    summary="Campaign detail",
)
async def get_campaign(
    campaign_id: uuid.UUID,
    advertiser: CurrentAdvertiserDep,
    session: SessionDep,
) -> CampaignResponse:
    campaign = await _owned_campaign(session, advertiser.id, campaign_id)
    posts_count = (
        await session.execute(
            select(func.count())
            .select_from(ScheduledPost)
            .where(
                ScheduledPost.campaign_id == campaign.id,
                ScheduledPost.posted_at.is_not(None),
            )
        )
    ).scalar_one()
    response = _to_response(campaign)
    response.postsCount = posts_count
    return response


@router.patch(
    "/campaigns/{campaign_id}",
    response_model=CampaignResponse,
    summary="Update a campaign",
)
async def update_campaign(
    campaign_id: uuid.UUID,
    payload: CampaignUpdateRequest,
    advertiser: CurrentAdvertiserDep,
    session: SessionDep,
    background_tasks: BackgroundTasks,
) -> CampaignResponse:
    """Price, budget, targeting and state. Everything applies immediately.

    The ad content lives on the creatives (see the ``/creatives`` endpoints).
    """
    campaign = await _owned_campaign(session, advertiser.id, campaign_id)

    retranslate = False
    if payload.name is not None:
        campaign.name = payload.name
    if payload.target_language is not None and payload.target_language != campaign.target_language:
        campaign.target_language = payload.target_language
        # The source language of every creative changed: redo translations.
        retranslate = True

    # ``category`` is only touched when the key was actually sent; "all" or
    # an empty string clears it (target every category).
    if "category" in payload.model_fields_set:
        try:
            campaign.category = _clean_category(payload.category)
        except ValueError as exc:
            raise BusinessRuleError(str(exc)) from exc

    if payload.cpm_bid is not None:
        try:
            campaign.cpm_bid = check_cpm_for_format(
                campaign_format_to_frontend(campaign.format), payload.cpm_bid
            )
        except ValueError as exc:
            raise BusinessRuleError(str(exc)) from exc
    if payload.cpc_bid is not None:
        campaign.cpc_bid = payload.cpc_bid
    if payload.daily_budget is not None:
        campaign.daily_budget = payload.daily_budget

    if payload.total_budget is not None:
        if payload.total_budget < campaign.spent_usd:
            raise BusinessRuleError(
                "The new total budget is lower than the amount already spent."
            )
        delta = payload.total_budget - Decimal(campaign.total_budget)
        if delta > 0:
            # Growing the budget this way still moves real money out of the
            # wallet, same as a top-up.
            await billing_service.fund_campaign(
                session, advertiser=advertiser, campaign=campaign, amount=delta
            )
        elif delta < 0:
            # Shrinking it returns the difference — it was never spent.
            await billing_service.refund_campaign(
                session, advertiser=advertiser, campaign=campaign, amount=-delta
            )
        if campaign.remaining_budget >= settings.CAMPAIGN_LOW_BALANCE_THRESHOLD:
            campaign.low_balance_alerted_at = None

    if payload.add_budget is not None:
        # The only "recharge" action: moves money out of the wallet into this
        # campaign's isolated budget. Raises InsufficientBalanceError itself
        # if the wallet can't cover it.
        first_funding = campaign.total_budget <= 0
        await billing_service.fund_campaign(
            session, advertiser=advertiser, campaign=campaign, amount=payload.add_budget
        )
        # Première recharge, ou arrêt faute de solde : la campagne démarre seule.
        # Une pause choisie par l'annonceur reste une pause.
        if (first_funding and campaign.status == CampaignStatus.PAUSED.value) or (
            campaign.status == CampaignStatus.PAUSED_INSUFFICIENT_BALANCE.value
        ):
            campaign.status = CampaignStatus.ACTIVE.value
        if campaign.status == CampaignStatus.STOPPED.value:
            campaign.status = CampaignStatus.ACTIVE.value
        if campaign.remaining_budget >= settings.CAMPAIGN_LOW_BALANCE_THRESHOLD:
            campaign.low_balance_alerted_at = None

    if payload.status is not None:
        if payload.status == "paused":
            # Pausing keeps the reserved money in the campaign — it isn't
            # refunded, since the advertiser may resume at any time.
            campaign.status = CampaignStatus.PAUSED.value
        elif payload.status == "stopped":
            # Stopping is final: whatever is left of this campaign's isolated
            # budget goes back to the wallet.
            await billing_service.refund_campaign(
                session,
                advertiser=advertiser,
                campaign=campaign,
                amount=campaign.remaining_budget,
            )
            campaign.status = CampaignStatus.STOPPED.value
        elif payload.status == "active":
            if campaign.status not in (
                CampaignStatus.PAUSED.value,
                CampaignStatus.PAUSED_INSUFFICIENT_BALANCE.value,
            ):
                raise ConflictError("Only a paused campaign can be resumed.")
            if campaign.is_exhausted:
                raise BusinessRuleError(
                    "This campaign has spent its whole budget. Add budget to resume it."
                )
            campaign.status = CampaignStatus.ACTIVE.value

    await session.commit()
    await _reload(session, campaign)
    if retranslate:
        for creative in campaign.creatives:
            background_tasks.add_task(creative_service.translate_creative_background, creative.id)
    await creative_service.invalidate_selection_cache()
    return _to_response(campaign)


# --------------------------------------------------------------------------- #
# Creatives (max 6 per campaign; add / edit / disable / delete)
# --------------------------------------------------------------------------- #
async def _owned_creative(
    campaign: Campaign, creative_id: uuid.UUID
) -> CampaignCreative:
    for creative in campaign.creatives:
        if creative.id == creative_id:
            return creative
    raise NotFoundError("Creative not found.")


@router.post(
    "/campaigns/{campaign_id}/creatives",
    response_model=CampaignResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Add a creative to a campaign",
)
async def add_creative(
    campaign_id: uuid.UUID,
    payload: CreativeInput,
    advertiser: CurrentAdvertiserDep,
    session: SessionDep,
    background_tasks: BackgroundTasks,
) -> CampaignResponse:
    campaign = await _owned_campaign(session, advertiser.id, campaign_id)
    creative_service.ensure_can_add(campaign)
    creative = _new_creative(payload, creative_service.next_position(campaign))
    campaign.creatives.append(creative)
    creative_service.sync_primary_creative(campaign)
    await session.commit()
    await _reload(session, campaign)
    background_tasks.add_task(creative_service.translate_creative_background, creative.id)
    await creative_service.invalidate_selection_cache()
    return _to_response(campaign)


@router.patch(
    "/campaigns/{campaign_id}/creatives/{creative_id}",
    response_model=CampaignResponse,
    summary="Edit, enable or disable a creative",
)
async def update_creative(
    campaign_id: uuid.UUID,
    creative_id: uuid.UUID,
    payload: CreativeUpdateRequest,
    advertiser: CurrentAdvertiserDep,
    session: SessionDep,
    background_tasks: BackgroundTasks,
) -> CampaignResponse:
    campaign = await _owned_campaign(session, advertiser.id, campaign_id)
    creative = await _owned_creative(campaign, creative_id)

    if payload.is_active is False and creative.is_active:
        creative_service.ensure_keeps_one_active(campaign, creative)

    text_changed = False
    for field, attribute in (
        ("title", "title"),
        ("brand_name", "brand_name"),
        ("ad_text", "ad_text"),
        ("button_label", "button_label"),
        ("destination_url", "destination_url"),
        ("image_url", "image_url"),
    ):
        value = getattr(payload, field)
        if value is not None and value != getattr(creative, attribute):
            setattr(creative, attribute, value)
            if field in ("ad_text", "button_label", "brand_name"):
                text_changed = True
    # « imageUrl: null » envoyé explicitement retire l'image.
    if "image_url" in payload.model_fields_set and payload.image_url is None:
        creative.image_url = None
    if payload.is_active is not None:
        creative.is_active = payload.is_active
    if text_changed:
        creative.translations_generated = False

    creative_service.sync_primary_creative(campaign)
    await session.commit()
    await _reload(session, campaign)
    if text_changed:
        background_tasks.add_task(creative_service.translate_creative_background, creative.id)
    await creative_service.invalidate_selection_cache()
    return _to_response(campaign)


@router.delete(
    "/campaigns/{campaign_id}/creatives/{creative_id}",
    response_model=CampaignResponse,
    summary="Delete a creative",
)
async def delete_creative(
    campaign_id: uuid.UUID,
    creative_id: uuid.UUID,
    advertiser: CurrentAdvertiserDep,
    session: SessionDep,
) -> CampaignResponse:
    campaign = await _owned_campaign(session, advertiser.id, campaign_id)
    creative = await _owned_creative(campaign, creative_id)
    if len(campaign.creatives) <= 1:
        raise BusinessRuleError("A campaign needs at least one creative.")
    if creative.is_active:
        creative_service.ensure_keeps_one_active(campaign, creative)
    campaign.creatives.remove(creative)  # delete-orphan removes the row
    creative_service.sync_primary_creative(campaign)
    await session.commit()
    await _reload(session, campaign)
    await creative_service.invalidate_selection_cache()
    return _to_response(campaign)


@router.get(
    "/campaigns/{campaign_id}/translations",
    response_model=CampaignTranslationsResponse,
    summary="Stored translations for a campaign",
)
async def campaign_translations(
    campaign_id: uuid.UUID,
    advertiser: CurrentAdvertiserDep,
    session: SessionDep,
    creative_id: uuid.UUID | None = None,
) -> CampaignTranslationsResponse:
    """Translations are generated when a creative is saved, never at serve time.

    ``creative_id`` picks the creative; the first one is used by default.
    """
    campaign = await _owned_campaign(session, advertiser.id, campaign_id)
    if creative_id is not None:
        creative = await _owned_creative(campaign, creative_id)
    else:
        creative = campaign.creatives[0] if campaign.creatives else None
    rows = []
    if creative is not None:
        rows = (
            (
                await session.execute(
                    select(CampaignTranslation)
                    .where(CampaignTranslation.creative_id == creative.id)
                    .order_by(CampaignTranslation.lang_code)
                )
            )
            .scalars()
            .all()
        )
    return CampaignTranslationsResponse(
        campaign_id=campaign.id,
        source_language=campaign.target_language,
        generated=bool(creative and creative.translations_generated),
        translations=[
            TranslationItem(
                lang_code=row.lang_code,
                translated_text=row.translated_text,
                translated_button_label=row.translated_button_label,
            )
            for row in rows
        ],
    )


@router.get(
    "/campaigns/{campaign_id}/recent-placements",
    response_model=RecentPlacementsResponse,
    summary="Channels this campaign's ad was posted into, 10 per page",
)
async def campaign_recent_placements(
    campaign_id: uuid.UUID,
    advertiser: CurrentAdvertiserDep,
    session: SessionDep,
    page: int = Query(1, ge=1, le=10_000),
) -> RecentPlacementsResponse:
    """Native posts of this campaign, newest first, one row per post, 10 per page.

    Includes posts that have since been auto-deleted (24h lifetime) — the
    advertiser still gets to see where their ad ran, only the live "open
    post" link stops resolving once Telegram has removed the message.
    """
    campaign = await _owned_campaign(session, advertiser.id, campaign_id)

    page_size = 10
    published = (
        ScheduledPost.campaign_id == campaign.id,
        ScheduledPost.posted_at.is_not(None),
    )
    total = (
        await session.execute(select(func.count()).select_from(ScheduledPost).where(*published))
    ).scalar_one()
    rows = (
        await session.execute(
            select(ScheduledPost, Channel)
            .join(Channel, Channel.id == ScheduledPost.channel_id)
            .where(*published)
            .order_by(ScheduledPost.posted_at.desc(), ScheduledPost.id.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    ).unique().all()

    return RecentPlacementsResponse(
        items=[
            RecentPlacementItem(
                channelName=channel.name,
                channelLogo=channel.logo_url or None,
                views=post.last_view_count or 0,
                placementId=str(post.id),
                isPrivate=channel.is_private,
                live=not post.deleted,
                channelLink=None if channel.is_private else channel.public_link,
                postLink=_post_link(channel, post.telegram_message_id),
                postedAt=post.posted_at,
            )
            for post, channel in rows
        ],
        total=total,
        page=page,
        pageSize=page_size,
    )


@router.post(
    "/campaigns/{campaign_id}/placements/{post_id}/invite",
    summary="Single-use invite link to a private channel carrying a live ad",
)
async def placement_invite(
    campaign_id: uuid.UUID,
    post_id: uuid.UUID,
    advertiser: CurrentAdvertiserDep,
    session: SessionDep,
) -> dict:
    campaign = await _owned_campaign(session, advertiser.id, campaign_id)
    post = (
        await session.execute(
            select(ScheduledPost)
            .where(ScheduledPost.id == post_id, ScheduledPost.campaign_id == campaign.id)
            .with_for_update(of=ScheduledPost)
        )
    ).scalars().unique().one_or_none()
    channel = await session.get(Channel, post.channel_id) if post else None
    if (
        post is None or channel is None or not channel.is_private or post.deleted
        or post.telegram_message_id is None or post.delete_at is None
        or post.delete_at <= datetime.now(UTC)
    ):
        raise BusinessRuleError("This ad is no longer live.")
    if post.invite_link is None:
        post.invite_link = await create_invite_link(
            channel.telegram_chat_id, "AdsKinz advertiser", single_use=True, expires_at=post.delete_at
        )
        if post.invite_link is None:
            raise BusinessRuleError("The invite link could not be created. Please try again later.")
        await session.commit()
    return {
        "inviteLink": post.invite_link,
        "postLink": _post_link(channel, post.telegram_message_id),
    }


@router.get("/link-preview", dependencies=[Depends(RateLimiter("link_preview", 30, 60))], summary="Name and logo of a Telegram link")
async def link_preview(link: str, advertiser: CurrentAdvertiserDep) -> dict:
    return await telegram_web.link_preview(link[:200])


# --------------------------------------------------------------------------- #
# Stats
# --------------------------------------------------------------------------- #
@router.get("/campaigns/{campaign_id}/stats", summary="30-day series for one campaign")
async def campaign_stats(
    campaign_id: uuid.UUID,
    advertiser: CurrentAdvertiserDep,
    session: SessionDep,
) -> dict:
    campaign = await session.get(Campaign, campaign_id)
    if campaign is None or campaign.advertiser_id != advertiser.id:
        raise NotFoundError("Campaign not found.")
    since = (datetime.now(UTC) - timedelta(days=29)).date()
    rows = (
        await session.execute(
            select(
                CampaignDailySpend.spend_date,
                CampaignDailySpend.impressions,
                CampaignDailySpend.clicks,
                CampaignDailySpend.amount_usd,
            ).where(
                CampaignDailySpend.campaign_id == campaign.id,
                CampaignDailySpend.spend_date >= since,
            )
        )
    ).all()
    return {"series": build_series(rows)}


@router.get("/stats", response_model=AdvertiserStatsResponse, summary="Dashboard stats")
async def stats(
    advertiser: CurrentAdvertiserDep,
    session: SessionDep,
) -> AdvertiserStatsResponse:
    totals = (
        await session.execute(
            select(
                func.coalesce(func.sum(Campaign.impressions), 0),
                func.coalesce(func.sum(Campaign.clicks), 0),
                func.coalesce(func.sum(Campaign.spent_usd), 0),
                func.count(Campaign.id).filter(
                    Campaign.status == CampaignStatus.ACTIVE.value
                ),
                func.count(Campaign.id).filter(
                    Campaign.status == CampaignStatus.PENDING_REVIEW.value
                ),
            ).where(Campaign.advertiser_id == advertiser.id)
        )
    ).one()
    impressions, clicks, spend, active_count, pending_count = totals

    since = (datetime.now(UTC) - timedelta(days=30)).date()
    daily_rows = (
        await session.execute(
            select(
                CampaignDailySpend.spend_date,
                func.coalesce(func.sum(CampaignDailySpend.impressions), 0),
                func.coalesce(func.sum(CampaignDailySpend.clicks), 0),
                func.coalesce(func.sum(CampaignDailySpend.amount_usd), 0),
            )
            .join(Campaign, Campaign.id == CampaignDailySpend.campaign_id)
            .where(
                Campaign.advertiser_id == advertiser.id,
                CampaignDailySpend.spend_date >= since,
            )
            .group_by(CampaignDailySpend.spend_date)
            .order_by(CampaignDailySpend.spend_date)
        )
    ).all()

    impressions_month = sum(int(row[1]) for row in daily_rows)
    clicks_30 = sum(int(row[2]) for row in daily_rows)
    daily = [float(row[1]) for row in daily_rows]

    active_budget = await billing_service.committed_active_budget(session, advertiser.id)
    total_impressions = int(impressions or 0)
    total_clicks = int(clicks or 0)

    return AdvertiserStatsResponse(
        balance=advertiser.balance_usd,
        activeBudget=active_budget,
        totalImpressions=total_impressions,
        impressionsMonth=impressions_month,
        clicks30=clicks_30,
        ctr=round(total_clicks / total_impressions * 100, 2) if total_impressions else 0.0,
        spend=Decimal(spend or 0),
        activeCampaigns=int(active_count or 0),
        pendingCampaigns=int(pending_count or 0),
        daily=daily,
        series=build_series(daily_rows),
        isPremium=advertiser.is_premium,
        premiumExpiresAt=advertiser.premium_expires_at,
        premiumAutoRenew=advertiser.premium_auto_renew,
        premiumMonthlyPrice=settings.PREMIUM_MONTHLY_PRICE_USD,
    )


@router.get(
    "/referrals",
    response_model=ReferralSummaryResponse,
    summary="My referral code, link, and commissions earned from invited advertisers",
)
async def my_referrals(advertiser: CurrentAdvertiserDep, session: SessionDep) -> ReferralSummaryResponse:
    from app.services import referral_service

    summary = await referral_service.referral_summary(session, model=Advertiser, account=advertiser)
    await session.commit()
    return ReferralSummaryResponse(
        code=summary["code"],
        link=f"{settings.PUBLIC_BASE_URL}/login?role=advertiser&ref={summary['code']}",
        referredCount=summary["referredCount"],
        totalEarned=summary["totalEarned"],
        commissionRate=settings.REFERRAL_ADVERTISER_RATE,
    )


@router.post(
    "/premium/subscribe",
    response_model=AdvertiserStatsResponse,
    summary="Activate or renew premium (charged from balance) — unlocks AI poster generation",
)
async def subscribe_premium(
    advertiser: CurrentAdvertiserDep, session: SessionDep
) -> AdvertiserStatsResponse:
    locked = await session.get(Advertiser, advertiser.id, with_for_update=True)
    if locked is None:
        raise BusinessRuleError("Advertiser not found.")
    await billing_service.charge_premium(session, advertiser=locked)
    await session.commit()
    return await stats(advertiser=locked, session=session)


@router.post(
    "/premium/auto-renew",
    response_model=AdvertiserStatsResponse,
    summary="Toggle premium auto-renew",
)
async def toggle_premium_auto_renew(
    payload: dict, advertiser: CurrentAdvertiserDep, session: SessionDep
) -> AdvertiserStatsResponse:
    locked = await session.get(Advertiser, advertiser.id, with_for_update=True)
    if locked is None:
        raise BusinessRuleError("Advertiser not found.")
    locked.premium_auto_renew = bool(payload.get("autoRenew", True))
    await session.commit()
    return await stats(advertiser=locked, session=session)


# --------------------------------------------------------------------------- #
# AI creative generation
# --------------------------------------------------------------------------- #
@router.post(
    "/creatives/generate",
    response_model=GenerateCopyResponse,
    dependencies=[Depends(generate_rate_limit)],
    summary="Draft ad copy with AI",
)
async def generate_creative(
    payload: GenerateCopyRequest,
    advertiser: CurrentAdvertiserDep,
) -> GenerateCopyResponse:
    provider = payload.provider
    if provider == "mixrouter" and not mixrouter_service.is_configured():
        # MixRouter key missing on this instance — fall back to OpenRouter
        # rather than failing the advertiser's request outright.
        provider = "openrouter"

    service = mixrouter_service if provider == "mixrouter" else openrouter_service
    try:
        text, model, tokens = await service.generate_ad_copy(
            payload.brief, language=payload.language, tone=payload.tone
        )
    except Exception:
        if provider != "openrouter":
            text, model, tokens = await openrouter_service.generate_ad_copy(
                payload.brief, language=payload.language, tone=payload.tone
            )
            provider = "openrouter"
        else:
            raise
    return GenerateCopyResponse(copy=text, model=model, tokens_used=tokens, provider=provider)


@router.post(
    "/creatives/emojify",
    response_model=EmojifyResponse,
    dependencies=[Depends(generate_rate_limit)],
    summary="Add emojis to already-written ad copy",
)
async def emojify_creative(
    payload: EmojifyRequest,
    advertiser: CurrentAdvertiserDep,
) -> EmojifyResponse:
    provider = payload.provider
    if provider == "mixrouter" and not mixrouter_service.is_configured():
        provider = "openrouter"

    service = mixrouter_service if provider == "mixrouter" else openrouter_service
    try:
        text = await service.emojify_text(payload.text)
    except Exception:
        if provider != "openrouter":
            text = await openrouter_service.emojify_text(payload.text)
            provider = "openrouter"
        else:
            raise
    return EmojifyResponse(copy=text, provider=provider)


@router.post(
    "/creatives/upload-url",
    summary="Get a presigned URL to upload a creative image",
)
async def creative_upload_url(
    payload: ImageUploadRequest,
    advertiser: CurrentAdvertiserDep,
) -> dict[str, str]:
    """Return a short-lived signed URL. The browser uploads the file
    directly to R2 with a PUT request — the bytes never pass through
    this API."""
    return upload_service.create_upload_url(
        content_type=payload.content_type, advertiser_id=advertiser.id
    )


@router.get(
    "/languages",
    summary="Supported targeting languages",
)
async def supported_languages() -> dict[str, list[str]]:
    from app.core.enums import AD_LANGUAGES, BUTTON_LABELS

    return {
        "languages": list(AD_LANGUAGES),
        "translated": settings.translation_langs,
        "buttonLabels": list(BUTTON_LABELS),
    }
