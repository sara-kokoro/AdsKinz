"""Publisher endpoints.

    GET/POST /publisher/channels
    GET      /publisher/channels/bot-status
    POST     /publisher/channels/{channel_id}/start
    POST     /publisher/channels/{channel_id}/verify-bot
    POST     /publisher/channels/{channel_id}/suspend
    POST     /publisher/channels/{channel_id}/resume
    POST     /publisher/channels/{channel_id}/archive
    GET      /publisher/channels/{channel_id}/stats
    POST     /publisher/channels/logo-upload-url
    GET/POST /publisher/mini-apps
    GET      /publisher/mini-apps/{mini_app_id}/key
    POST     /publisher/mini-apps/{mini_app_id}/suspend
    POST     /publisher/mini-apps/{mini_app_id}/resume
    POST     /publisher/mini-apps/{mini_app_id}/archive
    GET/POST /publisher/withdrawals
    GET      /publisher/stats
"""

from __future__ import annotations

import base64
import uuid
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from fastapi import APIRouter, Query, status
from sqlalchemy import func, or_, select

from app.config import settings
from app.core.payouts import FCFA_COUNTRIES, OPERATORS
from app.core.deps import ClientIPHashDep, CurrentPublisherDep, SessionDep
from app.core.enums import ChannelStatus, MiniAppStatus, WithdrawalStatus
from app.core.errors import (
    BusinessRuleError,
    ConflictError,
    InsufficientBalanceError,
    NotFoundError,
    WithdrawalCooldownError,
)
from app.core.security import generate_kinz_key
from app.models.accounts import Publisher
from app.models.finance import Withdrawal
from app.models.placements import Channel, MiniApp, PlacementDailyStat
from app.models.tracking import Click, ScheduledPost
from app.schemas.common import ReferralSummaryResponse
from app.services.stats_series import build_series
from app.schemas.publisher import (
    BotStatusItem,
    BotStatusResponse,
    ChannelCreateRequest,
    ChannelListResponse,
    ChannelResponse,
    ChannelStatsResponse,
    LogoUploadRequest,
    MiniAppCreateRequest,
    MiniAppKeyResponse,
    MiniAppListResponse,
    MiniAppResponse,
    PublisherStatsResponse,
    WithdrawalCreateRequest,
    WithdrawalListResponse,
    WithdrawalResponse,
    WITHDRAWAL_METHOD_LABEL,
    validate_preferred_slots,
)
from app.services import (
    channel_admin_service,
    ad_selection_service,
    billing_service,
    channel_category_service,
    moderation_service,
    upload_service,
)

router = APIRouter(prefix="/publisher", tags=["publisher"])


# --------------------------------------------------------------------------- #
# Mapping helpers
# --------------------------------------------------------------------------- #
async def _channel_response(session: SessionDep, channel: Channel) -> ChannelResponse:
    now = datetime.now(UTC)
    ads_today = await ad_selection_service.ads_posted_today(session, channel.id)
    return ChannelResponse(
        id=str(channel.id),
        name=channel.name,
        language=channel.declared_language,
        subscribers=channel.subscriber_count,
        subscribersUpdatedAt=channel.subscriber_count_updated_at,
        status=channel.status_for_frontend(now),  # type: ignore[arg-type]
        publicLink=channel.public_link,
        privateLink=channel.private_invite_link or None,
        adminUsername=channel.admin_username or None,
        logoUrl=channel.logo_url or None,
        category=channel.category,
        categorySource=channel.category_source,
        maxAdsPerDay=channel.max_ads_per_day,
        effectiveMaxAdsPerDay=channel.effective_max_ads_per_day(now),
        preferredSlots=channel.preferred_slots,
        rejectionReason=channel.rejection_reason,
        botAdminVerified=channel.bot_admin_verified,
        trustHoursLeft=channel.trust_hours_left(now),
        trustEndsAt=channel.trust_window_ends_at(),
        impressions=channel.lifetime_impressions,
        earnings=channel.lifetime_earnings_usd,
        adsToday=ads_today,
        createdAt=channel.created_at,
        approvedAt=channel.approved_at,
        startedAt=channel.started_at,
        telegramChatId=channel.telegram_chat_id,
        telegramUsername=channel.telegram_username,
        description=channel.description,
        botAdminCheckedAt=channel.bot_admin_last_checked_at,
        suspendedAt=channel.suspended_at,
        archivedAt=channel.archived_at,
        lastAdPostedAt=channel.last_ad_posted_at,
    )


# The "pop" format is retired: a legacy ``popInterstitial`` entry is shown as
# plain ``interstitial``.
_FORMAT_TO_UI = {"interstitial": "interstitial", "popInterstitial": "interstitial"}


def _mini_app_response(mini_app: MiniApp, *, reveal_key: bool = True) -> MiniAppResponse:
    return MiniAppResponse(
        id=str(mini_app.id),
        name=mini_app.name,
        url=mini_app.url,
        originalUrl=mini_app.original_url,
        botId=mini_app.bot_id,
        botUsername=mini_app.bot_username,
        botVerificationEnabled=bool(mini_app.bot_token),
        status=mini_app.status,  # type: ignore[arg-type]
        formats=sorted({_FORMAT_TO_UI.get(f, f) for f in (mini_app.formats_enabled or [])}),
        kinzKey=mini_app.kinz_key if reveal_key else None,
        rejectionReason=mini_app.rejection_reason,
        integrationDetected=mini_app.integration_detected,
        impressions=mini_app.lifetime_impressions,
        earnings=mini_app.lifetime_earnings_usd,
        createdAt=mini_app.created_at,
        archivedAt=mini_app.archived_at,
    )


