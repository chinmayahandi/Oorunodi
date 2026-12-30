"""MFA-protected administrator identity and access-check endpoints."""

from datetime import datetime, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, Query, Request, Response, status
from pydantic import BaseModel, Field

from app.api.v1.bookings import get_booking_service
from app.api.v1.reviews import get_review_service
from app.core.config import get_settings
from app.core.exceptions import AppException
from app.core.permissions import AuthenticatedUser, require_admin_with_mfa
from app.core.rate_limit import admin_rate_limiter
from app.integrations.resend_client import ResendClient
from app.integrations.supabase import get_service_supabase_client
from app.repositories.audit_repository import AuditRepository
from app.repositories.public_repository import invalidate_public_cache
from app.schemas.admin import AdminAccessSummary
from app.schemas.auth import AdminInvitationRequest
from app.schemas.booking import (
    AdminFinanceOverviewResponse,
    AdminRefundRequest,
    BookingDetailOut,
    CommissionSettingOut,
    CommissionSettingUpsertRequest,
    PaginatedBookingListResponse,
    SimulatedSettlementActionRequest,
    SimulatedSettlementOut,
)
from app.schemas.business import (
    AdminBusinessDecisionRequest,
    AdminBusinessDetail,
    AdminBusinessListResponse,
    AdminCategoryDecisionRequest,
    AdminDocumentDecisionRequest,
)
from app.schemas.dashboard import (
    AdminAttractionCreateRequest,
    AdminAttractionItem,
    AdminAttractionUpdateRequest,
    AdminCategoryItem,
    AdminCategoryUpdateRequest,
    AdminDestinationCreateRequest,
    AdminDestinationItem,
    AdminDestinationUpdateRequest,
    AdminOverviewResponse,
    AdminReportResponse,
    AdminReportType,
    AdminTouristListItem,
    AdminTouristStatusUpdateRequest,
    PaginatedAdminAttractionResponse,
    PaginatedAdminAuditLogResponse,
    PaginatedAdminDestinationResponse,
    PaginatedAdminTouristResponse,
)
from app.schemas.email import AdminTestEmailRequest, EmailSendResult, ResendDomainSummary
from app.schemas.response import APIResponse
from app.schemas.review import (
    AdminReviewModerateRequest,
    PaginatedReviewsResponse,
    ReviewModerationHistoryOut,
    ReviewOut,
)
from app.schemas.service import (
    AdminServiceModerationRequest,
    PaginatedServiceListResponse,
    ServiceDetailOut,
)
from app.services.auth_email_service import AuthEmailService
from app.services.booking_service import BookingService
from app.services.business_service import BusinessService
from app.services.dashboard_service import DashboardService
from app.services.email_service import EmailService
from app.services.email_templates import render_notification_email, render_welcome_email
from app.services.review_service import ReviewService
from app.services.service_management_service import ServiceManagementService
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


def get_business_service() -> BusinessService:
    """Dependency provider for admin business verification service."""
    return BusinessService()


def get_service_management_service() -> ServiceManagementService:
    """Dependency provider for admin service moderation oversight."""
    return ServiceManagementService()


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


@router.get(
    "/businesses",
    response_model=APIResponse[AdminBusinessListResponse],
    summary="List Business Applications for Admin Verification",
)
async def list_admin_business_applications(
    request: Request,
    status_filter: str | None = Query(default=None, alias="status"),
    q: str | None = Query(default=None),
    district_id: str | None = Query(default=None),
    category_slug: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=50),
    _: None = Depends(admin_rate_limiter.check),
    _current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    business_service: BusinessService = Depends(get_business_service),
) -> APIResponse[AdminBusinessListResponse]:
    """List, search, and filter business applications (MFA-protected admin only)."""
    data = business_service.admin_list_applications(
        status_filter=status_filter,
        q=q,
        district_id=district_id,
        category_slug=category_slug,
        page=page,
        page_size=page_size,
    )
    return success_response(
        request=request,
        data=data,
        message="Business applications retrieved.",
    )


