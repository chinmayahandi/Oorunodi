"""MFA-protected administrator identity and access-check endpoints."""

from fastapi import APIRouter, Depends, Request, status

from app.core.config import get_settings
from app.core.exceptions import AppException
from app.core.permissions import AuthenticatedUser, require_admin_with_mfa
from app.core.rate_limit import admin_rate_limiter
from app.integrations.resend_client import ResendClient
from app.repositories.audit_repository import AuditRepository
from app.repositories.public_repository import invalidate_public_cache
from app.schemas.admin import AdminAccessSummary
from app.schemas.auth import AdminInvitationRequest
from app.schemas.email import AdminTestEmailRequest, EmailSendResult, ResendDomainSummary
from app.schemas.response import APIResponse
from app.services.auth_email_service import AuthEmailService
from app.services.email_service import EmailService
from app.services.email_templates import render_notification_email, render_welcome_email
from app.utils.response import success_response

router = APIRouter(prefix="/admin", tags=["Administration"])


def get_audit_repository() -> AuditRepository:
    """Dependency provider for security audit logging."""
    return AuditRepository()


def get_email_service() -> EmailService:
    """Dependency provider for transactional email service."""
    return EmailService()


def get_resend_client() -> ResendClient:
    """Dependency provider for Resend domain diagnostics."""
    return ResendClient()


def get_auth_email_service() -> AuthEmailService:
    """Dependency provider for MFA-protected admin invitations."""
    return AuthEmailService()


def _build_admin_summary(user: AuthenticatedUser) -> AdminAccessSummary:
    return AdminAccessSummary(
        user_id=user.user_id,
        email=user.email,
        full_name=user.full_name,
        roles=list(user.roles),
        aal=user.aal,
        mfa_verified=user.has_mfa,
        access_granted=True,
    )


@router.get(
    "/me",
    response_model=APIResponse[AdminAccessSummary],
    summary="Get Verified Administrator Identity",
)
async def get_admin_me(
    request: Request,
    _: None = Depends(admin_rate_limiter.check),
    current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
) -> APIResponse[AdminAccessSummary]:
    """Return administrator identity only after verifying admin role and MFA assurance."""
    return success_response(
        request=request,
        data=_build_admin_summary(current_admin),
        message="Administrator session verified with MFA.",
    )


@router.get(
    "/access-check",
    response_model=APIResponse[AdminAccessSummary],
    summary="Verify Administrator Access & Audit Event",
)
async def check_admin_access(
    request: Request,
    _: None = Depends(admin_rate_limiter.check),
    current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    audit_repo: AuditRepository = Depends(get_audit_repository),
) -> APIResponse[AdminAccessSummary]:
    """Verify MFA-backed administrator access and log the security check event."""
    audit_repo.record_event(
        actor_user_id=current_admin.user_id,
        actor_role="admin",
        event_type="admin_access_verified",
        resource_type="admin_console",
        request_id=getattr(request.state, "request_id", None),
        ip_address=request.client.host if request.client else None,
        metadata={"aal": current_admin.aal},
    )
    return success_response(
        request=request,
        data=_build_admin_summary(current_admin),
        message="Administrator access check passed.",
    )


@router.post(
    "/cache/invalidate",
    response_model=APIResponse[dict[str, str]],
    summary="Invalidate Public Tourism Caches",
)
async def clear_public_tourism_caches(
    request: Request,
    _: None = Depends(admin_rate_limiter.check),
    current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    audit_repo: AuditRepository = Depends(get_audit_repository),
) -> APIResponse[dict[str, str]]:
    """Flush backend in-memory public lookup caches after moderation or unpublication."""
    invalidate_public_cache()
    audit_repo.record_event(
        actor_user_id=current_admin.user_id,
        actor_role="admin",
        event_type="public_cache_invalidated",
        resource_type="public_cache",
        request_id=getattr(request.state, "request_id", None),
        ip_address=request.client.host if request.client else None,
        metadata={"aal": current_admin.aal},
    )
    return success_response(
        request=request,
        data={"status": "invalidated"},
        message="Public lookup caches invalidated.",
    )


@router.get(
    "/email/status",
    response_model=APIResponse[ResendDomainSummary],
    summary="Inspect Resend Sending Domain & Sender Identities",
)
async def get_admin_email_status(
    request: Request,
    _: None = Depends(admin_rate_limiter.check),
    _current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    resend_client: ResendClient = Depends(get_resend_client),
) -> APIResponse[ResendDomainSummary]:
    """Check Resend sending domain verification without exposing API credentials."""
    summary = resend_client.check_domain_status()
    return success_response(
        request=request,
        data=summary,
        message="Resend domain and sender status retrieved.",
    )


