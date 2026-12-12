"""Authentication session and current identity endpoints."""

import time

from fastapi import APIRouter, BackgroundTasks, Depends, Request, status

from app.core.config import get_settings
from app.core.permissions import AuthenticatedUser, get_current_user
from app.core.rate_limit import auth_email_rate_limiter, auth_rate_limiter, verify_captcha_if_enabled
from app.schemas.auth import (
    EmailActionRequest,
    EmailChangeRequest,
    PublicRegisterRequest,
    PublicRegisterResponse,
)
from app.schemas.response import APIResponse
from app.schemas.user import AuthSessionSummary, UserProfileResponse
from app.services.auth_email_service import AuthEmailService
from app.services.email_service import EmailService
from app.utils.response import success_response

router = APIRouter(prefix="/auth", tags=["Authentication"])


def get_email_service() -> EmailService:
    """Dependency provider for transactional email service."""
    return EmailService()


def get_auth_email_service() -> AuthEmailService:
    """Dependency provider for FastAPI-orchestrated Supabase Admin + Resend auth emails."""
    return AuthEmailService()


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
    "/register",
    response_model=APIResponse[PublicRegisterResponse],
    status_code=status.HTTP_201_CREATED,
    summary="Register Tourist or Business Owner & Send Resend Verification",
)
def register_public_account(
    request: Request,
    payload: PublicRegisterRequest,
    auth_email_service: AuthEmailService = Depends(get_auth_email_service),
) -> APIResponse[PublicRegisterResponse]:
    """Create unconfirmed user via Supabase Admin generate_link() and dispatch verification via Resend."""
    settings = get_settings()
    ip_addr = request.client.host if request.client else None
    auth_email_rate_limiter.check_auth_email_abuse(request, str(payload.email), settings)
    verify_captcha_if_enabled(
        captcha_token=payload.captcha_token,
        remote_ip=ip_addr,
        settings=settings,
    )
    result = auth_email_service.register_user_with_verification(
        payload=payload,
        request_id=getattr(request.state, "request_id", None),
        ip_address=ip_addr,
    )
    return success_response(
        request=request,
        data=result,
        message="Account created. Please check your email inbox for the verification link.",
    )


@router.post(
    "/resend-verification",
    response_model=APIResponse[dict[str, str]],
    summary="Resend Verification Email via Resend",
)
def resend_verification(
    request: Request,
    payload: EmailActionRequest,
    auth_email_service: AuthEmailService = Depends(get_auth_email_service),
) -> APIResponse[dict[str, str]]:
    """Resend verification link via Resend without enumerating account existence."""
    settings = get_settings()
    ip_addr = request.client.host if request.client else None
    auth_email_rate_limiter.check_auth_email_abuse(request, str(payload.email), settings)
    verify_captcha_if_enabled(
        captcha_token=payload.captcha_token,
        remote_ip=ip_addr,
        settings=settings,
    )
    auth_email_service.resend_verification(
        email=str(payload.email),
        request_id=getattr(request.state, "request_id", None),
        ip_address=ip_addr,
    )
    return success_response(
        request=request,
        data={"status": "processed"},
        message="If an unverified OoruNodi account exists for this email, a verification link has been sent.",
    )


@router.post(
    "/forgot-password",
    response_model=APIResponse[dict[str, str]],
    summary="Send Password Recovery Link via Resend",
)
def forgot_password(
    request: Request,
    payload: EmailActionRequest,
    auth_email_service: AuthEmailService = Depends(get_auth_email_service),
) -> APIResponse[dict[str, str]]:
    """Generate Supabase recovery link and dispatch via Resend with generic enumeration-safe response."""
    settings = get_settings()
    ip_addr = request.client.host if request.client else None
    auth_email_rate_limiter.check_auth_email_abuse(request, str(payload.email), settings)
    verify_captcha_if_enabled(
        captcha_token=payload.captcha_token,
        remote_ip=ip_addr,
        settings=settings,
    )
    auth_email_service.request_password_recovery(
        email=str(payload.email),
        request_id=getattr(request.state, "request_id", None),
        ip_address=ip_addr,
    )
    return success_response(
        request=request,
        data={"status": "processed"},
        message="If an OoruNodi account exists for this email address, password recovery instructions have been sent.",
    )


@router.post(
    "/change-email",
    response_model=APIResponse[dict[str, str]],
    summary="Request Email Address Change Verification via Resend",
)
def change_account_email(
    request: Request,
    payload: EmailChangeRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    auth_email_service: AuthEmailService = Depends(get_auth_email_service),
) -> APIResponse[dict[str, str]]:
    """Send double-confirmation email-change links through Resend for authenticated users."""
    settings = get_settings()
    ip_addr = request.client.host if request.client else None
    auth_email_rate_limiter.check_auth_email_abuse(request, current_user.email, settings)
    statuses = auth_email_service.request_email_change(
        user_id=current_user.user_id,
        current_email=current_user.email,
        full_name=current_user.full_name,
        new_email=str(payload.new_email),
        request_id=getattr(request.state, "request_id", None),
        ip_address=ip_addr,
    )
    return success_response(
        request=request,
        data={"status": "sent", **statuses},
        message="Confirmation emails have been sent to verify your email address change.",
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