@router.get(
    "/businesses/{business_id}",
    response_model=APIResponse[AdminBusinessDetail],
    summary="Inspect Business Application & Verification History",
)
async def get_admin_business_detail(
    request: Request,
    business_id: str,
    _: None = Depends(admin_rate_limiter.check),
    _current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    business_service: BusinessService = Depends(get_business_service),
) -> APIResponse[AdminBusinessDetail]:
    """Return full business application, documents, versions, and admin notes."""
    detail = business_service.admin_get_detail(business_id)
    return success_response(
        request=request,
        data=detail,
        message="Business application inspection loaded.",
    )


@router.post(
    "/businesses/{business_id}/documents/{document_id}/decision",
    response_model=APIResponse[AdminBusinessDetail],
    summary="Approve or Reject an Individual Business Verification Document",
)
async def decide_business_document(
    request: Request,
    business_id: str,
    document_id: str,
    payload: AdminDocumentDecisionRequest,
    _: None = Depends(admin_rate_limiter.check),
    current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    business_service: BusinessService = Depends(get_business_service),
) -> APIResponse[AdminBusinessDetail]:
    detail = business_service.admin_decide_document(
        admin=current_admin,
        business_id=business_id,
        document_id=document_id,
        payload=payload,
        request_id=getattr(request.state, "request_id", None),
    )
    return success_response(
        request=request,
        data=detail,
        message=f"Document marked as {payload.decision}.",
    )


@router.post(
    "/businesses/{business_id}/categories/{category_id}/decision",
    response_model=APIResponse[AdminBusinessDetail],
    summary="Approve, Reject, Request Correction or Suspend a Specific Category",
)
async def decide_business_category(
    request: Request,
    business_id: str,
    category_id: str,
    payload: AdminCategoryDecisionRequest,
    _: None = Depends(admin_rate_limiter.check),
    current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    business_service: BusinessService = Depends(get_business_service),
) -> APIResponse[AdminBusinessDetail]:
    detail = business_service.admin_decide_category(
        admin=current_admin,
        business_id=business_id,
        category_id=category_id,
        payload=payload,
        request_id=getattr(request.state, "request_id", None),
    )
    return success_response(
        request=request,
        data=detail,
        message=f"Category status updated to {payload.decision}.",
    )


@router.post(
    "/businesses/{business_id}/decision",
    response_model=APIResponse[AdminBusinessDetail],
    summary="Execute Controlled Business Application Verification Transition",
)
async def transition_business_application(
    request: Request,
    business_id: str,
    payload: AdminBusinessDecisionRequest,
    background_tasks: BackgroundTasks,
    _: None = Depends(admin_rate_limiter.check),
    current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    business_service: BusinessService = Depends(get_business_service),
) -> APIResponse[AdminBusinessDetail]:
    detail = business_service.admin_transition_business(
        admin=current_admin,
        business_id=business_id,
        payload=payload,
        request_id=getattr(request.state, "request_id", None),
        background_tasks=background_tasks,
    )
    return success_response(
        request=request,
        data=detail,
        message=f"Business application transition '{payload.action}' recorded.",
    )


def get_dashboard_service() -> DashboardService:
    """Dependency provider for Phase 6 dashboard service."""
    return DashboardService()


@router.get(
    "/overview",
    response_model=APIResponse[AdminOverviewResponse],
    summary="Get Administrator Overview Aggregate Metrics",
)
async def get_admin_overview(
    request: Request,
    _: None = Depends(admin_rate_limiter.check),
    _current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    dashboard_service: DashboardService = Depends(get_dashboard_service),
) -> APIResponse[AdminOverviewResponse]:
    data = dashboard_service.get_admin_overview()
    return success_response(
        request=request,
        data=data,
        message="Administrator overview statistics loaded.",
    )


@router.get(
    "/tourists",
    response_model=APIResponse[PaginatedAdminTouristResponse],
    summary="List Registered Tourists for Admin Oversight",
)
async def list_admin_tourists(
    request: Request,
    q: str | None = Query(default=None),
    account_status: str | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=15, ge=1, le=50),
    _: None = Depends(admin_rate_limiter.check),
    _current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    dashboard_service: DashboardService = Depends(get_dashboard_service),
) -> APIResponse[PaginatedAdminTouristResponse]:
    data = dashboard_service.admin_list_tourists(
        q=q, account_status=account_status, page=page, page_size=page_size
    )
    return success_response(
        request=request,
        data=data,
        message="Tourist directory retrieved.",
    )


