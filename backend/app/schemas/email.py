"""Pydantic schemas for Resend transactional email service, testing, and webhooks."""

from typing import Any, Literal

from pydantic import BaseModel, EmailStr, Field

EmailCategory = Literal[
    "auth",
    "welcome",
    "business",
    "bookings",
    "payments",
    "notifications",
    "security",
]

DeliveryStatus = Literal[
    "pending",
    "accepted",
    "delivered",
    "failed",
    "bounced",
    "complained",
]


class EmailSendResult(BaseModel):
    """Standardized outcome from sending or enqueueing a transactional email."""

    event_id: str | None = None
    status: DeliveryStatus
    provider_message_id: str | None = None
    idempotency_key: str
    skipped_duplicate: bool = False
    redacted_error: str | None = None


class ResendDomainSummary(BaseModel):
    """Sanitized status of the configured Resend sending domain."""

    configured: bool
    enabled: bool
    sending_domain: str
    domain_verified: bool | None = None
    domain_status: Literal["not_configured", "disabled", "verified", "pending", "missing", "unreachable"]
    sender_identities: dict[EmailCategory, str]


class AdminTestEmailRequest(BaseModel):
    """MFA-protected administrator test email request payload."""

    recipient_email: EmailStr
    template: Literal["notification", "welcome_tourist", "welcome_business"] = "notification"
    recipient_name: str = Field(default="OoruNodi Member", min_length=2, max_length=100)


class ResendWebhookEvent(BaseModel):
    """Parsed Resend delivery webhook payload."""

    type: str = Field(min_length=3, max_length=100)
    created_at: str | None = None
    data: dict[str, Any] = Field(default_factory=dict)
