"""Account registration, login (email or Telegram), linking and the admin console sign-in.

A person has ONE ``UserAccount``. It can sign in with email + password, with
Telegram, or both, and owns an advertiser and a publisher profile that are
created on demand (see ``account_service``).
"""

from __future__ import annotations

import hmac
import logging
import secrets
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.core.enums import Role
from app.core.errors import (
    AccountBlockedError,
    AuthenticationError,
    BusinessRuleError,
    ConflictError,
    EmailAlreadyUsedError,
    EmailNotVerifiedError,
    RoleRequiredError,
    TelegramAlreadyLinkedError,
    TelegramAuthExpiredError,
    TokenError,
)
from app.core.security import (
    create_access_token,
    create_admin_session_token,
    create_refresh_token,
    decode_token,
    hash_password,
    needs_rehash,
    token_expiry_seconds,
    verify_password,
)
from app.models.accounts import AdminUser, Advertiser, Publisher, RefreshToken, UserAccount
from app.schemas.auth import (
    AdminRequestCodeResponse,
    AdminSessionResponse,
    RegisterResponse,
    TokenResponse,
    UserProfile,
)
from app.core.language import request_language
from app.services import account_service, email_service, telegram_auth

logger = logging.getLogger(__name__)

# Same wording for "unknown email" and "wrong password" so the endpoint cannot
# be used to enumerate registered accounts.
_INVALID_CREDENTIALS = "Invalid email or password."
_SUSPENDED = "This account has been suspended. Contact support for assistance."


# --------------------------------------------------------------------------- #
# Profile / tokens
# --------------------------------------------------------------------------- #
def _mode(account: UserAccount) -> Role:
    return Role.PUBLISHER if account.active_mode == Role.PUBLISHER.value else Role.ADVERTISER


async def user_profile(session: AsyncSession, account: UserAccount) -> UserProfile:
    """The account as the frontend sees it. ``balance`` = spendable total
    (deposited + earned + held); the detailed split lives in ``GET /wallet``."""
    advertiser = await account_service.get_advertiser(session, account)
    publisher = await account_service.get_publisher(session, account)
    balance = (advertiser.balance_usd if advertiser else 0) + (
        (publisher.available_balance_usd + publisher.held_balance_usd) if publisher else 0
    )
    mode = _mode(account)
    return UserProfile(
        id=account.id,
        email=account.email,
        email_verified=account.email_verified,
        has_password=account.has_password,
        telegram_linked=account.telegram_linked,
        telegram_username=account.telegram_username,
        photo_url=account.photo_url,
        role=mode,
        active_mode=mode,
        display_name=account.display_name,
        country=account.country,
        balance=balance,
        created_at=account.created_at,
    )


async def _create_refresh_token_row(
    session: AsyncSession,
    account: UserAccount | AdminUser,
    role: Role,
) -> str:
    is_admin = isinstance(account, AdminUser)
    token = create_refresh_token(account.id, role, account=not is_admin)
    payload = decode_token(token, expected_kind="refresh")
    jti = payload.get("jti")
    exp = payload.get("exp")
    if not jti or not exp:
        raise RuntimeError("Refresh token missing jti or exp.")
    record = RefreshToken(
        account_type="admin" if is_admin else "account",
        account_id=account.id,
        jti=jti,
        expires_at=datetime.fromtimestamp(exp, tz=UTC),
    )
    session.add(record)
    await session.flush()
    return token


async def _token_response(
    session: AsyncSession, account: UserAccount, refresh_token: str
) -> TokenResponse:
    mode = _mode(account)
    return TokenResponse(
        access_token=create_access_token(account.id, mode, account=True),
        refresh_token=refresh_token,
        expires_in=token_expiry_seconds("access"),
        role=mode,
        user=await user_profile(session, account),
    )


async def _email_taken(session: AsyncSession, email: str) -> bool:
    for model in (UserAccount, AdminUser):
        found = (
            await session.execute(select(model.id).where(model.email == email))
        ).scalar_one_or_none()
        if found is not None:
            return True
    return False