@router.patch(
    "/tourists/{user_id}/status",
    response_model=APIResponse[AdminTouristListItem],
    summary="Restrict or Restore a Tourist Account with Audit Trail",
)
async def update_admin_tourist_status(
    request: Request,
    user_id: str,
    payload: AdminTouristStatusUpdateRequest,
    _: None = Depends(admin_rate_limiter.check),
    current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    dashboard_service: DashboardService = Depends(get_dashboard_service),
) -> APIResponse[AdminTouristListItem]:
    data = dashboard_service.admin_update_tourist_status(
        admin=current_admin,
        user_id=user_id,
        payload=payload,
        request_id=getattr(request.state, "request_id", None),
    )
    return success_response(
        request=request,
        data=data,
        message=f"Tourist account status updated to '{payload.account_status}'.",
    )


@router.get(
    "/catalog/destinations",
    response_model=APIResponse[PaginatedAdminDestinationResponse],
    summary="List Karnataka Destinations for Admin Catalog Management",
)
async def list_admin_catalog_destinations(
    request: Request,
    q: str | None = Query(default=None),
    district_id: str | None = Query(default=None),
    publication_status: str | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
    _: None = Depends(admin_rate_limiter.check),
    _current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    dashboard_service: DashboardService = Depends(get_dashboard_service),
) -> APIResponse[PaginatedAdminDestinationResponse]:
    data = dashboard_service.admin_list_destinations(
        q=q,
        district_id=district_id,
        publication_status=publication_status,
        page=page,
        page_size=page_size,
    )
    return success_response(request=request, data=data, message="Destinations catalog loaded.")


@router.post(
    "/catalog/destinations",
    response_model=APIResponse[AdminDestinationItem],
    status_code=status.HTTP_201_CREATED,
    summary="Create Karnataka Destination in Catalog",
)
async def create_admin_catalog_destination(
    request: Request,
    payload: AdminDestinationCreateRequest,
    _: None = Depends(admin_rate_limiter.check),
    current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    dashboard_service: DashboardService = Depends(get_dashboard_service),
) -> APIResponse[AdminDestinationItem]:
    data = dashboard_service.admin_create_destination(
        admin=current_admin,
        payload=payload,
        request_id=getattr(request.state, "request_id", None),
    )
    return success_response(request=request, data=data, message="Destination created.")


@router.patch(
    "/catalog/destinations/{destination_id}",
    response_model=APIResponse[AdminDestinationItem],
    summary="Update, Publish, Archive, or Feature a Karnataka Destination",
)
async def update_admin_catalog_destination(
    request: Request,
    destination_id: str,
    payload: AdminDestinationUpdateRequest,
    _: None = Depends(admin_rate_limiter.check),
    current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    dashboard_service: DashboardService = Depends(get_dashboard_service),
) -> APIResponse[AdminDestinationItem]:
    data = dashboard_service.admin_update_destination(
        admin=current_admin,
        destination_id=destination_id,
        payload=payload,
        request_id=getattr(request.state, "request_id", None),
    )
    return success_response(request=request, data=data, message="Destination updated.")


@router.get(
    "/catalog/attractions",
    response_model=APIResponse[PaginatedAdminAttractionResponse],
    summary="List Karnataka Tourist Attractions for Admin Catalog Management",
)
async def list_admin_catalog_attractions(
    request: Request,
    q: str | None = Query(default=None),
    destination_id: str | None = Query(default=None),
    district_id: str | None = Query(default=None),
    publication_status: str | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
    _: None = Depends(admin_rate_limiter.check),
    _current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    dashboard_service: DashboardService = Depends(get_dashboard_service),
) -> APIResponse[PaginatedAdminAttractionResponse]:
    data = dashboard_service.admin_list_attractions(
        q=q,
        destination_id=destination_id,
        district_id=district_id,
        publication_status=publication_status,
        page=page,
        page_size=page_size,
    )
    return success_response(request=request, data=data, message="Attractions catalog loaded.")


