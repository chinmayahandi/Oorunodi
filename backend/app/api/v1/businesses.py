"""Business owner account, multi-business registration, draft editing, submission & notifications."""

from fastapi import APIRouter, BackgroundTasks, Depends, Query, Request, Response, status

from app.api.v1.bookings import get_booking_service
from app.api.v1.reviews import get_review_service
from app.core.permissions import AuthenticatedUser, require_roles
from app.core.rate_limit import auth_rate_limiter
from app.repositories.business_repository import BusinessRepository
from app.schemas.booking import (
    BookingDetailOut,
    OwnerAvailabilityOverviewResponse,
    OwnerEarningsSummaryResponse,
    PaginatedBookingListResponse,
    QrVerifyRequest,
)
from app.schemas.business import (
    BusinessDraftCreateRequest,
    BusinessDraftUpdateRequest,
    BusinessOnboardingStatusResponse,
    BusinessOwnerDetail,
    BusinessPublicProfileUpdateRequest,
    BusinessSubmitRequest,
    BusinessSummary,
    CategoryFormConfigSchema,
    OwnerNotificationRecord,
)
from app.schemas.dashboard import BusinessDashboardOverviewResponse
from app.schemas.response import APIResponse
from app.schemas.review import (
    BusinessReviewResponseRequest,
    PaginatedReviewsResponse,
    ReviewOut,
)
from app.services.booking_service import BookingService
from app.services.business_service import BusinessService
from app.services.dashboard_service import DashboardService
from app.services.review_service import ReviewService
from app.utils.response import success_response

router = APIRouter(prefix="/businesses", tags=["Businesses"])


def get_business_repository() -> BusinessRepository:
    """Dependency provider for business repository."""
    return BusinessRepository()


def get_business_service() -> BusinessService:
    """Dependency provider for business application service."""
    return BusinessService()


@router.get(
    "/categories-schema",
    response_model=APIResponse[list[CategoryFormConfigSchema]],
    summary="List Active Categories & Configurable Document Requirements",
)
async def get_category_form_schemas(
    request: Request,
    business_repo: BusinessRepository = Depends(get_business_repository),
) -> APIResponse[list[CategoryFormConfigSchema]]:
    """Return active Karnataka tourism categories and configurable document requirements."""
    rows = business_repo.list_categories_with_requirements()
    return success_response(
        request=request,
        data=[CategoryFormConfigSchema(**r) for r in rows],
        message="Business categories and document requirements retrieved.",
    )


@router.get(
    "/me",
    response_model=APIResponse[list[BusinessSummary]],
    summary="List Owned Businesses",
)
async def get_my_businesses(
    request: Request,
    current_user: AuthenticatedUser = Depends(require_roles("business_owner")),
    business_repo: BusinessRepository = Depends(get_business_repository),
) -> APIResponse[list[BusinessSummary]]:
    """Return businesses owned by the signed-in business owner."""
    rows = business_repo.get_owned_businesses(current_user.user_id)
    items = [BusinessSummary(**row) for row in rows]
    return success_response(request=request, data=items, message="Owned businesses retrieved.")


@router.get(
    "/onboarding-status",
    response_model=APIResponse[BusinessOnboardingStatusResponse],
    summary="Get Business Onboarding & Application Status",
)
async def get_business_onboarding_status(
    request: Request,
    current_user: AuthenticatedUser = Depends(require_roles("business_owner")),
    business_repo: BusinessRepository = Depends(get_business_repository),
) -> APIResponse[BusinessOnboardingStatusResponse]:
    """Return real database business counts, workflow statuses, and unread notifications."""
    rows = business_repo.get_owned_businesses(current_user.user_id)
    businesses = [BusinessSummary(**row) for row in rows]
    unread_count = (
        business_repo.count_unread_notifications(current_user.user_id)
        if hasattr(business_repo, "count_unread_notifications")
        else 0
    )

    approved_count = sum(1 for item in businesses if item.application_status == "approved")
    draft_count = sum(1 for item in businesses if item.application_status == "draft")
    submitted_count = sum(
        1 for item in businesses if item.application_status in ("submitted", "under_review")
    )
    correction_count = sum(
        1 for item in businesses if item.application_status == "correction_required"
    )
    suspended_count = sum(1 for item in businesses if item.application_status == "suspended")

    if approved_count > 0:
        stage = "approved_active"
        onboarding_required = False
        notice = "At least one business is verified and published on OoruNodi."
    elif correction_count > 0:
        stage = "action_required"
        onboarding_required = True
        notice = "Administrator feedback requires updates to your business application."
    elif submitted_count > 0:
        stage = "verification_pending"
        onboarding_required = False
        notice = "Your business application is queued or under administrator review."
    elif businesses:
        stage = "action_required"
        onboarding_required = True
        notice = "Complete and submit your saved business draft for administrator verification."
    else:
        stage = "business_profile_required"
        onboarding_required = True
        notice = (
            "Your business owner account is active. Register your Karnataka tourism business and "
            "submit verification documents for review."
        )

    status_payload = BusinessOnboardingStatusResponse(
        user_id=current_user.user_id,
        account_status=current_user.account_status,
        onboarding_required=onboarding_required,
        onboarding_stage=stage,
        total_owned_businesses=len(businesses),
        approved_businesses=approved_count,
        draft_businesses=draft_count,
        submitted_businesses=submitted_count,
        correction_required_businesses=correction_count,
        suspended_businesses=suspended_count,
        unread_notifications=unread_count,
        businesses=businesses,
        next_phase_notice=notice,
    )
    return success_response(
        request=request,
        data=status_payload,
        message="Business onboarding status verified.",
    )