def _withdrawal_response(row: Withdrawal) -> WithdrawalResponse:
    return WithdrawalResponse(
        id=str(row.id),
        amount=row.amount_usd,
        network=row.network,
        address=row.destination_address,
        memo=row.memo_comment,
        method=row.method_label,
        status=row.status,  # type: ignore[arg-type]
        rejectionReason=row.rejection_reason,
        txHash=row.tx_hash,
        requestedAt=row.requested_at,
        paidAt=row.paid_at,
    )


# --------------------------------------------------------------------------- #
# Channels
# --------------------------------------------------------------------------- #
@router.get("/channels", response_model=ChannelListResponse, summary="List channels")
async def list_channels(
    publisher: CurrentPublisherDep,
    session: SessionDep,
) -> ChannelListResponse:
    rows = (
        (
            await session.execute(
                select(Channel)
                .where(Channel.publisher_id == publisher.id)
                .order_by(Channel.created_at.desc())
            )
        )
        .scalars()
        .unique()
        .all()
    )
    items = [await _channel_response(session, row) for row in rows]
    return ChannelListResponse(items=items, total=len(items))


@router.get("/channels/lookup", summary="Preview a Telegram channel before submitting it")
async def lookup_channel(
    publisher: CurrentPublisherDep,
    session: SessionDep,
    link: str = Query(..., max_length=300),
) -> dict:
    """Lit sur Telegram le nom, la photo et le nombre d'abonnés d'un canal, et
    dit s'il est déjà inscrit sur AdsKinz (même lien OU même identifiant
    Telegram), pour que l'éditeur n'ait rien à saisir à la main."""
    from app.bot.aiogram_bot import fetch_chat_photo_bytes, resolve_chat_details, verify_bot_is_admin
    from app.schemas.publisher import TG_LINK_RE

    link = link.strip()
    if not TG_LINK_RE.match(link):
        raise BusinessRuleError("Link must be a valid https://t.me/... Telegram URL.")

    details = await resolve_chat_details(link)
    chat_id = details.get("chat_id")
    if chat_id is None:
        return {"found": False, "reason": details.get("error") or "not_found"}

    existing = (
        await session.execute(
            select(Channel).where(
                or_(Channel.telegram_chat_id == chat_id, func.lower(Channel.public_link) == link.lower()),
                Channel.status != ChannelStatus.ARCHIVED.value,
            )
        )
    ).scalars().first()

    is_admin = can_post = can_delete = False
    try:
        is_admin, can_post, can_delete, _ = await verify_bot_is_admin(chat_id)
    except Exception:  # noqa: BLE001
        pass

    photo: str | None = None
    try:
        raw = await fetch_chat_photo_bytes(chat_id)
        if raw and len(raw) <= 300_000:
            photo = "data:image/jpeg;base64," + base64.b64encode(raw).decode()
    except Exception:  # noqa: BLE001
        pass

    members = int(details.get("members") or 0)
    return {
        "found": True,
        "title": details.get("title"),
        "username": details.get("username"),
        "type": details.get("type"),
        "subscribers": members,
        "minSubscribers": settings.MIN_CHANNEL_SUBSCRIBERS,
        "meetsMinimum": members >= settings.MIN_CHANNEL_SUBSCRIBERS,
        "photo": photo,
        "alreadyAdded": existing is not None,
        "addedByYou": bool(existing is not None and existing.publisher_id == publisher.id),
        "botIsAdmin": bool(is_admin),
        "botCanPost": bool(can_post),
        "botCanDelete": bool(can_delete),
        "suggestedCategory": await channel_category_service.suggest_from_posts(
            chat_id, details.get("title") or "", details.get("username")
        ) if existing is None else None,
        "suggestedLanguage": await channel_category_service.suggest_language(chat_id, details.get("username"))
        if existing is None else None,
    }