@router.post(
    "/catalog/attractions",
    response_model=APIResponse[AdminAttractionItem],
    status_code=status.HTTP_201_CREATED,
    summary="Create Karnataka Tourist Attraction in Catalog",
)
async def create_admin_catalog_attraction(
    request: Request,
    payload: AdminAttractionCreateRequest,
    _: None = Depends(admin_rate_limiter.check),
    current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    dashboard_service: DashboardService = Depends(get_dashboard_service),
) -> APIResponse[AdminAttractionItem]:
    data = dashboard_service.admin_create_attraction(
        admin=current_admin,
        payload=payload,
        request_id=getattr(request.state, "request_id", None),
    )
    return success_response(request=request, data=data, message="Attraction created.")


@router.patch(
    "/catalog/attractions/{attraction_id}",
    response_model=APIResponse[AdminAttractionItem],
    summary="Update, Publish, Archive, or Feature a Karnataka Tourist Attraction",
)
async def update_admin_catalog_attraction(
    request: Request,
    attraction_id: str,
    payload: AdminAttractionUpdateRequest,
    _: None = Depends(admin_rate_limiter.check),
    current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    dashboard_service: DashboardService = Depends(get_dashboard_service),
) -> APIResponse[AdminAttractionItem]:
    data = dashboard_service.admin_update_attraction(
        admin=current_admin,
        attraction_id=attraction_id,
        payload=payload,
        request_id=getattr(request.state, "request_id", None),
    )
    return success_response(request=request, data=data, message="Attraction updated.")


@router.get(
    "/catalog/categories",
    response_model=APIResponse[list[AdminCategoryItem]],
    summary="List All Tourism Categories for Admin Catalog Management",
)
async def list_admin_catalog_categories(
    request: Request,
    _: None = Depends(admin_rate_limiter.check),
    _current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    dashboard_service: DashboardService = Depends(get_dashboard_service),
) -> APIResponse[list[AdminCategoryItem]]:
    data = dashboard_service.admin_list_categories()
    return success_response(request=request, data=data, message="Tourism categories loaded.")


@router.patch(
    "/catalog/categories/{category_id}",
    response_model=APIResponse[AdminCategoryItem],
    summary="Activate, Deactivate, or Update a Tourism Category",
)
async def update_admin_catalog_category(
    request: Request,
    category_id: str,
    payload: AdminCategoryUpdateRequest,
    _: None = Depends(admin_rate_limiter.check),
    current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    dashboard_service: DashboardService = Depends(get_dashboard_service),
) -> APIResponse[AdminCategoryItem]:
    data = dashboard_service.admin_update_category(
        admin=current_admin,
        category_id=category_id,
        payload=payload,
        request_id=getattr(request.state, "request_id", None),
    )
    return success_response(request=request, data=data, message="Category updated.")


@router.get(
    "/reports",
    response_model=APIResponse[AdminReportResponse],
    summary="Generate Platform Activity & Directory Reports",
)
async def get_admin_report(
    request: Request,
    report_type: AdminReportType = Query(default="verification_status"),
    start_date: str | None = Query(default=None),
    end_date: str | None = Query(default=None),
    _: None = Depends(admin_rate_limiter.check),
    _current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    dashboard_service: DashboardService = Depends(get_dashboard_service),
) -> APIResponse[AdminReportResponse]:
    data = dashboard_service.admin_generate_report(
        report_type=report_type,
        start_date=start_date,
        end_date=end_date,
    )
    return success_response(request=request, data=data, message="Report generated.")


