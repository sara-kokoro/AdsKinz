"""FastAPI dependencies: authentication, current actor resolution, rate limits."""

from __future__ import annotations

import hmac
import uuid
from dataclasses import dataclass
from typing import Annotated, Literal

from fastapi import Depends, Header, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.core.enums import Role
from app.core.errors import (
    AccountBlockedError,
    AuthenticationError,
    PermissionDeniedError,
    RateLimitError,
)
from app.core.language import request_language
from app.core.security import decode_token, hash_ip
from app.database import get_session
from app.models.accounts import AdminUser, Advertiser, Publisher, UserAccount
from app.services import account_service
from app.redis_client import rate_limit_hit

SessionDep = Annotated[AsyncSession, Depends(get_session)]


@dataclass(slots=True)
class CurrentUser:
    """The authenticated login account behind a request.

    ``role`` is only the interface mode the person last chose. Both the
    advertiser and the publisher side stay reachable whatever it says: the
    ``CurrentAdvertiserDep`` / ``CurrentPublisherDep`` dependencies resolve
    (and create on demand) the matching profile.
    """

    id: uuid.UUID
    email: str | None
    role: Role
    account: UserAccount

    @property
    def is_advertiser(self) -> bool:
        return self.role == Role.ADVERTISER

    @property
    def is_publisher(self) -> bool:
        return self.role == Role.PUBLISHER


@dataclass(slots=True)
class CurrentAdmin:
    id: uuid.UUID
    email: str
    entity: AdminUser
    role: Literal[Role.ADMIN] = Role.ADMIN


# --------------------------------------------------------------------------- #
# Client metadata
# --------------------------------------------------------------------------- #
def client_ip(request: Request) -> str:
    """Best-effort client IP, honouring the proxy headers Koyeb and Cloudflare set.

    Checked in order of trust: Cloudflare's own header (set by Cloudflare
    itself at the edge, so a client can't forge it) first, then the more
    generic forwarding headers Koyeb sets when Cloudflare isn't involved.
    """
    # Behind our Cloudflare Worker, cf-connecting-ip reaches Koyeb as the
    # Worker's own address. The Worker forwards the visitor's IP in a private
    # header, trusted only with the shared secret so nobody can forge it.
    secret = settings.PROXY_SHARED_SECRET
    proxied_ip = request.headers.get("x-adskinz-client-ip")
    if secret and proxied_ip and hmac.compare_digest(
        request.headers.get("x-adskinz-proxy", "").encode(), secret.encode()
    ):
        return proxied_ip.strip()
    cf_ip = request.headers.get("cf-connecting-ip")
    if cf_ip:
        return cf_ip.strip()
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    real = request.headers.get("x-real-ip")
    if real:
        return real.strip()
    return request.client.host if request.client else "0.0.0.0"


def client_ip_hash(request: Request) -> str:
    """Salted HMAC of the client IP. The raw IP is never persisted."""
    return hash_ip(client_ip(request))


ClientIPDep = Annotated[str, Depends(client_ip)]
ClientIPHashDep = Annotated[str, Depends(client_ip_hash)]


def _extract_bearer(authorization: str | None) -> str:
    if not authorization:
        raise AuthenticationError("Authentication required.")
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        raise AuthenticationError("Invalid authorization header.")
    return token.strip()


# --------------------------------------------------------------------------- #
# Actor resolution
# --------------------------------------------------------------------------- #
async def get_current_user(
    session: SessionDep,
    authorization: Annotated[str | None, Header()] = None,
) -> CurrentUser:
    """Resolve the login account carrying a valid access token.

    Current tokens carry the account id (``acct`` claim). Tokens issued before
    accounts existed carry an advertiser / publisher profile id: they are
    mapped to the profile's account so nobody is signed out by the upgrade.
    """
    token = _extract_bearer(authorization)
    payload = decode_token(token, expected_kind="access")

    role_raw = payload.get("role")
    subject = payload.get("sub")
    if not role_raw or not subject:
        raise AuthenticationError("Malformed token payload.")

    try:
        subject_id = uuid.UUID(str(subject))
        role = Role(role_raw)
    except ValueError as exc:
        raise AuthenticationError("Malformed token payload.") from exc

    if role not in (Role.ADVERTISER, Role.PUBLISHER):
        raise PermissionDeniedError("Admin tokens cannot be used on this endpoint.")

    if payload.get("acct"):
        account = await session.get(UserAccount, subject_id)
    else:
        model: type[Advertiser] | type[Publisher] = (
            Advertiser if role == Role.ADVERTISER else Publisher
        )
        legacy_profile = await session.get(model, subject_id)
        account = (
            await session.get(UserAccount, legacy_profile.account_id) if legacy_profile else None
        )

    if account is None:
        raise AuthenticationError("Account no longer exists.")

    profiles = await account_service.existing_profiles(session, account)
    if profiles and all(p.is_blocked for p in profiles):
        raise AccountBlockedError(
            "This account has been suspended. Contact support for more information."
        )

    lang = request_language.get()
    if lang and account.language != lang:
        account.language = lang
        await session.commit()

    mode = Role.PUBLISHER if account.active_mode == Role.PUBLISHER.value else Role.ADVERTISER
    return CurrentUser(id=account.id, email=account.email, role=mode, account=account)