def _generate_verification_code() -> str:
    """Cryptographically random 6-digit code."""
    return f"{secrets.randbelow(1_000_000):06d}"


async def _set_verification_code(session: AsyncSession, account: UserAccount) -> str:
    account.language = request_language.get() or account.language
    code = _generate_verification_code()
    account.email_verification_code = code
    account.email_verification_expires_at = datetime.now(UTC) + timedelta(hours=3)
    return code


def _clean_photo_url(url: object) -> str | None:
    """Seules les URL https de taille raisonnable sont gardées (jamais de javascript:, data:…)."""
    if isinstance(url, str) and url.startswith("https://") and len(url) <= 1024:
        return url
    return None


def _normalise_telegram_username(username: str | None) -> str | None:
    if not username:
        return None
    username = username.strip().lstrip("@")
    return f"@{username}"[:64] if username else None


async def _raise_if_blocked(session: AsyncSession, account: UserAccount) -> None:
    """Sign-in is refused only when EVERY existing profile is blocked; a block
    on one side is enforced per profile by the API dependencies."""
    profiles = await account_service.existing_profiles(session, account)
    if profiles and all(p.is_blocked for p in profiles):
        reason = next((p.blocked_reason for p in profiles if p.blocked_reason), None)
        raise AccountBlockedError(reason or _SUSPENDED)


async def _start_session(
    session: AsyncSession, account: UserAccount, ip_hash: str | None
) -> TokenResponse:
    account.last_login_at = datetime.now(UTC)
    account.last_login_ip_hash = ip_hash
    refresh_token = await _create_refresh_token_row(session, account, _mode(account))
    await session.commit()
    await session.refresh(account)
    return await _token_response(session, account, refresh_token)


# --------------------------------------------------------------------------- #
# Email + password
# --------------------------------------------------------------------------- #
async def register(
    session: AsyncSession,
    *,
    email: str,
    password: str,
    role: Role,
    display_name: str | None = None,
    telegram_username: str | None = None,
    referral_code: str | None = None,
    ip_hash: str | None = None,
) -> RegisterResponse:
    """Create an unverified account with the profile of the chosen role.

    The account cannot sign in until ``verify_email`` confirms the 6-digit code
    sent to the email address. Admin accounts are never created here.
    """
    from app.services.email_service import send_verification_code

    email = email.strip().lower()
    if role not in (Role.ADVERTISER, Role.PUBLISHER):
        raise ConflictError("Only advertiser and publisher accounts can self-register.")

    if await _email_taken(session, email):
        raise ConflictError("An account already exists with this email address.")

    account = UserAccount(
        email=email,
        password_hash=hash_password(password),
        display_name=display_name or email.split("@")[0],
        telegram_username=_normalise_telegram_username(telegram_username),
        active_mode=role.value,
        last_login_ip_hash=ip_hash,
    )
    session.add(account)
    try:
        await session.flush()
    except IntegrityError as exc:
        await session.rollback()
        raise ConflictError("An account already exists with this email address.") from exc

    code = await _set_verification_code(session, account)
    # Creates the profile and commits (account + code included).
    await account_service.ensure_profile(session, account, role, referral_code=referral_code)
    await session.refresh(account)

    sent = await send_verification_code(email, code=code)
    logger.info("account.registered role=%s id=%s email=%s sent=%s", role, account.id, email, sent)
    return RegisterResponse(
        email=email,
        verification_code=code if not settings.is_production else None,
    )


async def verify_email(
    session: AsyncSession,
    *,
    email: str,
    code: str,
    ip_hash: str | None = None,
) -> TokenResponse:
    """Confirm a 6-digit verification code and issue the first session."""
    email = email.strip().lower()
    account = (
        await session.execute(select(UserAccount).where(UserAccount.email == email))
    ).scalar_one_or_none()
    if account is None:
        raise AuthenticationError("Invalid email or verification code.")

    if account.email_verified:
        raise ConflictError("This email is already verified. Please sign in.")

    if (
        account.email_verification_code is None
        or account.email_verification_code != code
        or account.email_verification_expires_at is None
        or account.email_verification_expires_at < datetime.now(UTC)
    ):
        raise AuthenticationError("Invalid or expired verification code.")

    account.email_verified = True
    account.email_verification_code = None
    account.email_verification_expires_at = None
    await account_service.sync_identity(session, account)

    logger.info("account.verified id=%s", account.id)
    return await _start_session(session, account, ip_hash)