@router.get(
    "/reports/export",
    summary="Export Platform Activity Report as CSV",
)
async def export_admin_report_csv(
    report_type: AdminReportType = Query(default="verification_status"),
    start_date: str | None = Query(default=None),
    end_date: str | None = Query(default=None),
    _: None = Depends(admin_rate_limiter.check),
    _current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    dashboard_service: DashboardService = Depends(get_dashboard_service),
) -> Response:
    report = dashboard_service.admin_generate_report(
        report_type=report_type,
        start_date=start_date,
        end_date=end_date,
    )
    csv_text = dashboard_service.render_report_csv(report)
    filename = f"oorunodi-{report_type}.csv"
    return Response(
        content=csv_text,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get(
    "/audit-logs",
    response_model=APIResponse[PaginatedAdminAuditLogResponse],
    summary="List Administrative & Security Audit Logs",
)
async def list_admin_audit_logs(
    request: Request,
    event_type: str | None = Query(default=None),
    resource_type: str | None = Query(default=None),
    q: str | None = Query(default=None),
    start_date: str | None = Query(default=None),
    end_date: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
    _: None = Depends(admin_rate_limiter.check),
    _current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    dashboard_service: DashboardService = Depends(get_dashboard_service),
) -> APIResponse[PaginatedAdminAuditLogResponse]:
    data = dashboard_service.admin_list_audit_logs(
        event_type=event_type,
        resource_type=resource_type,
        q=q,
        start_date=start_date,
        end_date=end_date,
        page=page,
        page_size=page_size,
    )
    return success_response(request=request, data=data, message="Audit logs retrieved.")


@router.get(
    "/services",
    response_model=APIResponse[PaginatedServiceListResponse],
    summary="List All Services Across Businesses for Admin Oversight",
)
async def list_admin_services(
    request: Request,
    business_id: str | None = Query(default=None),
    category_slug: str | None = Query(default=None),
    publication_status: str | None = Query(default=None, alias="status"),
    q: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=50),
    _: None = Depends(admin_rate_limiter.check),
    _current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    service_mgr: ServiceManagementService = Depends(get_service_management_service),
) -> APIResponse[PaginatedServiceListResponse]:
    data = service_mgr.admin_list_services(
        business_id=business_id,
        category_slug=category_slug,
        publication_status=publication_status,
        q=q,
        page=page,
        page_size=page_size,
    )
    return success_response(
        request=request,
        data=data,
        message="Services catalog retrieved for moderation.",
    )


@router.get(
    "/services/{service_id}",
    response_model=APIResponse[ServiceDetailOut],
    summary="Inspect Service Details, Pricing, Availability & Moderation Logs",
)
async def get_admin_service_detail(
    request: Request,
    service_id: str,
    _: None = Depends(admin_rate_limiter.check),
    _current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    service_mgr: ServiceManagementService = Depends(get_service_management_service),
) -> APIResponse[ServiceDetailOut]:
    detail = service_mgr.admin_get_service(service_id)
    return success_response(
        request=request,
        data=detail,
        message="Service inspection loaded.",
    )


@router.post(
    "/services/{service_id}/moderate",
    response_model=APIResponse[ServiceDetailOut],
    summary="Unpublish, Archive or Restore a Service with Audit Trail",
)
async def moderate_admin_service(
    request: Request,
    service_id: str,
    payload: AdminServiceModerationRequest,
    _: None = Depends(admin_rate_limiter.check),
    current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    service_mgr: ServiceManagementService = Depends(get_service_management_service),
) -> APIResponse[ServiceDetailOut]:
    detail = service_mgr.admin_moderate_service(
        admin=current_admin,
        service_id=service_id,
        payload=payload,
        request_id=getattr(request.state, "request_id", None),
    )
    return success_response(
        request=request,
        data=detail,
        message=f"Service moderation '{payload.action}' recorded.",
    )


# ---------------------------------------------------------------------------
# Phase 7: Administrator Finance, Commissions, Refunds, Reconciliation & Settlements
# ---------------------------------------------------------------------------


@router.get(
    "/finance/overview",
    response_model=APIResponse[AdminFinanceOverviewResponse],
    summary="Get Administrator Financial Overview, Payments, Commissions & Simulated Settlements",
)
async def get_admin_finance_overview(
    request: Request,
    start_date: str | None = Query(default=None),
    end_date: str | None = Query(default=None),
    _: None = Depends(admin_rate_limiter.check),
    _current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    booking_service: BookingService = Depends(get_booking_service),
) -> APIResponse[AdminFinanceOverviewResponse]:
    data = booking_service.get_admin_finance_overview(
        start_date=start_date,
        end_date=end_date,
    )
    return success_response(
        request=request,
        data=data,
        message="Financial overview loaded.",
    )


