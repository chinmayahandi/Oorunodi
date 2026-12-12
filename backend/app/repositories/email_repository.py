"""Persistent repository for email outbox tracking, idempotency, and delivery logs."""

from datetime import datetime, timedelta, timezone
import logging
from typing import Any, Literal

from supabase import Client

from app.integrations.supabase import get_service_supabase_client
from app.schemas.email import DeliveryStatus, EmailCategory

logger = logging.getLogger("oorunodi.repositories.email")

_SENSITIVE_CONTEXT_TOKENS = (
    "password",
    "token",
    "secret",
    "reset_url",
    "confirmation_url",
    "verification_url",
    "action_url_token",
    "authorization",
)


def sanitize_email_context(context: dict[str, Any] | None) -> dict[str, Any]:
    """Strip credentials, verification links, and tokens before storing audit/email metadata."""
    if not context:
        return {}
    clean: dict[str, Any] = {}
    for key, val in context.items():
        lowered = key.lower()
        if any(tok in lowered for tok in _SENSITIVE_CONTEXT_TOKENS):
            continue
        if isinstance(val, str):
            val_lower = val.lower()
            if "token=" in val_lower or "token_hash=" in val_lower or "access_token=" in val_lower:
                continue
            clean[key] = val[:500]
        elif isinstance(val, (int, float, bool)) or val is None:
            clean[key] = val
    return clean