@router.get(
    "/notifications/me",
    response_model=APIResponse[list[OwnerNotificationRecord]],
    summary="List Owner Verification Notifications",
)
async def list_my_notifications(
    request: Request,
    current_user: AuthenticatedUser = Depends(require_roles("business_owner")),
    business_repo: BusinessRepository = Depends(get_business_repository),
) -> APIResponse[list[OwnerNotificationRecord]]:
    rows = business_repo.list_owner_notifications(current_user.user_id)
    return success_response(
        request=request,
        data=[OwnerNotificationRecord(**r) for r in rows],
        message="Business notifications retrieved.",
    )


@router.post(
    "/notifications/{notification_id}/read",
    response_model=APIResponse[dict[str, bool]],
    summary="Mark Owner Notification Read",
)
async def mark_my_notification_read(
    request: Request,
    notification_id: str,
    current_user: AuthenticatedUser = Depends(require_roles("business_owner")),
    business_repo: BusinessRepository = Depends(get_business_repository),
) -> APIResponse[dict[str, bool]]:
    updated = business_repo.mark_notification_read(
        user_id=current_user.user_id,
        notification_id=notification_id,
    )
    return success_response(
        request=request,
        data={"read": updated},
        message="Notification marked as read.",
    )


@router.post(
    "",
    response_model=APIResponse[BusinessOwnerDetail],
    status_code=status.HTTP_201_CREATED,
    summary="Create Business Registration Draft",
)
async def create_business_draft(
    request: Request,
    payload: BusinessDraftCreateRequest,
    _: None = Depends(auth_rate_limiter.check),
    current_user: AuthenticatedUser = Depends(require_roles("business_owner")),
    service: BusinessService = Depends(get_business_service),
) -> APIResponse[BusinessOwnerDetail]:
    """Create a new business draft with a transaction-safe ON-KA-YYYY-NNNNNN reference."""
    detail = service.create_draft(
        owner=current_user,
        payload=payload,
        request_id=getattr(request.state, "request_id", None),
    )
    return success_response(
        request=request,
        data=detail,
        message="Business draft created.",
    )


def get_business_dashboard_service() -> DashboardService:
    """Dependency provider for Phase 6 owner overview."""
    return DashboardService()


@router.get(
    "/dashboard-overview",
    response_model=APIResponse[BusinessDashboardOverviewResponse],
    summary="Get Consolidated Business Owner Dashboard Overview",
)
async def get_business_dashboard_overview(
    request: Request,
    current_user: AuthenticatedUser = Depends(require_roles("business_owner")),
    dashboard_service: DashboardService = Depends(get_business_dashboard_service),
) -> APIResponse[BusinessDashboardOverviewResponse]:
    """Return real database counts across businesses, services, and notifications."""
    data = dashboard_service.get_business_dashboard_overview(current_user.user_id)
    return success_response(
        request=request,
        data=data,
        message="Business owner dashboard overview loaded.",
    )


