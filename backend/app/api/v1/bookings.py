"""Tourist booking quotation, submission, cancellation, voucher & receipt endpoints."""

from fastapi import APIRouter, BackgroundTasks, Depends, Query, Request, Response, status

from app.core.permissions import AuthenticatedUser, get_current_user, require_roles
from app.core.rate_limit import auth_rate_limiter
from app.schemas.booking import (
    BookingCreateRequest,
    BookingDetailOut,
    BookingQuoteRequest,
    BookingQuoteResponse,
    CancelBookingRequest,
    PaginatedBookingListResponse,
    ServiceAvailabilityCalendarResponse,
)
from app.schemas.response import APIResponse
from app.services.booking_service import BookingService
from app.utils.response import success_response

router = APIRouter(prefix="/bookings", tags=["Bookings"])


def get_booking_service() -> BookingService:
    """Dependency provider for Phase 7 BookingService."""
    return BookingService()


@router.get(
    "/availability/{service_id}",
    response_model=APIResponse[ServiceAvailabilityCalendarResponse],
    summary="Get Live Service Dates, Daily INR Pricing, Time Slots & Remaining Availability",
)
async def get_service_availability_calendar(
    request: Request,
    service_id: str,
    start_date: str | None = Query(default=None),
    days: int = Query(default=14, ge=1, le=90),
    pricing_id: str | None = Query(default=None),
    booking_service: BookingService = Depends(get_booking_service),
) -> APIResponse[ServiceAvailabilityCalendarResponse]:
    """Return genuinely available dates, daily INR prices, slots, and max quantities for instant booking."""
    parsed_start = None
    if start_date:
        try:
            from datetime import date as _date_cls
            parsed_start = _date_cls.fromisoformat(start_date.strip())
        except ValueError:
            parsed_start = None
    data = booking_service.get_service_availability_calendar(
        service_id,
        days=days,
        start_date=parsed_start,
        pricing_id=pricing_id,
    )
    return success_response(
        request=request,
        data=data,
        message="Live service availability loaded.",
    )


@router.post(
    "/quote",
    response_model=APIResponse[BookingQuoteResponse],
    summary="Calculate Server-Side Booking Price & Live Availability",
)
async def calculate_booking_quote(
    request: Request,
    payload: BookingQuoteRequest,
    booking_service: BookingService = Depends(get_booking_service),
) -> APIResponse[BookingQuoteResponse]:
    """Compute exact INR pricing, tax, commission preview, and availability without mutating DB."""
    quote, _, _, _, _ = booking_service.calculate_quote(payload, require_available=False)
    return success_response(
        request=request,
        data=quote,
        message="Booking quotation calculated.",
    )


@router.post(
    "",
    response_model=APIResponse[BookingDetailOut],
    status_code=status.HTTP_201_CREATED,
    summary="Submit Tourist Booking Request",
)
async def create_booking_request(
    request: Request,
    payload: BookingCreateRequest,
    background_tasks: BackgroundTasks,
    _: None = Depends(auth_rate_limiter.check),
    current_tourist: AuthenticatedUser = Depends(require_roles("tourist")),
    booking_service: BookingService = Depends(get_booking_service),
) -> APIResponse[BookingDetailOut]:
    detail = booking_service.create_booking(
        tourist=current_tourist,
        payload=payload,
        background_tasks=background_tasks,
        request_id=getattr(request.state, "request_id", None),
    )
    return success_response(
        request=request,
        data=detail,
        message=f"Booking {detail.booking_ref} held for Cashfree Sandbox checkout.",
    )


@router.get(
    "/my",
    response_model=APIResponse[PaginatedBookingListResponse],
    summary="List Authenticated Tourist Bookings",
)
async def list_my_bookings(
    request: Request,
    status_filter: str | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=15, ge=1, le=50),
    current_tourist: AuthenticatedUser = Depends(require_roles("tourist")),
    booking_service: BookingService = Depends(get_booking_service),
) -> APIResponse[PaginatedBookingListResponse]:
    data = booking_service.list_tourist_bookings(
        tourist_user_id=current_tourist.user_id,
        status_filter=status_filter,
        page=page,
        page_size=page_size,
    )
    return success_response(request=request, data=data, message="Tourist bookings loaded.")


@router.get(
    "/{booking_id}",
    response_model=APIResponse[BookingDetailOut],
    summary="Get Booking Detail",
)
async def get_my_booking_detail(
    request: Request,
    booking_id: str,
    current_tourist: AuthenticatedUser = Depends(require_roles("tourist")),
    booking_service: BookingService = Depends(get_booking_service),
) -> APIResponse[BookingDetailOut]:
    detail = booking_service.get_tourist_booking_detail(
        tourist_user_id=current_tourist.user_id,
        booking_id=booking_id,
    )
    return success_response(request=request, data=detail, message="Booking detail retrieved.")


@router.post(
    "/{booking_id}/cancel",
    response_model=APIResponse[BookingDetailOut],
    summary="Cancel Booking (Triggers Cashfree Sandbox Refund if Paid)",
)
async def cancel_booking_endpoint(
    request: Request,
    booking_id: str,
    payload: CancelBookingRequest,
    background_tasks: BackgroundTasks,
    _: None = Depends(auth_rate_limiter.check),
    current_user: AuthenticatedUser = Depends(get_current_user),
    booking_service: BookingService = Depends(get_booking_service),
) -> APIResponse[BookingDetailOut]:
    detail = booking_service.cancel_booking(
        actor=current_user,
        booking_id=booking_id,
        payload=payload,
        background_tasks=background_tasks,
        request_id=getattr(request.state, "request_id", None),
    )
    return success_response(request=request, data=detail, message="Booking cancellation recorded.")


@router.get(
    "/{booking_id}/voucher.pdf",
    summary="Download Confirmed Booking QR Voucher PDF",
)
async def download_booking_voucher_pdf(
    booking_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    booking_service: BookingService = Depends(get_booking_service),
) -> Response:
    booking_ref, pdf_bytes = booking_service.generate_booking_voucher_pdf_bytes(
        user=current_user,
        booking_id=booking_id,
    )
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="oorunodi-voucher-{booking_ref}.pdf"'},
    )


@router.get(
    "/{booking_id}/receipt.pdf",
    summary="Download Test Mode Payment Receipt PDF",
)
async def download_payment_receipt_pdf(
    booking_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    booking_service: BookingService = Depends(get_booking_service),
) -> Response:
    booking_ref, pdf_bytes = booking_service.generate_payment_receipt_pdf_bytes(
        user=current_user,
        booking_id=booking_id,
    )
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="oorunodi-receipt-{booking_ref}.pdf"'},
    )