async def resend_verification(session: AsyncSession, *, email: str) -> RegisterResponse:
    """Regenerate and resend the verification code for an unverified account."""
    from app.services.email_service import send_verification_code

    email = email.strip().lower()
    account = (
        await session.execute(select(UserAccount).where(UserAccount.email == email))
    ).scalar_one_or_none()
    if account is None:
        # Don't reveal whether the email exists.
        return RegisterResponse(email=email)

    if account.email_verified:
        raise ConflictError("This email is already verified. Please sign in.")

    code = await _set_verification_code(session, account)
    await session.commit()
    await session.refresh(account)

    await send_verification_code(email, code=code)
    logger.info("account.verification_resent id=%s", account.id)
    return RegisterResponse(
        email=email,
        verification_code=code if not settings.is_production else None,
    )


async def login(
    session: AsyncSession,
    *,
    email: str,
    password: str,
    role: Role | None = None,
    ip_hash: str | None = None,
) -> TokenResponse:
    """Authenticate by email and password.

    ``role`` is optional: an account has both profiles, so it only records the
    interface mode the person was in (it never blocks sign-in).
    """
    email = email.strip().lower()
    account = (
        await session.execute(select(UserAccount).where(UserAccount.email == email))
    ).scalar_one_or_none()

    if account is None or not account.password_hash:
        # Burn a comparable amount of CPU so timing does not leak existence.
        verify_password(password, hash_password("timing-equaliser"))
        raise AuthenticationError(_INVALID_CREDENTIALS)

    if not verify_password(password, account.password_hash):
        raise AuthenticationError(_INVALID_CREDENTIALS)

    if not account.email_verified:
        raise EmailNotVerifiedError()

    await _raise_if_blocked(session, account)

    if needs_rehash(account.password_hash):
        account.password_hash = hash_password(password)
        await account_service.sync_identity(session, account)

    if role in (Role.ADVERTISER, Role.PUBLISHER):
        account.active_mode = role.value

    return await _start_session(session, account, ip_hash)


# --------------------------------------------------------------------------- #
# Telegram
# --------------------------------------------------------------------------- #
_TELEGRAM_FIELDS = ("id", "first_name", "last_name", "username", "photo_url", "auth_date", "hash")


def _widget_fields(payload: dict[str, Any]) -> dict[str, Any]:
    """Only what Telegram signed: ``role`` / ``ref`` must never reach the check."""
    return {k: payload[k] for k in _TELEGRAM_FIELDS if payload.get(k) is not None}


def _verify_widget(payload: dict[str, Any]) -> int:
    """Validate a Login Widget payload and return the Telegram user id."""
    result = telegram_auth.verify_login_widget(
        _widget_fields(payload),
        settings.TELEGRAM_LOGIN_BOT_TOKEN,
        settings.TELEGRAM_LOGIN_MAX_AGE_SECONDS,
    )
    if result == "expired":
        raise TelegramAuthExpiredError()
    if result != "ok":
        raise AuthenticationError("Telegram login could not be verified.")
    try:
        return int(payload["id"])
    except (KeyError, TypeError, ValueError) as exc:
        raise AuthenticationError("Telegram login could not be verified.") from exc


def _telegram_display_name(payload: dict[str, Any]) -> str | None:
    parts = [payload.get("first_name"), payload.get("last_name")]
    name = " ".join(str(p).strip() for p in parts if p).strip()
    return name[:120] or None