async def get_current_advertiser(
    user: Annotated[CurrentUser, Depends(get_current_user)],
    session: SessionDep,
) -> Advertiser:
    """The caller's advertiser profile (created on first use)."""
    advertiser = await account_service.ensure_advertiser(session, user.account)
    if advertiser.is_blocked:
        raise AccountBlockedError(
            advertiser.blocked_reason
            or "This account has been suspended. Contact support for more information."
        )
    return advertiser


async def get_current_publisher(
    user: Annotated[CurrentUser, Depends(get_current_user)],
    session: SessionDep,
) -> Publisher:
    """The caller's publisher profile (created on first use)."""
    publisher = await account_service.ensure_publisher(session, user.account)
    if publisher.is_blocked:
        raise AccountBlockedError(
            publisher.blocked_reason
            or "This account has been suspended. Contact support for more information."
        )
    return publisher


async def get_current_admin(
    session: SessionDep,
    authorization: Annotated[str | None, Header()] = None,
) -> CurrentAdmin:
    """Only full admin session tokens are accepted — issued by
    ``POST /admin/auth/verify-code`` after the emailed code and the console
    password both check out.
    """
    token = _extract_bearer(authorization)
    payload = decode_token(token, expected_kind="admin_session")

    subject = payload.get("sub")
    try:
        admin_id = uuid.UUID(str(subject))
    except (TypeError, ValueError) as exc:
        raise AuthenticationError("Malformed admin token.") from exc

    admin = await session.get(AdminUser, admin_id)
    if admin is None or not admin.is_active:
        raise AuthenticationError("Admin account is not active.")

    return CurrentAdmin(id=admin.id, email=admin.email, entity=admin)


async def get_optional_user(
    session: SessionDep,
    authorization: Annotated[str | None, Header()] = None,
) -> CurrentUser | None:
    """Same as ``get_current_user`` but tolerates anonymous requests."""
    if not authorization:
        return None
    try:
        return await get_current_user(session, authorization)
    except (AuthenticationError, PermissionDeniedError, AccountBlockedError):
        return None


CurrentUserDep = Annotated[CurrentUser, Depends(get_current_user)]
CurrentAdvertiserDep = Annotated[Advertiser, Depends(get_current_advertiser)]
CurrentPublisherDep = Annotated[Publisher, Depends(get_current_publisher)]
CurrentAdminDep = Annotated[CurrentAdmin, Depends(get_current_admin)]
OptionalUserDep = Annotated[CurrentUser | None, Depends(get_optional_user)]


# --------------------------------------------------------------------------- #
# Rate limiting
# --------------------------------------------------------------------------- #
class RateLimiter:
    """Redis-backed fixed-window limiter.

    Degrades to a no-op when Redis is unavailable so an outage of the cache
    layer never takes the API down.
    """

    def __init__(self, bucket: str, limit: int, window_seconds: int) -> None:
        self.bucket = bucket
        self.limit = limit
        self.window_seconds = window_seconds

    async def __call__(self, request: Request) -> None:
        identifier = hash_ip(client_ip(request))
        allowed, remaining = await rate_limit_hit(
            self.bucket, identifier or "unknown", self.limit, self.window_seconds
        )
        request.state.rate_limit_remaining = remaining
        if not allowed:
            raise RateLimitError(
                "Too many requests. Please slow down and try again shortly.",
                context={"retry_after": self.window_seconds},
            )


login_rate_limit = RateLimiter(
    "login", settings.RATE_LIMIT_LOGIN, settings.RATE_LIMIT_LOGIN_WINDOW
)
serve_rate_limit = RateLimiter(
    "serve", settings.RATE_LIMIT_SERVE, settings.RATE_LIMIT_SERVE_WINDOW
)
generate_rate_limit = RateLimiter(
    "generate", settings.RATE_LIMIT_GENERATE, settings.RATE_LIMIT_GENERATE_WINDOW
)
verify_deposit_rate_limit = RateLimiter("verify_deposit", 1, 20)


# --------------------------------------------------------------------------- #
# Pagination
# --------------------------------------------------------------------------- #
@dataclass(slots=True)
class Pagination:
    page: int
    page_size: int

    @property
    def offset(self) -> int:
        return (self.page - 1) * self.page_size

    @property
    def limit(self) -> int:
        return self.page_size


def pagination(page: int = 1, page_size: int = 50) -> Pagination:
    page = max(1, page)
    page_size = min(max(1, page_size), 200)
    return Pagination(page=page, page_size=page_size)


PaginationDep = Annotated[Pagination, Depends(pagination)]
