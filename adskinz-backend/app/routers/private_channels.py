"""Ajout d'un canal privé : le bot détecte le canal, l'éditeur le confirme."""

from __future__ import annotations

import base64

from fastapi import APIRouter, status
from sqlalchemy import select

from app.bot import aiogram_bot as bot
from app.config import settings
from app.core.deps import ClientIPHashDep, CurrentPublisherDep, SessionDep
from app.core.enums import ChannelStatus
from app.core.errors import BusinessRuleError, ConflictError, NotFoundError
from app.models.accounts import Publisher, UserAccount
from app.models.placements import Channel, DetectedChannel
from app.routers.publisher import _channel_response
from app.schemas.publisher import ChannelResponse, PrivateChannelCreateRequest
from app.services import channel_category_service, upload_service

router = APIRouter(prefix="/publisher/private-channels", tags=["publisher"])


async def _telegram_id(session: SessionDep, publisher: Publisher) -> int | None:
    account = await session.get(UserAccount, publisher.account_id)
    return account.telegram_id if account else None


async def _is_registered(session: SessionDep, chat_id: int) -> bool:
    query = select(Channel.id).where(
        Channel.telegram_chat_id == chat_id, Channel.status != ChannelStatus.ARCHIVED.value
    )
    return (await session.execute(query)).scalars().first() is not None


async def _owned_detected(session: SessionDep, publisher: Publisher, chat_id: int) -> tuple[DetectedChannel, int]:
    """Le canal doit avoir été ajouté par le Telegram lié, qui doit encore en être admin."""
    telegram_id = await _telegram_id(session, publisher)
    if telegram_id is None:
        raise BusinessRuleError("Link your Telegram account first.")
    row = await session.get(DetectedChannel, chat_id)
    if row is None or row.added_by_telegram_id != telegram_id or row.username:
        raise NotFoundError("Channel not found. Add the bot to your private channel first.")
    if not await bot.is_channel_admin(chat_id, telegram_id):
        raise BusinessRuleError("Your Telegram account is not an administrator of this channel.")
    return row, telegram_id


@router.get("", summary="Private channels where the linked Telegram user added the bot")
async def detected(publisher: CurrentPublisherDep, session: SessionDep) -> dict:
    telegram_id = await _telegram_id(session, publisher)
    if telegram_id is None:
        return {"telegramLinked": False, "items": []}
    query = (
        select(DetectedChannel)
        .where(DetectedChannel.added_by_telegram_id == telegram_id, DetectedChannel.username.is_(None))
        .order_by(DetectedChannel.updated_at.desc())
    )
    items = [
        {"chatId": str(row.chat_id), "title": row.title}
        for row in (await session.execute(query)).scalars().all()
        if not await _is_registered(session, row.chat_id)
    ]
    return {"telegramLinked": True, "items": items}


@router.get("/{chat_id}", summary="Preview a detected private channel")
async def preview(chat_id: int, publisher: CurrentPublisherDep, session: SessionDep) -> dict:
    row, _ = await _owned_detected(session, publisher, chat_id)
    members, _ = await bot.get_member_count(chat_id)
    _, can_post, can_delete, _ = await bot.verify_bot_is_admin(chat_id)
    can_invite = await bot.bot_can_invite(chat_id)
    ready = can_post and can_delete and can_invite
    photo = await bot.fetch_chat_photo_bytes(chat_id)
    return {
        "title": row.title,
        "subscribers": members,
        "minSubscribers": settings.MIN_CHANNEL_SUBSCRIBERS,
        "botReady": ready,
        "photo": "data:image/jpeg;base64," + base64.b64encode(photo).decode()
        if photo and len(photo) <= 300_000 else None,
        "suggestedCategory": await channel_category_service.suggest_from_posts(chat_id, row.title)
        if ready else None,
        "suggestedLanguage": await channel_category_service.suggest_language(chat_id) if ready else None,
    }


@router.post("", response_model=ChannelResponse, status_code=status.HTTP_201_CREATED)
async def create(
    payload: PrivateChannelCreateRequest,
    publisher: CurrentPublisherDep,
    session: SessionDep,
    ip_hash: ClientIPHashDep,
) -> ChannelResponse:
    if not payload.consent:
        raise BusinessRuleError("You must accept that advertisers can join this channel.")
    chat_id = payload.chat_id
    row, telegram_id = await _owned_detected(session, publisher, chat_id)
    if await _is_registered(session, chat_id):
        raise ConflictError("This channel has already been submitted.")
    members, _ = await bot.get_member_count(chat_id)
    if members is None:
        raise BusinessRuleError("Telegram did not answer. Please try again.")
    if members < settings.MIN_CHANNEL_SUBSCRIBERS:
        raise BusinessRuleError(
            f"This channel has {members} subscribers on Telegram — "
            f"AdsKinz requires at least {settings.MIN_CHANNEL_SUBSCRIBERS}."
        )
    _, can_post, can_delete, _ = await bot.verify_bot_is_admin(chat_id)
    if not (can_post and can_delete and await bot.bot_can_invite(chat_id)):
        raise BusinessRuleError("The bot needs the rights to post, delete and invite users.")
    name = row.title.strip()
    if len(name) < settings.MIN_CHANNEL_NAME_LENGTH:
        raise BusinessRuleError(
            f"The channel name must have at least {settings.MIN_CHANNEL_NAME_LENGTH} characters."
        )
    # Lien réservé à la modération : jamais montré aux annonceurs.
    link = await bot.create_invite_link(chat_id, "AdsKinz moderation")
    if link is None:
        raise BusinessRuleError("The bot could not create an invite link for this channel.")

    logo_url = None
    try:
        photo = await bot.fetch_chat_photo_bytes(chat_id)
        if photo:
            logo_url = upload_service.upload_channel_logo_bytes(publisher_id=publisher.id, data=photo)
    except Exception:  # noqa: BLE001 - le logo sera repris par la tâche de rafraîchissement
        pass

    category = payload.category or await channel_category_service.suggest_from_posts(chat_id, name)
    channel = Channel(
        publisher_id=publisher.id,
        name=name[:160],
        public_link=link,
        private_invite_link=link,
        is_private=True,
        admin_username=str(telegram_id),
        logo_url=logo_url,
        declared_language=payload.declared_language,
        subscriber_count=members,
        max_ads_per_day=payload.max_ads_per_day,
        preferred_slots=payload.preferred_slots,
        submitted_ip_hash=ip_hash,
        telegram_chat_id=chat_id,
        bot_admin_verified=True,
        category=category,
        category_source=("manual" if payload.category else "ai") if category else None,
    )
    session.add(channel)
    await session.commit()
    await session.refresh(channel)
    return await _channel_response(session, channel)