@router.get(
    "/finance/bookings",
    response_model=APIResponse[PaginatedBookingListResponse],
    summary="List All Platform Bookings for Admin Finance Oversight",
)
async def list_admin_all_bookings(
    request: Request,
    status_filter: str | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=15, ge=1, le=50),
    _: None = Depends(admin_rate_limiter.check),
    _current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    booking_service: BookingService = Depends(get_booking_service),
) -> APIResponse[PaginatedBookingListResponse]:
    rows = booking_service.repo.list_bookings_raw()
    rows = [booking_service._expire_booking_if_needed(r) for r in rows]
    data = booking_service._paginate_and_hydrate(
        rows=rows, status_filter=status_filter, page=page, page_size=page_size
    )
    return success_response(request=request, data=data, message="Platform bookings loaded.")


@router.post(
    "/finance/commissions",
    response_model=APIResponse[CommissionSettingOut],
    summary="Update Global, Category, or Business Commission Rate",
)
async def upsert_admin_commission(
    request: Request,
    payload: CommissionSettingUpsertRequest,
    _: None = Depends(admin_rate_limiter.check),
    current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    booking_service: BookingService = Depends(get_booking_service),
) -> APIResponse[CommissionSettingOut]:
    data = booking_service.admin_upsert_commission(
        admin=current_admin,
        payload=payload,
        request_id=getattr(request.state, "request_id", None),
    )
    return success_response(
        request=request,
        data=data,
        message="Commission rule updated for future bookings.",
    )


@router.post(
    "/finance/settlements/{settlement_id}/complete",
    response_model=APIResponse[SimulatedSettlementOut],
    summary="Complete Eligible Simulated Settlement (Test Mode Ledger Only)",
)
async def complete_admin_simulated_settlement(
    request: Request,
    settlement_id: str,
    payload: SimulatedSettlementActionRequest,
    _: None = Depends(admin_rate_limiter.check),
    current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    booking_service: BookingService = Depends(get_booking_service),
) -> APIResponse[SimulatedSettlementOut]:
    data = booking_service.admin_complete_simulated_settlement(
        admin=current_admin,
        settlement_id=settlement_id,
        payload=payload,
        request_id=getattr(request.state, "request_id", None),
    )
    return success_response(
        request=request,
        data=data,
        message="Simulated settlement completed in test ledger.",
    )


@router.post(
    "/finance/bookings/{booking_id}/refund",
    response_model=APIResponse[BookingDetailOut],
    summary="Process Authorized Cashfree Sandbox Refund",
)
async def issue_admin_booking_refund(
    request: Request,
    booking_id: str,
    payload: AdminRefundRequest,
    background_tasks: BackgroundTasks,
    _: None = Depends(admin_rate_limiter.check),
    current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    booking_service: BookingService = Depends(get_booking_service),
) -> APIResponse[BookingDetailOut]:
    detail = booking_service.admin_refund_booking(
        admin=current_admin,
        booking_id=booking_id,
        payload=payload,
        background_tasks=background_tasks,
        request_id=getattr(request.state, "request_id", None),
    )
    return success_response(
        request=request,
        data=detail,
        message="Cashfree Sandbox refund processed.",
    )


@router.post(
    "/finance/reconcile",
    response_model=APIResponse[dict[str, int]],
    summary="Reconcile Pending Cashfree Orders & Expire Overdue Unpaid Holds",
)
async def reconcile_admin_payments(
    request: Request,
    _: None = Depends(admin_rate_limiter.check),
    current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    booking_service: BookingService = Depends(get_booking_service),
) -> APIResponse[dict[str, int]]:
    result = booking_service.admin_reconcile_pending_payments(
        admin=current_admin,
        request_id=getattr(request.state, "request_id", None),
    )
    return success_response(
        request=request,
        data=result,
        message="Pending payments and overdue holds reconciled.",
    )