@router.post(
    "/channels",
    response_model=ChannelResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Submit a channel for moderation",
)
async def create_channel(
    payload: ChannelCreateRequest,
    publisher: CurrentPublisherDep,
    session: SessionDep,
    ip_hash: ClientIPHashDep,
) -> ChannelResponse:
    """Register a channel. It starts in ``pending_moderation``.

    The subscriber count is read live from Telegram — publishers never
    self-declare it. Whether @AdsKinzBot is already an admin of the channel
    is checked and stored, but a missing admin right never blocks
    submission: the publisher can add the bot at any time afterwards and
    re-check from the channel's settings.
    """
    duplicate = (
        await session.execute(
            select(Channel.id).where(
                func.lower(Channel.public_link) == payload.public_link.lower(),
                Channel.status != ChannelStatus.ARCHIVED.value,
            )
        )
    ).scalars().first()
    if duplicate is not None:
        raise ConflictError("This channel has already been submitted.")

    from app.bot.aiogram_bot import fetch_chat_photo_bytes, resolve_chat_details, verify_bot_is_admin

    if "/+" in payload.public_link or "/joinchat/" in payload.public_link or "/c/" in payload.public_link:
        raise BusinessRuleError("This is a private channel: add it with the private channel flow.")

    try:
        details = await resolve_chat_details(payload.public_link)
    except Exception:  # noqa: BLE001
        details = {}
    telegram_chat_id = details.get("chat_id")
    members = details.get("members")
    # Jamais d'enregistrement sans abonnés vérifiés sur Telegram.
    if telegram_chat_id is None or members is None:
        raise BusinessRuleError("We could not verify this channel on Telegram. Check the link and try again.")
    same_chat = (
        await session.execute(
            select(Channel.id).where(
                Channel.telegram_chat_id == telegram_chat_id,
                Channel.status != ChannelStatus.ARCHIVED.value,
            )
        )
    ).scalars().first()
    if same_chat is not None:
        raise ConflictError("This channel has already been submitted.")
    if members < settings.MIN_CHANNEL_SUBSCRIBERS:
        raise BusinessRuleError(
            f"This channel has {members} subscribers on Telegram — "
            f"AdsKinz requires at least {settings.MIN_CHANNEL_SUBSCRIBERS}."
        )
    subscriber_count = members
    telegram_username = details.get("username")
    telegram_title = details.get("title")
    is_admin, can_post, can_delete, _ = await verify_bot_is_admin(telegram_chat_id)
    bot_admin_verified = bool(is_admin and can_post and can_delete)
    bot_checked_at = datetime.now(UTC)

    logo_url = payload.logo_url
    if not logo_url:
        try:
            photo_bytes = await fetch_chat_photo_bytes(telegram_chat_id)
            if photo_bytes:
                logo_url = upload_service.upload_channel_logo_bytes(publisher_id=publisher.id, data=photo_bytes)
        except Exception:  # noqa: BLE001
            pass

    name = (payload.name or telegram_title or "").strip()
    if len(name) < settings.MIN_CHANNEL_NAME_LENGTH:
        raise BusinessRuleError(
            f"The channel name must have at least {settings.MIN_CHANNEL_NAME_LENGTH} characters."
        )

    category = payload.category
    category_source = "manual" if category else None
    if category is None:
        detected, source = await channel_category_service.detect_category(
            name, payload.description
        )
        category, category_source = detected, (source if detected else None)

    channel = Channel(
        publisher_id=publisher.id,
        name=name,
        public_link=payload.public_link,
        private_invite_link=payload.private_invite_link,
        admin_username=payload.admin_username,
        logo_url=logo_url,
        description=payload.description,
        declared_language=payload.declared_language,
        subscriber_count=subscriber_count,
        max_ads_per_day=payload.max_ads_per_day,
        preferred_slots=payload.preferred_slots,
        submitted_ip_hash=ip_hash,
        telegram_chat_id=telegram_chat_id,
        telegram_username=telegram_username,
        bot_admin_verified=bot_admin_verified,
        bot_admin_last_checked_at=bot_checked_at,
        category=category,
        category_source=category_source,
    )

    session.add(channel)
    await session.commit()
    await session.refresh(channel)
    return await _channel_response(session, channel)


@router.get(
    "/channels/bot-status",
    response_model=BotStatusResponse,
    summary="Check @AdsKinzBot admin rights on every channel",
)
async def bot_status(
    publisher: CurrentPublisherDep,
    session: SessionDep,
) -> BotStatusResponse:
    rows = (
        (
            await session.execute(
                select(Channel).where(Channel.publisher_id == publisher.id)
            )
        )
        .scalars()
        .unique()
        .all()
    )

    items: list[BotStatusItem] = []
    all_ok = True
    for channel in rows:
        is_admin = can_post = can_delete = False
        error: str | None = None
        try:
            from app.bot.aiogram_bot import verify_bot_is_admin

            target = channel.telegram_chat_id or channel.public_link
            is_admin, can_post, can_delete, error = await verify_bot_is_admin(target)
        except Exception as exc:  # noqa: BLE001
            error = str(exc)

        channel.bot_admin_verified = bool(is_admin and can_post and can_delete)
        channel.bot_admin_last_checked_at = datetime.now(UTC)
        all_ok = all_ok and channel.bot_admin_verified

        items.append(
            BotStatusItem(
                channelId=str(channel.id),
                name=channel.name,
                isAdmin=is_admin,
                canPost=can_post,
                canDelete=can_delete,
                checkedAt=channel.bot_admin_last_checked_at,
                error=error,
            )
        )

    await session.commit()
    return BotStatusResponse(
        botUsername=settings.BOT_USERNAME, items=items, allVerified=all_ok and bool(items)
    )