async def login_with_telegram(
    session: AsyncSession,
    *,
    payload: dict[str, Any],
    role: Role | None = None,
    referral_code: str | None = None,
    ip_hash: str | None = None,
) -> tuple[TokenResponse, bool]:
    """Sign in (or create the account) from a Telegram Login Widget payload.

    Returns ``(tokens, is_new_account)``. A brand-new Telegram account must
    pick a role first: without ``role`` we raise ``RoleRequiredError`` and the
    frontend asks, then calls again with the same widget data.
    """
    telegram_id = _verify_widget(payload)
    username = _normalise_telegram_username(payload.get("username"))

    account = (
        await session.execute(select(UserAccount).where(UserAccount.telegram_id == telegram_id))
    ).scalar_one_or_none()

    is_new = False
    if account is None:
        if role not in (Role.ADVERTISER, Role.PUBLISHER):
            raise RoleRequiredError()
        account = UserAccount(
            telegram_id=telegram_id,
            telegram_username=username,
            photo_url=_clean_photo_url(payload.get("photo_url")),
            display_name=_telegram_display_name(payload),
            active_mode=role.value,
            last_login_ip_hash=ip_hash,
        )
        session.add(account)
        try:
            await session.flush()
        except IntegrityError:
            # A parallel request created it first: use that one.
            await session.rollback()
            account = (
                await session.execute(
                    select(UserAccount).where(UserAccount.telegram_id == telegram_id)
                )
            ).scalar_one()
        else:
            await account_service.ensure_profile(session, account, role, referral_code=referral_code)
            is_new = True
    else:
        await _raise_if_blocked(session, account)
        if username and account.telegram_username != username:
            account.telegram_username = username
            await account_service.sync_identity(session, account)
        photo = _clean_photo_url(payload.get("photo_url"))
        if photo and account.photo_url != photo:
            account.photo_url = photo

    tokens = await _start_session(session, account, ip_hash)
    logger.info("account.telegram_login id=%s new=%s", account.id, is_new)
    return tokens, is_new


async def link_telegram(
    session: AsyncSession, *, account: UserAccount, payload: dict[str, Any]
) -> UserAccount:
    """Attach a Telegram identity to a signed-in account.

    A Telegram account already owned by another AdsKinz account is refused:
    there is no automatic merge of two accounts that may both hold money.
    """
    telegram_id = _verify_widget(payload)

    if account.telegram_id == telegram_id:
        return account
    if account.telegram_id is not None:
        raise ConflictError("A different Telegram account is already linked to this account.")

    other = (
        await session.execute(
            select(UserAccount.id).where(
                UserAccount.telegram_id == telegram_id, UserAccount.id != account.id
            )
        )
    ).scalar_one_or_none()
    if other is not None:
        raise TelegramAlreadyLinkedError()

    account.telegram_id = telegram_id
    account.telegram_username = _normalise_telegram_username(payload.get("username"))
    account.photo_url = _clean_photo_url(payload.get("photo_url")) or account.photo_url
    if not account.display_name:
        account.display_name = _telegram_display_name(payload)
    await account_service.sync_identity(session, account)
    try:
        await session.commit()
    except IntegrityError as exc:
        await session.rollback()
        raise TelegramAlreadyLinkedError() from exc
    await session.refresh(account)
    return account


async def link_email_start(
    session: AsyncSession, *, account: UserAccount, email: str, password: str
) -> RegisterResponse:
    """Add an email + password to a Telegram-first account (step 1: send a code)."""
    from app.services.email_service import send_verification_code

    email = email.strip().lower()
    if account.email:
        raise ConflictError("This account already has an email address.")
    if await _email_taken(session, email):
        raise EmailAlreadyUsedError()

    account.pending_email = email
    account.pending_password_hash = hash_password(password)
    code = await _set_verification_code(session, account)
    await session.commit()

    await send_verification_code(email, code=code)
    logger.info("account.link_email_started id=%s", account.id)
    return RegisterResponse(
        email=email,
        verification_code=code if not settings.is_production else None,
    )


