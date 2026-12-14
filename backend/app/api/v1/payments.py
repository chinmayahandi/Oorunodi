"""Cashfree Sandbox payment order creation, server verification, webhook & history endpoints."""

import json
from typing import Any

from fastapi import APIRouter, BackgroundTasks, Depends, Header, Request

from app.api.v1.bookings import get_booking_service
from app.core.exceptions import AppException
from app.core.permissions import AuthenticatedUser, require_roles
from app.core.rate_limit import auth_rate_limiter
from app.schemas.booking import (
    BookingDetailOut,
    BookingPaymentSummaryOut,
    CashfreeOrderCreateResponse,
    VerifyPaymentRequest,
)
from app.schemas.response import APIResponse
from app.services.booking_service import BookingService
from app.utils.response import success_response

router = APIRouter(prefix="/payments", tags=["Payments"])


@router.post(
    "/cashfree/orders/{booking_id}",
    response_model=APIResponse[CashfreeOrderCreateResponse],
    summary="Create Cashfree Sandbox Order for Accepted Booking",
)
async def create_cashfree_order(
    request: Request,
    booking_id: str,
    _: None = Depends(auth_rate_limiter.check),
    current_tourist: AuthenticatedUser = Depends(require_roles("tourist")),
    booking_service: BookingService = Depends(get_booking_service),
) -> APIResponse[CashfreeOrderCreateResponse]:
    data = booking_service.create_cashfree_order_for_booking(
        tourist=current_tourist,
        booking_id=booking_id,
        request_id=getattr(request.state, "request_id", None),
    )
    return success_response(
        request=request,
        data=data,
        message="Cashfree Sandbox payment session created.",
    )


@router.post(
    "/cashfree/verify",
    response_model=APIResponse[BookingDetailOut],
    summary="Server-Side Verify Cashfree Payment Status and Confirm Booking",
)
async def verify_cashfree_payment(
    request: Request,
    payload: VerifyPaymentRequest,
    background_tasks: BackgroundTasks,
    _: None = Depends(auth_rate_limiter.check),
    current_tourist: AuthenticatedUser = Depends(require_roles("tourist")),
    booking_service: BookingService = Depends(get_booking_service),
) -> APIResponse[BookingDetailOut]:
    detail = booking_service.verify_cashfree_order(
        order_id=payload.order_id,
        requester=current_tourist,
        background_tasks=background_tasks,
        request_id=getattr(request.state, "request_id", None),
    )
    return success_response(
        request=request,
        data=detail,
        message="Payment status verified with Cashfree.",
    )


@router.post(
    "/cashfree/webhook",
    summary="Cashfree Webhook Receiver (HMAC Signature Verified)",
)
async def receive_cashfree_webhook(
    request: Request,
    background_tasks: BackgroundTasks,
    x_webhook_signature: str | None = Header(default=None),
    x_webhook_timestamp: str | None = Header(default=None),
    booking_service: BookingService = Depends(get_booking_service),
) -> dict[str, str]:
    raw_body = await request.body()
    try:
        payload_json: dict[str, Any] = json.loads(raw_body.decode("utf-8"))
    except Exception as exc:
        raise AppException(
            message="Invalid JSON webhook body.",
            code="INVALID_WEBHOOK_JSON",
            status_code=400,
        ) from exc

    return booking_service.handle_cashfree_webhook(
        raw_body=raw_body,
        signature=x_webhook_signature,
        timestamp=x_webhook_timestamp,
        payload_json=payload_json,
        background_tasks=background_tasks,
    )


@router.get(
    "/my-history",
    response_model=APIResponse[list[BookingPaymentSummaryOut]],
    summary="List Authenticated Tourist Payment History",
)
async def list_my_payment_history(
    request: Request,
    current_tourist: AuthenticatedUser = Depends(require_roles("tourist")),
    booking_service: BookingService = Depends(get_booking_service),
) -> APIResponse[list[BookingPaymentSummaryOut]]:
    bookings = booking_service.list_tourist_bookings(
        tourist_user_id=current_tourist.user_id,
        page=1,
        page_size=50,
    )
    payments: list[BookingPaymentSummaryOut] = []
    for bk in bookings.items:
        payments.extend(bk.payments)
    payments.sort(key=lambda p: p.created_at, reverse=True)
    return success_response(
        request=request,
        data=payments,
        message="Payment history loaded.",
    )