@router.post(
    "/channels/{channel_id}/verify-bot",
    response_model=ChannelResponse,
    summary="Re-check @AdsKinzBot admin rights on one channel",
)
async def verify_channel_bot(
    channel_id: uuid.UUID,
    publisher: CurrentPublisherDep,
    session: SessionDep,
) -> ChannelResponse:
    """Manual re-check triggered from the channel's settings ('Verify now').

    A negative result never changes the channel's moderation/delivery
    status — it only refreshes the badge so the publisher knows whether
    @AdsKinzBot still needs to be (re-)added as admin.
    """
    channel = await session.get(Channel, channel_id)
    if channel is None or channel.publisher_id != publisher.id:
        raise NotFoundError("Channel not found.")

    from app.bot.aiogram_bot import fetch_chat_photo_bytes, get_member_count, verify_bot_is_admin

    target = channel.telegram_chat_id or channel.public_link
    try:
        is_admin, can_post, can_delete, _ = await verify_bot_is_admin(target)
    except Exception:  # noqa: BLE001 - Telegram being unreachable must not break the check
        is_admin = can_post = can_delete = False

    channel.bot_admin_verified = bool(is_admin and can_post and can_delete)
    channel.bot_admin_last_checked_at = datetime.now(UTC)

    # A manual re-check ("Verify now" / opening the channel's stats) is also
    # the moment to pull a fully fresh subscriber count and logo, instead of
    # waiting up to a minute for the background job.
    if channel.telegram_chat_id is not None:
        count, _ = await get_member_count(channel.telegram_chat_id)
        if count is not None:
            channel.subscriber_count = count
            channel.subscriber_count_updated_at = datetime.now(UTC)

        try:
            photo_bytes = await fetch_chat_photo_bytes(channel.telegram_chat_id)
            if photo_bytes:
                channel.logo_url = upload_service.upload_channel_logo_bytes(
                    publisher_id=publisher.id, data=photo_bytes
                )
        except Exception:  # noqa: BLE001 - a logo refresh failure must not break the bot check
            pass

    # Le bot est admin : on vérifie aussi le compte déclaré par l'éditeur (suspension + motif sinon).
    suspended_reason = None
    if channel.bot_admin_verified:
        suspended_reason = await channel_admin_service.enforce(channel)

    await session.commit()
    await session.refresh(channel)
    if suspended_reason:
        from app.services import email_service

        await email_service.send_channel_suspended(
            publisher.email, channel_name=channel.name, reason=suspended_reason
        )
    return await _channel_response(session, channel)


@router.post(
    "/channels/{channel_id}/suspend",
    response_model=ChannelResponse,
    summary="Pause delivery on a channel without deleting it",
)
async def suspend_channel(
    channel_id: uuid.UUID,
    publisher: CurrentPublisherDep,
    session: SessionDep,
) -> ChannelResponse:
    """Stops new ads from being placed. Already-live posts keep running
    their normal 24h lifetime — this only stops new ones going up."""
    channel = await session.get(Channel, channel_id)
    if channel is None or channel.publisher_id != publisher.id:
        raise NotFoundError("Channel not found.")
    if channel.status == ChannelStatus.ARCHIVED.value:
        raise BusinessRuleError("Un-archive this channel before suspending it.")
    channel.status = ChannelStatus.SUSPENDED.value
    channel.suspended_at = datetime.now(UTC)
    await session.commit()
    await session.refresh(channel)
    return await _channel_response(session, channel)


@router.post(
    "/channels/{channel_id}/resume",
    response_model=ChannelResponse,
    summary="Resume a suspended channel",
)
async def resume_channel(
    channel_id: uuid.UUID,
    publisher: CurrentPublisherDep,
    session: SessionDep,
) -> ChannelResponse:
    channel = await session.get(Channel, channel_id)
    if channel is None or channel.publisher_id != publisher.id:
        raise NotFoundError("Channel not found.")
    if channel.status != ChannelStatus.SUSPENDED.value:
        raise BusinessRuleError("Only a suspended channel can be resumed.")

    # On ne réactive que si les conditions de diffusion sont de nouveau réunies.
    from app.bot.aiogram_bot import verify_bot_is_admin

    target = channel.telegram_chat_id or channel.public_link
    is_admin, can_post, can_delete, bot_error = await verify_bot_is_admin(target)
    if bot_error is None and not (is_admin and can_post and can_delete):
        raise BusinessRuleError(
            f"Add @{settings.BOT_USERNAME} as an administrator with permission to post and delete "
            "messages before reactivating this channel."
        )
    if bot_error is None:
        channel.bot_admin_verified = True
    ok, _ = await channel_admin_service.admin_username_status(channel)
    if ok is False:
        raise BusinessRuleError(channel_admin_service.reason_text(channel.admin_username))

    channel.rejection_reason = None
    channel.status = (
        ChannelStatus.ACTIVE.value if channel.approved_at else ChannelStatus.APPROVED_NOT_STARTED.value
    )
    channel.suspended_at = None
    await session.commit()
    await session.refresh(channel)
    return await _channel_response(session, channel)


@router.post(
    "/channels/{channel_id}/archive",
    response_model=ChannelResponse,
    summary="Archive a channel (suspend + hide from the active list)",
)
async def archive_channel(
    channel_id: uuid.UUID,
    publisher: CurrentPublisherDep,
    session: SessionDep,
) -> ChannelResponse:
    """Archiving never deletes anything — history, stats and payouts already
    earned stay intact. It just stops delivery and moves the channel out of
    the way. There is no un-archive: re-adding the same channel later is a
    fresh submission, same as any platform that treats archive as final."""
    channel = await session.get(Channel, channel_id)
    if channel is None or channel.publisher_id != publisher.id:
        raise NotFoundError("Channel not found.")
    channel.status = ChannelStatus.ARCHIVED.value
    channel.archived_at = datetime.now(UTC)
    await session.commit()
    await session.refresh(channel)
    return await _channel_response(session, channel)