@router.post(
    "/email/test",
    response_model=APIResponse[EmailSendResult],
    summary="Send Single Authorized Admin Test Email",
)
async def send_admin_test_email(
    request: Request,
    payload: AdminTestEmailRequest,
    _: None = Depends(admin_rate_limiter.check),
    current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    email_service: EmailService = Depends(get_email_service),
    audit_repo: AuditRepository = Depends(get_audit_repository),
) -> APIResponse[EmailSendResult]:
    """Send one authorized test email through Resend (disabled by default unless ENABLE_MANUAL_TEST_EMAILS=true)."""
    if not get_settings().ENABLE_MANUAL_TEST_EMAILS:
        raise AppException(
            status_code=status.HTTP_403_FORBIDDEN,
            code="MANUAL_TEST_EMAILS_DISABLED",
            message=(
                "Manual test email sending is disabled by default. "
                "Set ENABLE_MANUAL_TEST_EMAILS=true only for explicit authorized testing."
            ),
        )
    if payload.template == "welcome_tourist":
        rendered = render_welcome_email(
            settings=email_service._settings,
            recipient_name=payload.recipient_name,
            role="tourist",
        )
        category = "welcome"
    elif payload.template == "welcome_business":
        rendered = render_welcome_email(
            settings=email_service._settings,
            recipient_name=payload.recipient_name,
            role="business_owner",
        )
        category = "welcome"
    else:
        rendered = render_notification_email(
            settings=email_service._settings,
            subject="OoruNodi Email Delivery Verification",
            category_badge="Verification Test",
            heading="OoruNodi transactional email configuration active",
            recipient_name=payload.recipient_name,
            lead_message=(
                "This authorized test message confirms that OoruNodi's Resend transactional "
                "email service and HTML template layout are working properly."
            ),
            details={
                "Sending Domain": email_service._settings.RESEND_SENDING_DOMAIN,
                "Requested By": current_admin.email,
            },
            cta_label="Visit OoruNodi",
            cta_url=email_service._settings.APP_PUBLIC_URL,
            security_note="Sent via MFA-verified administrator test control.",
        )
        category = "notifications"

    request_id = getattr(request.state, "request_id", None) or "manual"
    result = email_service.send_email(
        category=category,
        template_identifier=f"admin_test_{payload.template}",
        recipient_email=str(payload.recipient_email),
        subject=rendered.subject,
        html_body=rendered.html,
        text_body=rendered.text,
        user_id=current_admin.user_id,
        idempotency_key=f"admin-test:{request_id}",
        template_context={"recipient_name": payload.recipient_name, "template": payload.template},
    )

    audit_repo.record_event(
        actor_user_id=current_admin.user_id,
        actor_role="admin",
        event_type="admin_test_email_sent",
        resource_type="email_events",
        resource_id=result.event_id,
        request_id=getattr(request.state, "request_id", None),
        ip_address=request.client.host if request.client else None,
        metadata={"delivery_status": result.status, "template": payload.template},
    )
    return success_response(
        request=request,
        data=result,
        message=f"Test email request processed (status={result.status}).",
    )


@router.post(
    "/email/process-pending",
    response_model=APIResponse[dict[str, int]],
    summary="Process Pending Email Outbox Jobs",
)
async def process_pending_email_outbox(
    request: Request,
    _: None = Depends(admin_rate_limiter.check),
    _current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    email_service: EmailService = Depends(get_email_service),
) -> APIResponse[dict[str, int]]:
    """Recover and retry due pending email jobs from the persistent outbox."""
    processed = email_service.process_pending_jobs(limit=25)
    return success_response(
        request=request,
        data={"processed_count": processed},
        message="Pending email outbox processed.",
    )


@router.post(
    "/invitations",
    response_model=APIResponse[dict[str, str]],
    summary="Send Authorized Administrator Invitation via Resend",
)
def invite_administrator_account(
    request: Request,
    payload: AdminInvitationRequest,
    _: None = Depends(admin_rate_limiter.check),
    current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    auth_email_service: AuthEmailService = Depends(get_auth_email_service),
) -> APIResponse[dict[str, str]]:
    """Provision an invited admin account via Supabase generate_link(invite) and Resend."""
    result = auth_email_service.invite_administrator(
        inviter_admin_id=current_admin.user_id,
        email=str(payload.email),
        full_name=payload.full_name,
        request_id=getattr(request.state, "request_id", None),
        ip_address=request.client.host if request.client else None,
    )
    return success_response(
        request=request,
        data=result,
        message="Administrator invitation sent via Resend.",
    )