class EmailRepository:
    """Supabase repository for email_events and email_delivery_logs."""

    def __init__(self, service_client: Client | None = None) -> None:
        self._service_client = service_client

    def _service(self) -> Client:
        return self._service_client or get_service_supabase_client()

    def get_by_idempotency(self, idempotency_reference: str) -> dict[str, Any] | None:
        """Look up an existing email event by its idempotency key."""
        try:
            res = (
                self._service()
                .table("email_events")
                .select(
                    "id, user_id, email_category, template_identifier, sender_address, "
                    "recipient_email, subject, idempotency_reference, resend_message_id, "
                    "delivery_status, attempt_count, max_attempts, next_retry_at, "
                    "template_context, redacted_failure_reason, sent_at, delivered_at"
                )
                .eq("idempotency_reference", idempotency_reference)
                .limit(1)
                .execute()
            )
            rows = res.data or []
            return dict(rows[0]) if rows else None
        except Exception as exc:
            logger.warning("Email event idempotency lookup skipped (%s)", type(exc).__name__)
            return None

    def create_or_get_pending_event(
        self,
        *,
        user_id: str | None,
        email_category: EmailCategory,
        template_identifier: str,
        sender_address: str,
        recipient_email: str,
        subject: str,
        idempotency_reference: str,
        template_context: dict[str, Any] | None = None,
        max_attempts: int = 3,
    ) -> tuple[dict[str, Any] | None, bool]:
        """Insert a pending email event idempotently; returns (row, created_new)."""
        payload = {
            "user_id": user_id,
            "email_category": email_category,
            "template_identifier": template_identifier,
            "sender_address": sender_address,
            "recipient_email": recipient_email,
            "subject": subject[:250],
            "idempotency_reference": idempotency_reference,
            "delivery_status": "pending",
            "attempt_count": 0,
            "max_attempts": max_attempts,
            "template_context": sanitize_email_context(template_context),
        }

        try:
            res = self._service().table("email_events").insert(payload).execute()
            rows = res.data or []
            if rows:
                return dict(rows[0]), True
        except Exception as exc:
            # Handle race condition or existing row on unique idempotency_reference
            after = self.get_by_idempotency(idempotency_reference)
            if after:
                return after, False
            logger.warning("Email event persistence unavailable (%s)", type(exc).__name__)
        return None, False

    def mark_accepted(
        self,
        *,
        event_id: str | None,
        resend_message_id: str | None,
        attempt_count: int,
    ) -> None:
        """Mark email as accepted by Resend (never prematurely as inbox-delivered)."""
        if not event_id:
            return
        now_iso = datetime.now(timezone.utc).isoformat()
        try:
            (
                self._service()
                .table("email_events")
                .update(
                    {
                        "delivery_status": "accepted",
                        "resend_message_id": resend_message_id,
                        "attempt_count": attempt_count,
                        "sent_at": now_iso,
                        "next_retry_at": None,
                        "redacted_failure_reason": None,
                    }
                )
                .eq("id", event_id)
                .execute()
            )
            self.record_delivery_log(
                email_event_id=event_id,
                event_type="provider_accepted",
                delivery_status="accepted",
                attempt_number=attempt_count,
                resend_message_id=resend_message_id,
            )
        except Exception as exc:
            logger.warning("Could not update email_events accepted state (%s)", type(exc).__name__)

    def mark_attempt_failed(
        self,
        *,
        event_id: str | None,
        attempt_count: int,
        max_attempts: int,
        retryable: bool,
        redacted_reason: str,
    ) -> DeliveryStatus:
        """Record a failed attempt; keep pending for retry if retryable and attempts remain."""
        can_retry = retryable and attempt_count < max_attempts
        next_status: DeliveryStatus = "pending" if can_retry else "failed"
        next_retry_at = (
            (datetime.now(timezone.utc) + timedelta(minutes=min(30, 2 ** max(1, attempt_count)))).isoformat()
            if can_retry
            else None
        )
        if not event_id:
            return next_status
        try:
            (
                self._service()
                .table("email_events")
                .update(
                    {
                        "delivery_status": next_status,
                        "attempt_count": attempt_count,
                        "next_retry_at": next_retry_at,
                        "redacted_failure_reason": redacted_reason[:300],
                    }
                )
                .eq("id", event_id)
                .execute()
            )
            self.record_delivery_log(
                email_event_id=event_id,
                event_type="provider_attempt_failed",
                delivery_status=next_status,
                attempt_number=attempt_count,
                redacted_detail=redacted_reason[:300],
            )
        except Exception as exc:
            logger.warning("Could not update email_events failed state (%s)", type(exc).__name__)
        return next_status

    def record_delivery_log(
        self,
        *,
        email_event_id: str,
        event_type: str,
        delivery_status: DeliveryStatus,
        attempt_number: int,
        resend_message_id: str | None = None,
        provider_event_id: str | None = None,
        redacted_detail: str | None = None,
        occurred_at: str | None = None,
    ) -> None:
        """Append a delivery attempt or webhook event row safely."""
        try:
            self._service().table("email_delivery_logs").insert(
                {
                    "email_event_id": email_event_id,
                    "provider": "resend",
                    "resend_message_id": resend_message_id,
                    "provider_event_id": provider_event_id,
                    "event_type": event_type,
                    "delivery_status": delivery_status,
                    "attempt_number": attempt_number,
                    "redacted_failure_info": redacted_detail[:300] if redacted_detail else None,
                    "occurred_at": occurred_at or datetime.now(timezone.utc).isoformat(),
                }
            ).execute()
        except Exception as exc:
            logger.warning("Email delivery log insert skipped (%s)", type(exc).__name__)

    def list_pending_retryable_events(self, limit: int = 20) -> list[dict[str, Any]]:
        """Return due pending email jobs for restart recovery / outbox drain."""
        now_iso = datetime.now(timezone.utc).isoformat()
        try:
            res = (
                self._service()
                .table("email_events")
                .select(
                    "id, user_id, email_category, template_identifier, sender_address, "
                    "recipient_email, subject, idempotency_reference, attempt_count, "
                    "max_attempts, next_retry_at, template_context"
                )
                .eq("delivery_status", "pending")
                .order("created_at", desc=False)
                .limit(limit)
                .execute()
            )
            due: list[dict[str, Any]] = []
            for row in res.data or []:
                retry_at = row.get("next_retry_at")
                if not retry_at or str(retry_at) <= now_iso:
                    due.append(dict(row))
            return due
        except Exception as exc:
            logger.warning("Pending outbox query skipped (%s)", type(exc).__name__)
            return []

    def cancel_pending_test_jobs(self, limit: int = 100) -> int:
        """Cancel only pending synthetic/test email jobs while preserving legitimate user records."""
        try:
            res = (
                self._service()
                .table("email_events")
                .select("id, template_identifier, subject, attempt_count")
                .eq("delivery_status", "pending")
                .limit(limit)
                .execute()
            )
            cancelled = 0
            for row in res.data or []:
                tpl = str(row.get("template_identifier") or "").strip().lower()
                subj = str(row.get("subject") or "").strip().upper()
                if (
                    tpl.startswith("admin_test_")
                    or tpl == "connection_test"
                    or tpl.endswith("_preview")
                    or subj.startswith("[TEST]")
                ):
                    self.mark_attempt_failed(
                        event_id=str(row["id"]),
                        attempt_count=int(row.get("attempt_count") or 0),
                        max_attempts=1,
                        retryable=False,
                        redacted_reason="Cancelled automatic/pending test email job.",
                    )
                    cancelled += 1
            return cancelled
        except Exception as exc:
            logger.warning("Pending test email cleanup skipped (%s)", type(exc).__name__)
            return 0

    def apply_webhook_event(
        self,
        *,
        provider_event_id: str,
        resend_message_id: str,
        event_type: str,
        delivery_status: DeliveryStatus,
        occurred_at: str | None = None,
        redacted_detail: str | None = None,
    ) -> Literal["updated", "duplicate", "unmatched"]:
        """Apply a verified Resend webhook delivery event with duplicate-event protection."""
        client = self._service()
        existing_log = (
            client.table("email_delivery_logs")
            .select("id")
            .eq("provider_event_id", provider_event_id)
            .limit(1)
            .execute()
        )
        if existing_log.data:
            return "duplicate"

        event_res = (
            client.table("email_events")
            .select("id, attempt_count, delivery_status")
            .eq("resend_message_id", resend_message_id)
            .limit(1)
            .execute()
        )
        if not event_res.data:
            return "unmatched"

        event_row = event_res.data[0]
        event_id = str(event_row["id"])
        attempt_count = int(event_row.get("attempt_count") or 1)

        update_fields: dict[str, Any] = {"delivery_status": delivery_status}
        if delivery_status == "delivered":
            update_fields["delivered_at"] = occurred_at or datetime.now(timezone.utc).isoformat()
        if redacted_detail:
            update_fields["redacted_failure_reason"] = redacted_detail[:300]

        client.table("email_events").update(update_fields).eq("id", event_id).execute()
        self.record_delivery_log(
            email_event_id=event_id,
            event_type=event_type,
            delivery_status=delivery_status,
            attempt_number=attempt_count,
            resend_message_id=resend_message_id,
            provider_event_id=provider_event_id,
            redacted_detail=redacted_detail,
            occurred_at=occurred_at,
        )
        return "updated"