@router.get(
    "/channels/{channel_id}/stats",
    response_model=ChannelStatsResponse,
    summary="Real-time stats for one channel",
)
async def channel_stats(
    channel_id: uuid.UUID,
    publisher: CurrentPublisherDep,
    session: SessionDep,
) -> ChannelStatsResponse:
    channel = await session.get(Channel, channel_id)
    if channel is None or channel.publisher_id != publisher.id:
        raise NotFoundError("Channel not found.")

    now = datetime.now(UTC)

    lifetime_clicks = (
        await session.execute(
            select(func.count(Click.id)).where(
                Click.placement_type == "channel", Click.placement_id == channel.id
            )
        )
    ).scalar_one()

    # Channel-post billing (app/mtproto/views_watcher.py) never writes a row
    # to Impression — it only exists for mini-app serves — so querying
    # Impression here always returned zero for every Telegram channel.
    # PlacementDailyStat is bumped on every channel AND mini-app billing
    # event (see billing_service._bump_placement_daily) and is the one
    # table both placement types actually populate, so it's what "today"
    # should read from. It buckets by UTC calendar day rather than a
    # rolling 24h window, which is close enough here and matches how the
    # rest of the platform already buckets daily stats (CampaignDailySpend).
    today_utc = now.replace(hour=0, minute=0, second=0, microsecond=0)
    today_stat = (
        await session.execute(
            select(
                PlacementDailyStat.impressions,
                PlacementDailyStat.clicks,
                PlacementDailyStat.earnings_usd,
            ).where(
                PlacementDailyStat.placement_type == "channel",
                PlacementDailyStat.placement_id == channel.id,
                PlacementDailyStat.stat_date == today_utc,
            )
        )
    ).one_or_none()
    today_impressions, today_clicks, today_earnings = today_stat or (0, 0, Decimal("0"))

    live_posts_count = (
        await session.execute(
            select(func.count(ScheduledPost.id)).where(
                ScheduledPost.channel_id == channel.id,
                ScheduledPost.deleted.is_(False),
                ScheduledPost.posted_at.is_not(None),
            )
        )
    ).scalar_one()

    impressions = channel.lifetime_impressions
    ctr = round((lifetime_clicks / impressions) * 100, 2) if impressions else 0.0
    effective_cpm = (
        (channel.lifetime_earnings_usd / impressions) * 1000 if impressions else Decimal("0.00")
    )
    ads_today = await ad_selection_service.ads_posted_today(session, channel.id)

    history = (
        await session.execute(
            select(
                PlacementDailyStat.stat_date,
                PlacementDailyStat.impressions,
                PlacementDailyStat.clicks,
                PlacementDailyStat.earnings_usd,
            ).where(
                PlacementDailyStat.placement_type == "channel",
                PlacementDailyStat.placement_id == channel.id,
                PlacementDailyStat.stat_date >= today_utc - timedelta(days=29),
            )
        )
    ).all()

    return ChannelStatsResponse(
        series=build_series(history),
        channelId=str(channel.id),
        status=channel.status_for_frontend(now),  # type: ignore[arg-type]
        subscribers=channel.subscriber_count,
        subscribersUpdatedAt=channel.subscriber_count_updated_at,
        lifetimeImpressions=impressions,
        lifetimeClicks=lifetime_clicks,
        lifetimeEarnings=channel.lifetime_earnings_usd,
        ctr=ctr,
        effectiveCpm=effective_cpm.quantize(Decimal("0.0001")),
        last24hImpressions=int(today_impressions),
        last24hEarnings=Decimal(today_earnings),
        last24hClicks=int(today_clicks),
        adsToday=ads_today,
        maxAdsPerDay=channel.max_ads_per_day,
        effectiveMaxAdsPerDay=channel.effective_max_ads_per_day(now),
        livePostsCount=live_posts_count,
        botAdminVerified=channel.bot_admin_verified,
        trustHoursLeft=channel.trust_hours_left(now),
    )


@router.post(
    "/channels/{channel_id}/start",
    response_model=ChannelResponse,
    summary="Start delivery on an approved channel",
)
async def start_channel(
    channel_id: uuid.UUID,
    publisher: CurrentPublisherDep,
    session: SessionDep,
) -> ChannelResponse:
    """Opens the trust window: one ad per day for the first 72 hours."""
    channel = await session.get(Channel, channel_id)
    if channel is None or channel.publisher_id != publisher.id:
        raise NotFoundError("Channel not found.")
    ok, _ = await channel_admin_service.admin_username_status(channel)
    if ok is False:
        raise BusinessRuleError(channel_admin_service.reason_text(channel.admin_username))
    channel = await moderation_service.start_channel(session, channel)
    return await _channel_response(session, channel)


@router.post(
    "/channels/logo-upload-url",
    summary="Get a presigned URL to upload a channel logo",
)
async def channel_logo_upload_url(
    payload: LogoUploadRequest,
    publisher: CurrentPublisherDep,
) -> dict[str, str]:
    """Same mechanism as the advertiser creative upload: the browser PUTs
    the file directly to R2, only the resulting public URL comes back here."""
    return upload_service.create_channel_logo_upload_url(
        content_type=payload.content_type, publisher_id=publisher.id
    )