@router.get(
    "/finance/export.csv",
    summary="Export Financial Settlements Report as CSV",
)
async def export_admin_finance_csv(
    start_date: str | None = Query(default=None),
    end_date: str | None = Query(default=None),
    _: None = Depends(admin_rate_limiter.check),
    _current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    booking_service: BookingService = Depends(get_booking_service),
) -> Response:
    ov = booking_service.get_admin_finance_overview(start_date=start_date, end_date=end_date)
    csv_text = booking_service.export_financial_csv(settlements=ov.settlements)
    return Response(
        content=csv_text,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="oorunodi-finance-report.csv"'},
    )


@router.get(
    "/finance/export.pdf",
    summary="Export Financial Settlements Report as PDF",
)
async def export_admin_finance_pdf(
    start_date: str | None = Query(default=None),
    end_date: str | None = Query(default=None),
    _: None = Depends(admin_rate_limiter.check),
    _current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    booking_service: BookingService = Depends(get_booking_service),
) -> Response:
    pdf_bytes = booking_service.export_admin_finance_pdf(
        start_date=start_date, end_date=end_date
    )
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": 'attachment; filename="oorunodi-finance-report.pdf"'},
    )


class AdminCoordinateVerificationRequest(BaseModel):
    """Coordinate update & verification payload for destinations or business locations."""

    latitude: float | None = Field(default=None, ge=-90.0, le=90.0)
    longitude: float | None = Field(default=None, ge=-180.0, le=180.0)
    location_verified: bool = True


# ---------------------------------------------------------------------------
# Phase 8: Review Moderation, AI Monitoring & Map Coordinate Verification
# ---------------------------------------------------------------------------


@router.get(
    "/reviews",
    response_model=APIResponse[PaginatedReviewsResponse],
    summary="List All Platform Reviews for Moderation",
)
async def list_admin_reviews(
    request: Request,
    moderation_status: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
    _: None = Depends(admin_rate_limiter.check),
    _current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    review_service: ReviewService = Depends(get_review_service),
) -> APIResponse[PaginatedReviewsResponse]:
    result = review_service.list_admin_reviews(
        moderation_status=moderation_status,
        page=page,
        page_size=page_size,
    )
    return success_response(
        request=request,
        data=result,
        message="Reviews retrieved successfully.",
    )


@router.post(
    "/reviews/{review_id}/moderate",
    response_model=APIResponse[ReviewOut],
    summary="Moderate or Restore a Verified Review",
)
async def moderate_admin_review(
    request: Request,
    review_id: str,
    payload: AdminReviewModerateRequest,
    _: None = Depends(admin_rate_limiter.check),
    current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    review_service: ReviewService = Depends(get_review_service),
    audit_repo: AuditRepository = Depends(get_audit_repository),
) -> APIResponse[ReviewOut]:
    updated = review_service.moderate_review(
        admin_user_id=current_admin.user_id,
        review_id=review_id,
        payload=payload,
    )
    audit_repo.record_event(
        actor_user_id=current_admin.user_id,
        actor_role=",".join(current_admin.roles),
        event_type="admin_review_moderated",
        resource_type="reviews",
        resource_id=review_id,
        request_id=getattr(request.state, "request_id", None),
        metadata={"moderation_status": payload.moderation_status},
    )
    return success_response(
        request=request,
        data=updated,
        message="Review moderation decision applied.",
    )


@router.get(
    "/reviews/moderation-history",
    response_model=APIResponse[list[ReviewModerationHistoryOut]],
    summary="List Review Moderation History",
)
async def list_admin_review_moderation_history(
    request: Request,
    review_id: str | None = Query(default=None),
    _: None = Depends(admin_rate_limiter.check),
    _current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    review_service: ReviewService = Depends(get_review_service),
) -> APIResponse[list[ReviewModerationHistoryOut]]:
    history = review_service.list_moderation_history(review_id=review_id)
    return success_response(
        request=request,
        data=history,
        message="Review moderation history retrieved successfully.",
    )


