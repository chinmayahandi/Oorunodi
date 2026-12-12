"""Authentication session and current identity endpoints."""

import time

from fastapi import APIRouter, BackgroundTasks, Depends, Request

from app.core.config import get_settings
from app.core.permissions import AuthenticatedUser, get_current_user
from app.core.rate_limit import auth_rate_limiter
from app.schemas.response import APIResponse
from app.schemas.user import AuthSessionSummary, UserProfileResponse
from app.services.email_service import EmailService
from app.utils.response import success_response

router = APIRouter(prefix="/auth", tags=["Authentication"])


def get_email_service() -> EmailService:
    """Dependency provider for transactional email service."""
    return EmailService()


def _dispatch_welcome_background(
    *,
    service: EmailService,
    user_id: str,
    recipient_email: str,
    full_name: str,
    role: str,
) -> None:
    try:
        service.send_welcome_email_for_user(
            user_id=user_id,
            recipient_email=recipient_email,
            full_name=full_name,
            role=role,
        )
    except Exception:
        # Failure of optional welcome email must never interrupt user login
        pass


def _to_profile_response(user: AuthenticatedUser) -> UserProfileResponse:
    lang = "kn" if user.preferred_language == "kn" else "en"
    return UserProfileResponse(
        id=user.user_id,
        full_name=user.full_name,
        email=user.email,
        phone=user.phone,
        avatar_url=user.avatar_url,
        preferred_language=lang,
        account_status=user.account_status,
        roles=list(user.roles),
    )


@router.get(
    "/me",
    response_model=APIResponse[UserProfileResponse],
    summary="Get Authenticated User",
)
async def get_auth_me(
    request: Request,
    _: None = Depends(auth_rate_limiter.check),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> APIResponse[UserProfileResponse]:
    """Return current authenticated user identity and active PostgreSQL roles."""
    return success_response(
        request=request,
        data=_to_profile_response(current_user),
        message="Authenticated user verified.",
    )


@router.get(
    "/session",
    response_model=APIResponse[AuthSessionSummary],
    summary="Get Session Assurance Summary",
)
async def get_auth_session(
    request: Request,
    _: None = Depends(auth_rate_limiter.check),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> APIResponse[AuthSessionSummary]:
    """Validate Supabase JWT session and return assurance level (AAL) and roles."""
    lang = "kn" if current_user.preferred_language == "kn" else "en"
    summary = AuthSessionSummary(
        user_id=current_user.user_id,
        email=current_user.email,
        roles=list(current_user.roles),
        account_status=current_user.account_status,
        aal=current_user.aal,
        has_mfa=current_user.has_mfa,
        preferred_language=lang,
    )
    return success_response(
        request=request,
        data=summary,
        message="Session is active and verified.",
    )


@router.post(
    "/welcome",
    response_model=APIResponse[dict[str, str]],
    summary="Trigger Idempotent Post-Verification Welcome Email",
)
async def send_post_verification_welcome(
    request: Request,
    background_tasks: BackgroundTasks,
    _: None = Depends(auth_rate_limiter.check),
    current_user: AuthenticatedUser = Depends(get_current_user),
    email_service: EmailService = Depends(get_email_service),
) -> APIResponse[dict[str, str]]:
    """Send welcome email strictly after email verification with duplicate prevention."""
    if current_user.account_status != "active":
        return success_response(
            request=request,
            data={"status": "skipped_unverified"},
            message="Welcome email waits until email verification is complete.",
        )

    if "admin" in current_user.roles:
        return success_response(
            request=request,
            data={"status": "skipped_admin"},
            message="Administrator accounts do not receive public welcome emails.",
        )

    settings = get_settings()
    if not settings.resend_configured:
        return success_response(
            request=request,
            data={"status": "skipped_not_configured"},
            message="Transactional email is currently unconfigured.",
        )

    role = "business_owner" if "business_owner" in current_user.roles else "tourist"
    background_tasks.add_task(
        _dispatch_welcome_background,
        service=email_service,
        user_id=current_user.user_id,
        recipient_email=current_user.email,
        full_name=current_user.full_name,
        role=role,
    )
    return success_response(
        request=request,
        data={"status": "queued", "idempotency_key": f"welcome:{current_user.user_id}"},
        message="Welcome email processing scheduled.",
    )


def _dispatch_password_changed_background(
    *,
    service: EmailService,
    user_id: str,
    recipient_email: str,
    full_name: str,
    idempotency_key: str,
) -> None:
    try:
        service.send_password_changed_email(
            user_id=user_id,
            recipient_email=recipient_email,
            full_name=full_name,
            idempotency_key=idempotency_key,
        )
    except Exception:
        pass


@router.post(
    "/password-changed",
    response_model=APIResponse[dict[str, str]],
    summary="Send Password Changed Security Notification",
)
async def send_password_changed_notification(
    request: Request,
    background_tasks: BackgroundTasks,
    _: None = Depends(auth_rate_limiter.check),
    current_user: AuthenticatedUser = Depends(get_current_user),
    email_service: EmailService = Depends(get_email_service),
) -> APIResponse[dict[str, str]]:
    """Notify the authenticated user via Resend only after a verified password update."""
    settings = get_settings()
    if not settings.resend_configured:
        return success_response(
            request=request,
            data={"status": "skipped_not_configured"},
            message="Transactional email is currently unconfigured.",
        )

    minute_bucket = int(time.time() // 60)
    idem_key = f"password-changed:{current_user.user_id}:{minute_bucket}"
    background_tasks.add_task(
        _dispatch_password_changed_background,
        service=email_service,
        user_id=current_user.user_id,
        recipient_email=current_user.email,
        full_name=current_user.full_name,
        idempotency_key=idem_key,
    )
    return success_response(
        request=request,
        data={"status": "queued", "idempotency_key": idem_key},
        message="Password change security notification scheduled.",
    )