@router.patch(
    "/channels/{channel_id}",
    response_model=ChannelResponse,
    summary="Update channel delivery preferences",
)
async def update_channel(
    channel_id: uuid.UUID,
    payload: dict,
    publisher: CurrentPublisherDep,
    session: SessionDep,
) -> ChannelResponse:
    channel = await session.get(Channel, channel_id)
    if channel is None or channel.publisher_id != publisher.id:
        raise NotFoundError("Channel not found.")

    if "maxAdsPerDay" in payload:
        value = int(payload["maxAdsPerDay"])
        if not 0 <= value <= settings.MAX_ADS_PER_DAY:
            raise BusinessRuleError(
                f"Ads per day must be between 0 and {settings.MAX_ADS_PER_DAY}."
            )
        channel.max_ads_per_day = value

    if "preferredSlots" in payload:
        try:
            channel.preferred_slots = validate_preferred_slots(payload["preferredSlots"])
        except ValueError as exc:
            raise BusinessRuleError(str(exc)) from exc

    if "adminUsername" in payload:
        import re as _re

        handle = (payload["adminUsername"] or "").strip()
        if not handle:
            raise BusinessRuleError("Telegram username or ID of the administrator is required.")
        is_id = bool(_re.fullmatch(r"\d{5,15}", handle))
        if not is_id and not handle.startswith("@"):
            handle = f"@{handle}"
        if not is_id and not _re.fullmatch(r"@[A-Za-z0-9_]{4,32}", handle):
            raise BusinessRuleError("Admin username must be a valid Telegram handle.")
        channel.admin_username = handle

    if "logoUrl" in payload:
        logo_url = (payload["logoUrl"] or "").strip() or None
        if logo_url and not logo_url.startswith("https://"):
            raise BusinessRuleError("Logo URL must be a valid https:// address.")
        channel.logo_url = logo_url

    if "category" in payload:
        from app.core.enums import CHANNEL_CATEGORIES

        value = payload["category"] or None
        if value is not None and value not in CHANNEL_CATEGORIES:
            raise BusinessRuleError("Unknown channel category.")
        channel.category = value
        channel.category_source = "manual" if value else None

    await session.commit()
    await session.refresh(channel)
    return await _channel_response(session, channel)


# --------------------------------------------------------------------------- #
# Mini Apps
# --------------------------------------------------------------------------- #
@router.get("/mini-apps", response_model=MiniAppListResponse, summary="List Mini Apps")
async def list_mini_apps(
    publisher: CurrentPublisherDep,
    session: SessionDep,
) -> MiniAppListResponse:
    rows = (
        (
            await session.execute(
                select(MiniApp)
                .where(MiniApp.publisher_id == publisher.id)
                .order_by(MiniApp.created_at.desc())
            )
        )
        .scalars()
        .unique()
        .all()
    )
    return MiniAppListResponse(
        items=[_mini_app_response(row) for row in rows], total=len(rows)
    )


@router.post(
    "/mini-apps",
    response_model=MiniAppResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Submit a Mini App for moderation",
)
async def create_mini_app(
    payload: MiniAppCreateRequest,
    publisher: CurrentPublisherDep,
    session: SessionDep,
    ip_hash: ClientIPHashDep,
) -> MiniAppResponse:
    """The Kinz-ID key is issued immediately but only serves ads once approved."""
    mini_app = MiniApp(
        publisher_id=publisher.id,
        name=payload.name,
        url=payload.url,
        original_url=payload.original_url or payload.url,
        bot_id=payload.bot_id,
        bot_username=payload.bot_username,
        bot_token=payload.bot_token,
        category=payload.category,
        description=payload.description,
        kinz_key=generate_kinz_key(live=True),
        formats_enabled=payload.formats_enabled,
        status=MiniAppStatus.PENDING_MODERATION.value,
        submitted_ip_hash=ip_hash,
    )
    session.add(mini_app)
    await session.commit()
    await session.refresh(mini_app)
    return _mini_app_response(mini_app)


@router.get(
    "/mini-apps/{mini_app_id}/key",
    response_model=MiniAppKeyResponse,
    summary="Kinz-ID integration key and snippet",
)
async def mini_app_key(
    mini_app_id: uuid.UUID,
    publisher: CurrentPublisherDep,
    session: SessionDep,
) -> MiniAppKeyResponse:
    mini_app = await session.get(MiniApp, mini_app_id)
    if mini_app is None or mini_app.publisher_id != publisher.id:
        raise NotFoundError("Mini App not found.")

    snippet = (
        '<script src="%s/sdk/kinz.js" '
        'data-kinz-id="%s" async></script>'
        % (settings.API_BASE_URL, mini_app.kinz_key)
    )
    return MiniAppKeyResponse(
        id=str(mini_app.id),
        kinzKey=mini_app.kinz_key,
        snippet=snippet,
        docsUrl=f"{settings.PUBLIC_BASE_URL}/docs/sdk",
    )


@router.post(
    "/mini-apps/{mini_app_id}/suspend",
    response_model=MiniAppResponse,
    summary="Pause a Mini App without deleting it",
)
async def suspend_mini_app(
    mini_app_id: uuid.UUID,
    publisher: CurrentPublisherDep,
    session: SessionDep,
) -> MiniAppResponse:
    mini_app = await session.get(MiniApp, mini_app_id)
    if mini_app is None or mini_app.publisher_id != publisher.id:
        raise NotFoundError("Mini App not found.")
    if mini_app.status == MiniAppStatus.ARCHIVED.value:
        raise BusinessRuleError("Un-archive this Mini App before suspending it.")
    mini_app.status = MiniAppStatus.SUSPENDED.value
    await session.commit()
    await session.refresh(mini_app)
    return _mini_app_response(mini_app)


