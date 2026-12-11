"""Login accounts and their advertiser / publisher profiles.

A ``UserAccount`` is the identity (email / password / Telegram). It owns at
most one ``Advertiser`` and one ``Publisher`` profile, created on demand the
first time the person needs that side of the platform. The profiles hold the
money, so both sides always see the same wallet.
"""

from __future__ import annotations

import logging

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import Role
from app.models.accounts import Advertiser, Publisher, UserAccount
from app.services import referral_service

logger = logging.getLogger(__name__)

Profile = Advertiser | Publisher


async def get_advertiser(session: AsyncSession, account: UserAccount) -> Advertiser | None:
    return (
        await session.execute(select(Advertiser).where(Advertiser.account_id == account.id))
    ).scalar_one_or_none()


async def get_publisher(session: AsyncSession, account: UserAccount) -> Publisher | None:
    return (
        await session.execute(select(Publisher).where(Publisher.account_id == account.id))
    ).scalar_one_or_none()


def _new_profile(model: type[Advertiser] | type[Publisher], account: UserAccount) -> Profile:
    return model(
        account_id=account.id,
        # Mirrors of the account identity (NULL for Telegram-only accounts).
        email=account.email,
        password_hash=account.password_hash,
        email_verified=account.email_verified or account.telegram_linked,
        display_name=account.display_name,
        telegram_username=account.telegram_username,
        country=account.country,
    )


async def _ensure(
    session: AsyncSession,
    account: UserAccount,
    model: type[Advertiser] | type[Publisher],
    *,
    referral_code: str | None,
    commit: bool = True,
) -> Profile:
    getter = get_advertiser if model is Advertiser else get_publisher
    profile = await getter(session, account)
    if profile is not None:
        return profile

    profile = _new_profile(model, account)
    if referral_code:
        referrer = await referral_service.find_by_referral_code(session, model, referral_code)
        if referrer is not None:
            profile.referred_by_id = referrer.id
    session.add(profile)
    try:
        await session.flush()
    except IntegrityError:
        # Two first requests raced: keep the row the other one created.
        await session.rollback()
        existing = await getter(session, account)
        if existing is None:
            raise
        return existing

    await referral_service.ensure_referral_code(session, profile)
    if commit:
        # Commit now: a GET that merely needed the profile would otherwise roll
        # the creation back at the end of the request (and burn an HD wallet
        # index). Callers already inside a money transaction pass commit=False.
        await session.commit()
    logger.info("profile.created account=%s kind=%s", account.id, model.__tablename__)
    return profile


async def ensure_advertiser(
    session: AsyncSession,
    account: UserAccount,
    *,
    referral_code: str | None = None,
    commit: bool = True,
) -> Advertiser:
    return await _ensure(  # type: ignore[return-value]
        session, account, Advertiser, referral_code=referral_code, commit=commit
    )


async def ensure_publisher(
    session: AsyncSession,
    account: UserAccount,
    *,
    referral_code: str | None = None,
    commit: bool = True,
) -> Publisher:
    return await _ensure(  # type: ignore[return-value]
        session, account, Publisher, referral_code=referral_code, commit=commit
    )


async def ensure_profile(
    session: AsyncSession, account: UserAccount, role: Role, *, referral_code: str | None = None
) -> Profile:
    if role is Role.PUBLISHER:
        return await ensure_publisher(session, account, referral_code=referral_code)
    return await ensure_advertiser(session, account, referral_code=referral_code)


async def existing_profiles(session: AsyncSession, account: UserAccount) -> list[Profile]:
    profiles: list[Profile] = []
    advertiser = await get_advertiser(session, account)
    if advertiser is not None:
        profiles.append(advertiser)
    publisher = await get_publisher(session, account)
    if publisher is not None:
        profiles.append(publisher)
    return profiles


async def sync_identity(session: AsyncSession, account: UserAccount) -> None:
    """Copy the account's identity onto its profiles (they keep a mirror)."""
    for profile in await existing_profiles(session, account):
        profile.email = account.email
        profile.password_hash = account.password_hash
        profile.email_verified = account.email_verified or account.telegram_linked
        profile.display_name = account.display_name
        profile.telegram_username = account.telegram_username
        profile.country = account.country


async def all_profiles_blocked(session: AsyncSession, account: UserAccount) -> bool:
    profiles = await existing_profiles(session, account)
    return bool(profiles) and all(p.is_blocked for p in profiles)