@router.patch(
    "/catalog/destinations/{destination_id}/coordinates",
    response_model=APIResponse[dict[str, object]],
    summary="Update and Verify Destination Coordinates for Map Rendering",
)
async def verify_destination_coordinates(
    request: Request,
    destination_id: str,
    payload: AdminCoordinateVerificationRequest,
    _: None = Depends(admin_rate_limiter.check),
    current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    audit_repo: AuditRepository = Depends(get_audit_repository),
) -> APIResponse[dict[str, object]]:
    client = get_service_supabase_client()
    patch: dict[str, object] = {"location_verified": payload.location_verified}
    if payload.latitude is not None:
        patch["latitude"] = payload.latitude
    if payload.longitude is not None:
        patch["longitude"] = payload.longitude
    if payload.location_verified:
        patch["location_verified_by"] = current_admin.user_id
        patch["location_verified_at"] = datetime.now(timezone.utc).isoformat()
    else:
        patch["location_verified_by"] = None
        patch["location_verified_at"] = None

    rows = (
        client.table("destinations")
        .update(patch)
        .eq("id", destination_id)
        .is_("deleted_at", "null")
        .execute()
        .data
        or []
    )
    if not rows:
        raise AppException(
            message="Destination not found.",
            code="DESTINATION_NOT_FOUND",
            status_code=status.HTTP_404_NOT_FOUND,
        )
    invalidate_public_cache()
    audit_repo.record_event(
        actor_user_id=current_admin.user_id,
        actor_role=",".join(current_admin.roles),
        event_type="admin_destination_location_verified",
        resource_type="destinations",
        resource_id=destination_id,
        request_id=getattr(request.state, "request_id", None),
        metadata={"location_verified": payload.location_verified},
    )
    return success_response(
        request=request,
        data=dict(rows[0]),
        message="Destination map coordinates updated.",
    )


@router.patch(
    "/businesses/{business_id}/location-verification",
    response_model=APIResponse[dict[str, object]],
    summary="Update and Verify Business Primary Address Coordinates",
)
async def verify_business_coordinates(
    request: Request,
    business_id: str,
    payload: AdminCoordinateVerificationRequest,
    _: None = Depends(admin_rate_limiter.check),
    current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    audit_repo: AuditRepository = Depends(get_audit_repository),
) -> APIResponse[dict[str, object]]:
    client = get_service_supabase_client()
    addr_rows = (
        client.table("business_addresses")
        .select("id")
        .eq("business_id", business_id)
        .order("is_primary", desc=True)
        .limit(1)
        .execute()
        .data
        or []
    )
    if not addr_rows:
        raise AppException(
            message="Primary business address not found for coordinate verification.",
            code="BUSINESS_ADDRESS_NOT_FOUND",
            status_code=status.HTTP_404_NOT_FOUND,
        )
    patch: dict[str, object] = {"location_verified": payload.location_verified}
    if payload.latitude is not None:
        patch["latitude"] = payload.latitude
    if payload.longitude is not None:
        patch["longitude"] = payload.longitude
    if payload.location_verified:
        patch["location_verified_by"] = current_admin.user_id
        patch["location_verified_at"] = datetime.now(timezone.utc).isoformat()
    else:
        patch["location_verified_by"] = None
        patch["location_verified_at"] = None

    updated = (
        client.table("business_addresses")
        .update(patch)
        .eq("id", str(addr_rows[0]["id"]))
        .execute()
        .data
        or []
    )
    invalidate_public_cache()
    audit_repo.record_event(
        actor_user_id=current_admin.user_id,
        actor_role=",".join(current_admin.roles),
        event_type="admin_business_location_verified",
        resource_type="business_addresses",
        resource_id=str(addr_rows[0]["id"]),
        request_id=getattr(request.state, "request_id", None),
        metadata={"business_id": business_id, "location_verified": payload.location_verified},
    )
    return success_response(
        request=request,
        data=dict(updated[0]) if updated else {"business_id": business_id, **patch},
        message="Business map coordinates updated.",
    )