@router.post(
    "/mini-apps/{mini_app_id}/resume",
    response_model=MiniAppResponse,
    summary="Resume a suspended Mini App",
)
async def resume_mini_app(
    mini_app_id: uuid.UUID,
    publisher: CurrentPublisherDep,
    session: SessionDep,
) -> MiniAppResponse:
    mini_app = await session.get(MiniApp, mini_app_id)
    if mini_app is None or mini_app.publisher_id != publisher.id:
        raise NotFoundError("Mini App not found.")
    if mini_app.status != MiniAppStatus.SUSPENDED.value:
        raise BusinessRuleError("Only a suspended Mini App can be resumed.")
    mini_app.status = MiniAppStatus.ACTIVE.value if mini_app.approved_at else MiniAppStatus.PENDING_MODERATION.value
    await session.commit()
    await session.refresh(mini_app)
    return _mini_app_response(mini_app)


@router.post(
    "/mini-apps/{mini_app_id}/archive",
    response_model=MiniAppResponse,
    summary="Archive a Mini App (suspend + hide from the active list)",
)
async def archive_mini_app(
    mini_app_id: uuid.UUID,
    publisher: CurrentPublisherDep,
    session: SessionDep,
) -> MiniAppResponse:
    """Archiving never deletes anything — stats and payouts already earned
    stay intact. There is no un-archive, same as the channel flow above."""
    mini_app = await session.get(MiniApp, mini_app_id)
    if mini_app is None or mini_app.publisher_id != publisher.id:
        raise NotFoundError("Mini App not found.")
    mini_app.status = MiniAppStatus.ARCHIVED.value
    mini_app.archived_at = datetime.now(UTC)
    await session.commit()
    await session.refresh(mini_app)
    return _mini_app_response(mini_app)