@router.get(
    "/bookings/availability",
    response_model=APIResponse[OwnerAvailabilityOverviewResponse],
    summary="Get Partner Booking Calendar & Remaining Availability",
)
async def get_owner_booking_availability(
    request: Request,
    business_id: str | None = Query(default=None),
    current_user: AuthenticatedUser = Depends(require_roles("business_owner")),
    booking_service: BookingService = Depends(get_booking_service),
) -> APIResponse[OwnerAvailabilityOverviewResponse]:
    data = booking_service.get_owner_availability_overview(
        owner_user_id=current_user.user_id,
        business_id=business_id,
    )
    return success_response(
        request=request,
        data=data,
        message="Partner booking calendar and availability loaded.",
    )


@router.get(
    "/bookings",
    response_model=APIResponse[PaginatedBookingListResponse],
    summary="List Partner Instant Confirmed Bookings, Upcoming Customers & History",
)
async def list_owner_bookings(
    request: Request,
    business_id: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=15, ge=1, le=50),
    current_user: AuthenticatedUser = Depends(require_roles("business_owner")),
    booking_service: BookingService = Depends(get_booking_service),
) -> APIResponse[PaginatedBookingListResponse]:
    data = booking_service.list_owner_bookings(
        owner_user_id=current_user.user_id,
        business_id=business_id,
        status_filter=status_filter,
        page=page,
        page_size=page_size,
    )
    return success_response(request=request, data=data, message="Partner bookings loaded.")


@router.post(
    "/qr/verify",
    response_model=APIResponse[BookingDetailOut],
    summary="Verify Tourist Booking QR Token or Manual Reference",
)
async def verify_owner_booking_qr(
    request: Request,
    payload: QrVerifyRequest,
    _: None = Depends(auth_rate_limiter.check),
    current_user: AuthenticatedUser = Depends(require_roles("business_owner")),
    booking_service: BookingService = Depends(get_booking_service),
) -> APIResponse[BookingDetailOut]:
    detail = booking_service.owner_verify_qr_or_ref(
        owner=current_user,
        payload=payload,
        request_id=getattr(request.state, "request_id", None),
    )
    return success_response(
        request=request,
        data=detail,
        message="Booking ticket verified. Service marked In Progress.",
    )


@router.post(
    "/bookings/{booking_id}/complete",
    response_model=APIResponse[BookingDetailOut],
    summary="Mark Booking Service Completed & Unlock Simulated Settlement Eligibility",
)
async def complete_owner_booking(
    request: Request,
    booking_id: str,
    background_tasks: BackgroundTasks,
    _: None = Depends(auth_rate_limiter.check),
    current_user: AuthenticatedUser = Depends(require_roles("business_owner")),
    booking_service: BookingService = Depends(get_booking_service),
) -> APIResponse[BookingDetailOut]:
    detail = booking_service.owner_complete_service(
        owner=current_user,
        booking_id=booking_id,
        background_tasks=background_tasks,
        request_id=getattr(request.state, "request_id", None),
    )
    return success_response(
        request=request,
        data=detail,
        message="Service completed. Simulated settlement marked eligible.",
    )


@router.get(
    "/earnings",
    response_model=APIResponse[OwnerEarningsSummaryResponse],
    summary="Get Partner Earnings, Commission Deductions & Simulated Settlements",
)
async def get_owner_earnings(
    request: Request,
    business_id: str | None = Query(default=None),
    current_user: AuthenticatedUser = Depends(require_roles("business_owner")),
    booking_service: BookingService = Depends(get_booking_service),
) -> APIResponse[OwnerEarningsSummaryResponse]:
    data = booking_service.get_owner_earnings_summary(
        owner_user_id=current_user.user_id,
        business_id=business_id,
    )
    return success_response(
        request=request,
        data=data,
        message="Business earnings and simulated settlements loaded.",
    )


@router.get(
    "/earnings/export.csv",
    summary="Download Partner Earnings & Simulated Settlements CSV",
)
async def export_owner_earnings_csv(
    business_id: str | None = Query(default=None),
    current_user: AuthenticatedUser = Depends(require_roles("business_owner")),
    booking_service: BookingService = Depends(get_booking_service),
) -> Response:
    summary = booking_service.get_owner_earnings_summary(
        owner_user_id=current_user.user_id,
        business_id=business_id,
    )
    csv_text = booking_service.export_financial_csv(settlements=summary.settlements)
    return Response(
        content=csv_text,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="oorunodi-partner-earnings.csv"'},
    )