async def link_email_verify(
    session: AsyncSession, *, account: UserAccount, code: str
) -> UserAccount:
    """Step 2: the 6-digit code confirms the email; email + password become usable."""
    if not account.pending_email or not account.pending_password_hash:
        raise BusinessRuleError("There is no email waiting for verification.")
    if (
        account.email_verification_code is None
        or account.email_verification_code != code
        or account.email_verification_expires_at is None
        or account.email_verification_expires_at < datetime.now(UTC)
    ):
        raise AuthenticationError("Invalid or expired verification code.")
    if await _email_taken(session, account.pending_email):
        raise EmailAlreadyUsedError()

    account.email = account.pending_email
    account.password_hash = account.pending_password_hash
    account.email_verified = True
    account.pending_email = None
    account.pending_password_hash = None
    account.email_verification_code = None
    account.email_verification_expires_at = None
    await account_service.sync_identity(session, account)
    try:
        await session.commit()
    except IntegrityError as exc:
        await session.rollback()
        raise EmailAlreadyUsedError() from exc
    await session.refresh(account)
    return account


async def set_active_mode(session: AsyncSession, *, account: UserAccount, mode: Role) -> None:
    """The mode switch: only changes what the interface shows."""
    if mode not in (Role.ADVERTISER, Role.PUBLISHER):
        raise BusinessRuleError("Mode must be advertiser or publisher.")
    account.active_mode = mode.value
    # Make sure the profile of that side exists so its screens work right away.
    await account_service.ensure_profile(session, account, mode)
    await session.commit()
    await session.refresh(account)


# --------------------------------------------------------------------------- #
# Admin: emailed code + fixed console password
# --------------------------------------------------------------------------- #
async def _get_or_create_console_admin(session: AsyncSession) -> AdminUser:
    """The console has exactly one operator account, identified by
    ``settings.ADMIN_LOGIN_EMAIL``. It is auto-provisioned on first use so
    there is nothing to run manually before the console works."""
    email = settings.ADMIN_LOGIN_EMAIL.strip().lower()
    admin = (
        await session.execute(select(AdminUser).where(AdminUser.email == email))
    ).scalar_one_or_none()
    if admin is None:
        admin = AdminUser(
            email=email,
            # Unused by this login flow (the real check is the fixed
            # console password in settings), stored only because the
            # column is required.
            password_hash=hash_password(secrets.token_urlsafe(32)),
            is_active=True,
        )
        session.add(admin)
        await session.flush()
    return admin


async def admin_request_login_code(session: AsyncSession) -> AdminRequestCodeResponse:
    """Step 1 — "Ask code". Emails a fresh one-time 8-digit code and
    discards any code requested earlier."""
    admin = await _get_or_create_console_admin(session)
    if not admin.is_active:
        raise AccountBlockedError("This admin account is disabled.")

    code = f"{secrets.randbelow(10**8):08d}"
    admin.login_code_hash = hash_password(code)
    admin.login_code_expires_at = datetime.now(UTC) + timedelta(
        seconds=settings.ADMIN_LOGIN_CODE_TTL_SECONDS
    )
    await session.commit()

    await email_service.send_admin_login_code(settings.ADMIN_LOGIN_EMAIL, code=code)
    logger.info("admin.login_code_requested")

    return AdminRequestCodeResponse(expiresIn=settings.ADMIN_LOGIN_CODE_TTL_SECONDS)


async def admin_verify_login_code(
    session: AsyncSession,
    *,
    code: str,
    password: str,
    ip_hash: str | None = None,
) -> AdminSessionResponse:
    """Step 2 — the emailed code plus the fixed console password.

    Both must match; either alone grants nothing. The code is single-use
    and expires (``ADMIN_LOGIN_CODE_TTL_SECONDS``), so a leaked email does
    not help without the password, and a leaked password does not help
    without a fresh code.
    """
    admin = await _get_or_create_console_admin(session)
    if not admin.is_active:
        raise AccountBlockedError("This admin account is disabled.")

    # Constant-time comparison: the console password never varies in
    # length in practice, but this avoids leaking timing information.
    password_ok = hmac.compare_digest(password, settings.ADMIN_LOGIN_PASSWORD)

    code_ok = False
    if admin.login_code_hash and admin.login_code_expires_at:
        if datetime.now(UTC) <= admin.login_code_expires_at:
            code_ok = verify_password(code, admin.login_code_hash)

    if not (password_ok and code_ok):
        raise AuthenticationError("Invalid or expired code/password. Ask for a new code and try again.")

    # One-time use: burn the code the moment it succeeds.
    admin.login_code_hash = None
    admin.login_code_expires_at = None
    admin.last_login_at = datetime.now(UTC)
    admin.last_login_ip_hash = ip_hash

    logger.info("admin.login id=%s", admin.id)
    refresh_token = await _create_refresh_token_row(session, admin, Role.ADMIN)
    await session.commit()
    await session.refresh(admin)
    return AdminSessionResponse(
        access_token=create_admin_session_token(admin.id),
        refresh_token=refresh_token,
        expires_in=token_expiry_seconds("admin_session"),
        admin_id=admin.id,
        email=admin.email,
    )