# --------------------------------------------------------------------------- #
# Withdrawals
# --------------------------------------------------------------------------- #
async def _withdrawal_eligibility(
    session: SessionDep, publisher
) -> tuple[bool, datetime | None, str | None]:
    """A publisher can only withdraw once their first channel has been live.

    The cooldown starts at the first channel approval, which prevents a fresh
    account from cashing out immediately after a single burst of traffic.
    """
    if publisher.first_channel_approved_at is None:
        approved_at = (
            await session.execute(
                select(func.min(Channel.approved_at)).where(
                    Channel.publisher_id == publisher.id,
                    Channel.approved_at.is_not(None),
                )
            )
        ).scalar_one_or_none()
        if approved_at is None:
            return False, None, (
                "You need at least one approved channel before requesting a withdrawal."
            )
        publisher.first_channel_approved_at = approved_at

    eligible_at = publisher.first_channel_approved_at + timedelta(
        hours=settings.WITHDRAWAL_COOLDOWN_HOURS
    )
    if datetime.now(UTC) < eligible_at:
        hours = int((eligible_at - datetime.now(UTC)).total_seconds() // 3600) + 1
        return False, eligible_at, (
            f"Withdrawals unlock {settings.WITHDRAWAL_COOLDOWN_HOURS} hours after your "
            f"first channel is approved. Available in about {hours} hours."
        )
    return True, eligible_at, None


@router.get(
    "/withdrawals",
    response_model=WithdrawalListResponse,
    summary="Withdrawal history and eligibility",
)
async def list_withdrawals(
    publisher: CurrentPublisherDep,
    session: SessionDep,
) -> WithdrawalListResponse:
    rows = (
        (
            await session.execute(
                select(Withdrawal)
                .where(Withdrawal.publisher_id == publisher.id)
                .order_by(Withdrawal.requested_at.desc())
            )
        )
        .scalars()
        .unique()
        .all()
    )
    eligible, eligible_at, reason = await _withdrawal_eligibility(session, publisher)
    await session.commit()

    return WithdrawalListResponse(
        items=[_withdrawal_response(row) for row in rows],
        total=len(rows),
        availableBalance=publisher.available_balance_usd,
        heldBalance=publisher.held_balance_usd,
        minimum=settings.MIN_WITHDRAWAL,
        eligible=eligible,
        eligibleAt=eligible_at,
        ineligibleReason=reason,
    )


@router.post(
    "/withdrawals",
    response_model=WithdrawalResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Request a payout in USDT on TON",
)
async def create_withdrawal(
    payload: WithdrawalCreateRequest,
    publisher: CurrentPublisherDep,
    session: SessionDep,
    ip_hash: ClientIPHashDep,
) -> WithdrawalResponse:
    eligible, _, reason = await _withdrawal_eligibility(session, publisher)
    if not eligible:
        raise WithdrawalCooldownError(reason or "Withdrawals are not available yet.")

    pending = (
        await session.execute(
            select(func.count())
            .select_from(Withdrawal)
            .where(
                Withdrawal.publisher_id == publisher.id,
                Withdrawal.status.in_(
                    [WithdrawalStatus.PENDING.value, WithdrawalStatus.APPROVED.value]
                ),
            )
        )
    ).scalar_one()
    if pending:
        raise ConflictError(
            "You already have a withdrawal in progress. Wait for it to be "
            "processed before requesting another."
        )

    if Decimal(publisher.available_balance_usd) < payload.amount:
        raise InsufficientBalanceError(
            "Your available balance does not cover this withdrawal amount."
        )

    memo = payload.memo_comment or settings.DEFAULT_WITHDRAWAL_MEMO
    if payload.network == "mobile":
        label = f"{payload.country} · {OPERATORS[payload.operator]}"
        memo = (payload.holder or "").strip()
        if payload.country in FCFA_COUNTRIES:
            fcfa = int(payload.amount * settings.FCFA_PER_USDT_WITHDRAW)
            memo += f" · {fcfa:,} FCFA".replace(",", " ")
        else:
            currency = {"GH": "GHS", "KE": "KES", "GN": "GNF", "CD": "CDF"}.get(payload.country)
            if currency:
                local = int(payload.amount * settings.LOCAL_WITHDRAW_RATES[currency])
                memo += f" · {local:,} {currency}".replace(",", " ")
    elif payload.network == "paypal":
        label, memo = "PayPal", None
    else:
        label = WITHDRAWAL_METHOD_LABEL[payload.network]

    withdrawal = Withdrawal(
        publisher_id=publisher.id,
        amount_usd=payload.amount,
        network=payload.network,
        method_label=label,
        destination_address=payload.destination_address,
        memo_comment=memo,
        requested_at=datetime.now(UTC),
        requested_ip_hash=ip_hash,
    )
    session.add(withdrawal)
    await session.flush()

    await billing_service.hold_withdrawal_funds(
        session, publisher=publisher, amount=payload.amount, reference_id=withdrawal.id
    )
    await session.commit()
    await session.refresh(withdrawal)
    return _withdrawal_response(withdrawal)


# --------------------------------------------------------------------------- #
# Stats
# --------------------------------------------------------------------------- #
@router.get(
    "/referrals",
    response_model=ReferralSummaryResponse,
    summary="My referral code, link, and commissions earned from invited publishers",
)
async def my_referrals(publisher: CurrentPublisherDep, session: SessionDep) -> ReferralSummaryResponse:
    from app.services import referral_service

    summary = await referral_service.referral_summary(session, model=Publisher, account=publisher)
    await session.commit()
    return ReferralSummaryResponse(
        code=summary["code"],
        link=f"{settings.PUBLIC_BASE_URL}/login?role=publisher&ref={summary['code']}",
        referredCount=summary["referredCount"],
        totalEarned=summary["totalEarned"],
        commissionRate=settings.REFERRAL_PUBLISHER_RATE,
    )


@router.get(
    "/channel-categories",
    summary="Fixed list of channel content categories for the custom dropdown",
)
async def channel_categories() -> dict[str, list[str]]:
    from app.core.enums import CHANNEL_CATEGORIES

    return {"categories": list(CHANNEL_CATEGORIES)}


@router.get("/stats", response_model=PublisherStatsResponse, summary="Dashboard stats")
async def stats(
    publisher: CurrentPublisherDep,
    session: SessionDep,
) -> PublisherStatsResponse:
    channel_ids = (
        (
            await session.execute(
                select(Channel.id).where(Channel.publisher_id == publisher.id)
            )
        )
        .scalars()
        .all()
    )
    mini_app_ids = (
        (
            await session.execute(
                select(MiniApp.id).where(MiniApp.publisher_id == publisher.id)
            )
        )
        .scalars()
        .all()
    )
    placement_ids = list(channel_ids) + list(mini_app_ids)

    daily: list[float] = []
    impressions_30 = clicks_30 = 0
    series = build_series([])
    if placement_ids:
        since = datetime.now(UTC) - timedelta(days=30)
        rows = (
            await session.execute(
                select(
                    PlacementDailyStat.stat_date,
                    func.coalesce(func.sum(PlacementDailyStat.impressions), 0),
                    func.coalesce(func.sum(PlacementDailyStat.clicks), 0),
                    func.coalesce(func.sum(PlacementDailyStat.earnings_usd), 0),
                )
                .where(
                    PlacementDailyStat.placement_id.in_(placement_ids),
                    PlacementDailyStat.stat_date >= since,
                )
                .group_by(PlacementDailyStat.stat_date)
                .order_by(PlacementDailyStat.stat_date)
            )
        ).all()
        impressions_30 = sum(int(row[1]) for row in rows)
        clicks_30 = sum(int(row[2]) for row in rows)
        daily = [float(row[1]) for row in rows]
        series = build_series(rows)

    active_channels = (
        await session.execute(
            select(func.count())
            .select_from(Channel)
            .where(
                Channel.publisher_id == publisher.id,
                Channel.status.in_(
                    [ChannelStatus.ACTIVE.value, ChannelStatus.ACTIVE_BUILDING_TRUST.value]
                ),
            )
        )
    ).scalar_one()
    active_mini_apps = (
        await session.execute(
            select(func.count())
            .select_from(MiniApp)
            .where(
                MiniApp.publisher_id == publisher.id,
                MiniApp.status == MiniAppStatus.ACTIVE.value,
            )
        )
    ).scalar_one()

    return PublisherStatsResponse(
        series=series,
        availableBalance=publisher.available_balance_usd,
        heldBalance=publisher.held_balance_usd,
        lifetimeEarnings=publisher.lifetime_earnings_usd,
        impressions30=impressions_30,
        clicks30=clicks_30,
        activeChannels=int(active_channels or 0),
        activeMiniApps=int(active_mini_apps or 0),
        daily=daily,
    )