@router.get(
    "/reviews",
    response_model=APIResponse[PaginatedReviewsResponse],
    summary="List Customer Reviews for Owned Businesses",
)
async def list_owner_reviews(
    request: Request,
    service_id: str | None = Query(default=None),
    rating: int | None = Query(default=None, ge=1, le=5),
    page: int = Query(default=1, ge=1, le=100),
    page_size: int = Query(default=15, ge=1, le=50),
    current_user: AuthenticatedUser = Depends(require_roles("business_owner")),
    review_service: ReviewService = Depends(get_review_service),
) -> APIResponse[PaginatedReviewsResponse]:
    data = review_service.list_owner_reviews(
        owner_user_id=current_user.user_id,
        service_id=service_id,
        rating=rating,
        page=page,
        page_size=page_size,
    )
    return success_response(request=request, data=data, message="Business reviews retrieved.")


@router.post(
    "/reviews/{review_id}/response",
    response_model=APIResponse[ReviewOut],
    summary="Respond to a Customer Review for an Owned Business",
)
async def respond_to_owner_review(
    request: Request,
    review_id: str,
    payload: BusinessReviewResponseRequest,
    _: None = Depends(auth_rate_limiter.check),
    current_user: AuthenticatedUser = Depends(require_roles("business_owner")),
    review_service: ReviewService = Depends(get_review_service),
) -> APIResponse[ReviewOut]:
    updated = review_service.respond_to_owner_review(
        owner_user_id=current_user.user_id,
        review_id=review_id,
        payload=payload,
    )
    return success_response(request=request, data=updated, message="Business response saved.")


@router.get(
    "/{business_id}",
    response_model=APIResponse[BusinessOwnerDetail],
    summary="Get Owned Business Application Detail",
)
async def get_owned_business_detail(
    request: Request,
    business_id: str,
    current_user: AuthenticatedUser = Depends(require_roles("business_owner")),
    service: BusinessService = Depends(get_business_service),
) -> APIResponse[BusinessOwnerDetail]:
    detail = service.get_owned_detail(owner=current_user, business_id=business_id)
    return success_response(
        request=request,
        data=detail,
        message="Business application detail retrieved.",
    )


@router.patch(
    "/{business_id}",
    response_model=APIResponse[BusinessOwnerDetail],
    summary="Update Draft or Correction-Required Business Application",
)
async def update_business_draft(
    request: Request,
    business_id: str,
    payload: BusinessDraftUpdateRequest,
    _: None = Depends(auth_rate_limiter.check),
    current_user: AuthenticatedUser = Depends(require_roles("business_owner")),
    service: BusinessService = Depends(get_business_service),
) -> APIResponse[BusinessOwnerDetail]:
    detail = service.update_draft(
        owner=current_user,
        business_id=business_id,
        payload=payload,
        request_id=getattr(request.state, "request_id", None),
    )
    return success_response(
        request=request,
        data=detail,
        message="Business application updated.",
    )


@router.patch(
    "/{business_id}/profile",
    response_model=APIResponse[BusinessOwnerDetail],
    summary="Update Verified Business Contact Phone, Hours, Description & Address",
)
async def update_business_public_profile(
    request: Request,
    business_id: str,
    payload: BusinessPublicProfileUpdateRequest,
    _: None = Depends(auth_rate_limiter.check),
    current_user: AuthenticatedUser = Depends(require_roles("business_owner")),
    service: BusinessService = Depends(get_business_service),
) -> APIResponse[BusinessOwnerDetail]:
    detail = service.update_public_profile(
        owner=current_user,
        business_id=business_id,
        payload=payload,
        request_id=getattr(request.state, "request_id", None),
    )
    return success_response(
        request=request,
        data=detail,
        message="Business public profile updated and synchronized.",
    )


@router.post(
    "/{business_id}/submit",
    response_model=APIResponse[BusinessOwnerDetail],
    summary="Submit or Resubmit Business Application for Verification",
)
async def submit_business_application(
    request: Request,
    business_id: str,
    payload: BusinessSubmitRequest | None = None,
    _: None = Depends(auth_rate_limiter.check),
    current_user: AuthenticatedUser = Depends(require_roles("business_owner")),
    service: BusinessService = Depends(get_business_service),
) -> APIResponse[BusinessOwnerDetail]:
    detail = service.submit_application(
        owner=current_user,
        business_id=business_id,
        payload=payload or BusinessSubmitRequest(),
        request_id=getattr(request.state, "request_id", None),
    )
    return success_response(
        request=request,
        data=detail,
        message="Business application submitted for administrator verification.",
    )