async def refresh_access_token(
    session: AsyncSession,
    *,
    refresh_token: str,
    ip_hash: str | None = None,
) -> TokenResponse:
    """Exchange a valid refresh token for a new access/refresh token pair.

    Accepts both current tokens (subject = account id) and the ones issued
    before accounts existed (subject = advertiser / publisher profile id).
    """
    payload = decode_token(refresh_token, expected_kind="refresh")
    subject = payload.get("sub")
    role_raw = payload.get("role")
    jti = payload.get("jti")
    if not subject or not role_raw or not jti:
        raise TokenError("Malformed refresh token.")

    role = Role(role_raw)
    subject_id = UUID(str(subject))

    # Reject unknown or already-used refresh tokens.
    token_row = (
        await session.execute(select(RefreshToken).where(RefreshToken.jti == jti))
    ).scalar_one_or_none()
    if token_row is None:
        raise AuthenticationError("Invalid refresh token.")
    if token_row.expires_at < datetime.now(UTC):
        await session.execute(delete(RefreshToken).where(RefreshToken.jti == jti))
        await session.commit()
        raise AuthenticationError("Refresh token expired.")

    if role == Role.ADMIN:
        admin = await session.get(AdminUser, subject_id)
        if admin is None or not admin.is_active:
            raise AuthenticationError("Account is not active.")
        await session.execute(delete(RefreshToken).where(RefreshToken.jti == jti))
        new_refresh_token = await _create_refresh_token_row(session, admin, role)
        admin.last_login_at = datetime.now(UTC)
        await session.commit()
        return TokenResponse(
            access_token=create_admin_session_token(admin.id),
            refresh_token=new_refresh_token,
            expires_in=token_expiry_seconds("admin_session"),
            role=role,
            user=None,
        )

    if payload.get("acct"):
        account = await session.get(UserAccount, subject_id)
    else:
        # Legacy token: the subject is a profile id.
        model = Advertiser if role == Role.ADVERTISER else Publisher
        legacy_profile = await session.get(model, subject_id)
        account = (
            await session.get(UserAccount, legacy_profile.account_id) if legacy_profile else None
        )
    if account is None:
        raise AuthenticationError("Account no longer exists.")
    await _raise_if_blocked(session, account)

    # Single-use: delete the consumed token and issue a fresh pair.
    await session.execute(delete(RefreshToken).where(RefreshToken.jti == jti))
    return await _start_session(session, account, ip_hash)


async def change_password(
    session: AsyncSession,
    *,
    account: UserAccount,
    current_password: str,
    new_password: str,
) -> None:
    if not account.password_hash:
        raise BusinessRuleError(
            "This account has no password yet. Add an email and a password first."
        )
    if not verify_password(current_password, account.password_hash):
        raise AuthenticationError("Current password is incorrect.")
    account.password_hash = hash_password(new_password)
    await account_service.sync_identity(session, account)

    profile_ids = [p.id for p in await account_service.existing_profiles(session, account)]
    await session.execute(
        delete(RefreshToken).where(
            RefreshToken.account_id.in_([account.id, *profile_ids]),
            RefreshToken.account_type.in_(["account", "advertiser", "publisher"]),
        )
    )
    await session.commit()
