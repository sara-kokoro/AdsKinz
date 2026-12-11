"""Authentication endpoints.

Paths are fixed by the frontend contract and must not be renamed:
    POST /auth/register
    POST /auth/login
    POST /admin/auth/request-code
    POST /admin/auth/verify-code
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, status

from app.core.deps import (
    ClientIPHashDep,
    CurrentUserDep,
    SessionDep,
    login_rate_limit,
)
from app.core.enums import Role
from app.schemas.auth import (
    AdminRequestCodeResponse,
    AdminSessionResponse,
    AdminVerifyCodeRequest,
    ChangePasswordRequest,
    EmailVerifyRequest,
    LinkEmailRequest,
    LinkEmailVerifyRequest,
    LoginRequest,
    RefreshTokenRequest,
    RegisterRequest,
    RegisterResponse,
    ResendVerificationRequest,
    SettingsUpdateRequest,
    TelegramLoginRequest,
    TelegramTokenResponse,
    TelegramWidgetData,
    TokenRefreshResponse,
    TokenResponse,
    UserProfile,
)
from app.schemas.common import MessageResponse
from app.services import account_service, auth_service

router = APIRouter(prefix="/auth", tags=["auth"])
admin_auth_router = APIRouter(prefix="/admin/auth", tags=["admin-auth"])


@router.post(
    "/register",
    response_model=RegisterResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(login_rate_limit)],
    summary="Create an advertiser or publisher account",
)
async def register(
    payload: RegisterRequest,
    session: SessionDep,
    ip_hash: ClientIPHashDep,
) -> RegisterResponse:
    return await auth_service.register(
        session,
        email=payload.email,
        password=payload.password,
        role=Role(payload.role),
        display_name=payload.display_name,
        telegram_username=payload.telegram_username,
        referral_code=payload.referral_code,
        ip_hash=ip_hash,
    )


@router.post(
    "/verify-email",
    response_model=TokenResponse,
    dependencies=[Depends(login_rate_limit)],
    summary="Verify a 6-digit email code and start the session",
)
async def verify_email(
    payload: EmailVerifyRequest,
    session: SessionDep,
    ip_hash: ClientIPHashDep,
) -> TokenResponse:
    return await auth_service.verify_email(
        session,
        email=payload.email,
        code=payload.code,
        ip_hash=ip_hash,
    )


@router.post(
    "/resend-verification",
    response_model=RegisterResponse,
    dependencies=[Depends(login_rate_limit)],
    summary="Resend the email verification code",
)
async def resend_verification(
    payload: ResendVerificationRequest,
    session: SessionDep,
) -> RegisterResponse:
    return await auth_service.resend_verification(
        session,
        email=payload.email,
    )


@router.post(
    "/login",
    response_model=TokenResponse,
    dependencies=[Depends(login_rate_limit)],
    summary="Log in with email and password",
)
async def login(
    payload: LoginRequest,
    session: SessionDep,
    ip_hash: ClientIPHashDep,
) -> TokenResponse:
    return await auth_service.login(
        session,
        email=payload.email,
        password=payload.password,
        role=Role(payload.role) if payload.role else None,
        ip_hash=ip_hash,
    )


@router.get("/me", response_model=UserProfile, summary="Current account profile")
async def me(user: CurrentUserDep, session: SessionDep) -> UserProfile:
    return await auth_service.user_profile(session, user.account)


@router.patch("/me", response_model=UserProfile, summary="Update account settings / switch mode")
async def update_me(
    payload: SettingsUpdateRequest,
    user: CurrentUserDep,
    session: SessionDep,
) -> UserProfile:
    account = user.account
    if payload.display_name is not None:
        account.display_name = payload.display_name
    if payload.telegram_username is not None:
        handle = payload.telegram_username.strip()
        account.telegram_username = handle if handle.startswith("@") else f"@{handle}"
    if payload.country is not None:
        account.country = payload.country
    await account_service.sync_identity(session, account)
    await session.commit()

    if payload.active_mode is not None:
        # Interface mode only: the balance and both profiles are untouched.
        await auth_service.set_active_mode(
            session, account=account, mode=Role(payload.active_mode)
        )
    await session.refresh(account)
    return await auth_service.user_profile(session, account)


@router.post(
    "/telegram",
    response_model=TelegramTokenResponse,
    dependencies=[Depends(login_rate_limit)],
    summary="Sign in or sign up with the Telegram Login Widget",
)
async def telegram_login(
    payload: TelegramLoginRequest,
    session: SessionDep,
    ip_hash: ClientIPHashDep,
) -> TelegramTokenResponse:
    """Forward the widget data untouched. A brand-new Telegram account answers
    ``409 role_required`` until the call is repeated with ``role``."""
    data = payload.model_dump(exclude={"role", "referral_code"})
    tokens, is_new = await auth_service.login_with_telegram(
        session,
        payload=data,
        role=Role(payload.role) if payload.role else None,
        referral_code=payload.referral_code,
        ip_hash=ip_hash,
    )
    return TelegramTokenResponse(
        **tokens.model_dump(exclude={"token", "accessToken", "expiresIn"}),
        is_new_account=is_new,
    )


@router.post(
    "/link/telegram",
    response_model=UserProfile,
    summary="Link a Telegram account to the signed-in account",
)
async def link_telegram(
    payload: TelegramWidgetData,
    user: CurrentUserDep,
    session: SessionDep,
) -> UserProfile:
    account = await auth_service.link_telegram(
        session, account=user.account, payload=payload.model_dump()
    )
    return await auth_service.user_profile(session, account)


@router.post(
    "/link/email",
    response_model=RegisterResponse,
    dependencies=[Depends(login_rate_limit)],
    summary="Add an email + password to a Telegram account (sends a code)",
)
async def link_email(
    payload: LinkEmailRequest,
    user: CurrentUserDep,
    session: SessionDep,
) -> RegisterResponse:
    return await auth_service.link_email_start(
        session, account=user.account, email=payload.email, password=payload.password
    )


@router.post(
    "/link/email/verify",
    response_model=UserProfile,
    dependencies=[Depends(login_rate_limit)],
    summary="Confirm the email being linked with its 6-digit code",
)
async def link_email_verify(
    payload: LinkEmailVerifyRequest,
    user: CurrentUserDep,
    session: SessionDep,
) -> UserProfile:
    account = await auth_service.link_email_verify(
        session, account=user.account, code=payload.code
    )
    return await auth_service.user_profile(session, account)


@router.post(
    "/password",
    response_model=MessageResponse,
    summary="Change the account password",
)
async def change_password(
    payload: ChangePasswordRequest,
    user: CurrentUserDep,
    session: SessionDep,
) -> MessageResponse:
    await auth_service.change_password(
        session,
        account=user.account,
        current_password=payload.current_password,
        new_password=payload.new_password,
    )
    return MessageResponse(message="Password updated.")


@router.post(
    "/refresh",
    response_model=TokenRefreshResponse,
    summary="Exchange a refresh token for a new access token",
)
async def refresh(
    payload: RefreshTokenRequest,
    session: SessionDep,
    ip_hash: ClientIPHashDep,
) -> TokenRefreshResponse:
    result = await auth_service.refresh_access_token(
        session,
        refresh_token=payload.refresh_token,
        ip_hash=ip_hash,
    )
    return TokenRefreshResponse(
        access_token=result.access_token,
        refresh_token=result.refresh_token,
        expires_in=result.expires_in,
        role=result.role,
    )


# --------------------------------------------------------------------------- #
# Admin: emailed code + fixed console password
# --------------------------------------------------------------------------- #
@admin_auth_router.post(
    "/request-code",
    response_model=AdminRequestCodeResponse,
    dependencies=[Depends(login_rate_limit)],
    summary="Admin step 1 — email a fresh 8-digit sign-in code",
)
async def admin_request_code(session: SessionDep) -> AdminRequestCodeResponse:
    """Sends the code to the fixed console email (never entered by the
    user). No request body — just click "Ask code"."""
    return await auth_service.admin_request_login_code(session)


@admin_auth_router.post(
    "/verify-code",
    response_model=AdminSessionResponse,
    dependencies=[Depends(login_rate_limit)],
    summary="Admin step 2 — emailed code + console password, returns the session token",
)
async def admin_verify_code(
    payload: AdminVerifyCodeRequest,
    session: SessionDep,
    ip_hash: ClientIPHashDep,
) -> AdminSessionResponse:
    return await auth_service.admin_verify_login_code(
        session,
        code=payload.code,
        password=payload.password,
        ip_hash=ip_hash,
    )
