"""Resend webhook receiver foundation with Svix HMAC signature verification."""

import json
import logging

from fastapi import APIRouter, Depends, Request, status

from app.core.config import get_settings
from app.core.exceptions import AppException
from app.integrations.resend_client import verify_resend_webhook_signature
from app.repositories.email_repository import EmailRepository
from app.schemas.email import DeliveryStatus, ResendWebhookEvent
from app.schemas.response import APIResponse
from app.utils.response import success_response

router = APIRouter(prefix="/webhooks", tags=["Webhooks"])
logger = logging.getLogger("oorunodi.webhooks.resend")

_RESEND_EVENT_STATUS_MAP: dict[str, DeliveryStatus] = {
    "email.sent": "accepted",
    "email.delivered": "delivered",
    "email.bounced": "bounced",
    "email.complained": "complained",
    "email.delivery_failed": "failed",
}


def get_email_repository() -> EmailRepository:
    """Dependency provider for email delivery tracking persistence."""
    return EmailRepository()


@router.post(
    "/resend",
    response_model=APIResponse[dict[str, str]],
    summary="Receive Resend Delivery Webhook (Prepared)",
    description=(
        "Verifies Svix HMAC webhook signatures and updates email_events / email_delivery_logs "
        "idempotently when RESEND_WEBHOOK_SECRET is configured on an HTTPS backend."
    ),
)
async def handle_resend_webhook(
    request: Request,
    email_repo: EmailRepository = Depends(get_email_repository),
) -> APIResponse[dict[str, str]]:
    """Verify Resend webhook signature and process delivery status updates safely."""
    settings = get_settings()
    if not settings.EMAIL_WEBHOOKS_ENABLED or not settings.RESEND_WEBHOOK_SECRET:
        raise AppException(
            message="Resend webhook receiver is not enabled on this server.",
            code="WEBHOOK_NOT_CONFIGURED",
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    raw_body = await request.body()
    verified = verify_resend_webhook_signature(
        payload_bytes=raw_body,
        svix_id=request.headers.get("svix-id"),
        svix_timestamp=request.headers.get("svix-timestamp"),
        svix_signature=request.headers.get("svix-signature"),
        webhook_secret=settings.RESEND_WEBHOOK_SECRET.get_secret_value(),
    )
    if not verified:
        raise AppException(
            message="Invalid Resend webhook signature.",
            code="INVALID_WEBHOOK_SIGNATURE",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    try:
        parsed_json = json.loads(raw_body.decode("utf-8"))
        event = ResendWebhookEvent.model_validate(parsed_json)
    except Exception as exc:
        raise AppException(
            message="Malformed Resend webhook payload.",
            code="VALIDATION_ERROR",
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        ) from exc

    mapped_status = _RESEND_EVENT_STATUS_MAP.get(event.type)
    if not mapped_status:
        return success_response(
            request=request,
            data={"status": "ignored", "event_type": event.type},
            message="Unhandled Resend event type acknowledged.",
        )

    resend_message_id = str(event.data.get("email_id") or "").strip()
    provider_event_id = str(request.headers.get("svix-id") or "").strip()
    if not resend_message_id or not provider_event_id:
        return success_response(
            request=request,
            data={"status": "skipped", "event_type": event.type},
            message="Webhook acknowledged without email_id.",
        )

    detail = None
    if mapped_status in ("bounced", "failed", "complained"):
        bounce_info = event.data.get("bounce")
        if isinstance(bounce_info, dict):
            detail = str(bounce_info.get("message") or bounce_info.get("type") or mapped_status)
        else:
            detail = str(event.data.get("reason") or mapped_status)

    result = email_repo.apply_webhook_event(
        provider_event_id=provider_event_id,
        resend_message_id=resend_message_id,
        event_type=event.type,
        delivery_status=mapped_status,
        occurred_at=event.created_at,
        redacted_detail=detail,
    )
    return success_response(
        request=request,
        data={"status": result, "event_type": event.type},
        message="Resend webhook event processed.",
    )
