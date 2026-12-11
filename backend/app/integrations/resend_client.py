"""Official Resend SDK integration with timeout handling, bounded retries, and webhook verification."""

import base64
from dataclasses import dataclass
import hashlib
import hmac
import logging
from threading import Lock
import time
from typing import Any

import resend
import resend.exceptions

from app.core.config import Settings, get_settings
from app.schemas.email import ResendDomainSummary

logger = logging.getLogger("oorunodi.integrations.resend")
_RESEND_CLIENT_LOCK = Lock()

_NON_RETRYABLE_ERRORS = (
    resend.exceptions.InvalidApiKeyError,
    resend.exceptions.MissingApiKeyError,
    resend.exceptions.MissingRequiredFieldsError,
    resend.exceptions.NoContentError,
    resend.exceptions.ValidationError,
)


@dataclass(frozen=True)
class ResendDispatchOutcome:
    """Outcome of a single provider send operation (with bounded retries)."""

    accepted: bool
    provider_message_id: str | None = None
    attempt_count: int = 1
    retryable: bool = False
    redacted_error: str | None = None


def redact_provider_error(exc: Exception) -> tuple[str, bool]:
    """Return a safe, secret-free error message and whether the error is retryable."""
    if isinstance(exc, resend.exceptions.InvalidApiKeyError):
        return ("Resend authentication failed. Verify server RESEND_API_KEY.", False)
    if isinstance(exc, resend.exceptions.MissingApiKeyError):
        return ("Resend API key is not configured on the server.", False)
    if isinstance(exc, (resend.exceptions.ValidationError, resend.exceptions.MissingRequiredFieldsError, resend.exceptions.NoContentError)):
        msg = str(getattr(exc, "message", exc) or "Email payload validation failed.")
        return (msg[:200], False)
    if isinstance(exc, resend.exceptions.RateLimitError):
        return ("Resend rate limit reached temporarily.", True)
    if isinstance(exc, resend.exceptions.ApplicationError):
        return ("Resend temporary service error.", True)
    if isinstance(exc, TimeoutError):
        return ("Resend request timed out.", True)

    raw = str(exc).lower()
    if "timeout" in raw or "timed out" in raw:
        return ("Resend request timed out.", True)
    if "401" in raw or "403" in raw or "api key" in raw:
        return ("Resend rejected the server API credentials.", False)
    return ("Email provider delivery error occurred.", True)


class ResendClient:
    """Thin wrapper over the official Resend Python SDK enforcing timeouts and retries."""

    def __init__(self, settings: Settings | None = None) -> None:
        self._settings = settings or get_settings()

    def _configure_sdk(self) -> str:
        if not self._settings.RESEND_API_KEY:
            raise resend.exceptions.MissingApiKeyError(
                message="RESEND_API_KEY is not configured.",
                error_type="missing_api_key",
                code=400,
            )
        api_key = self._settings.RESEND_API_KEY.get_secret_value()
        resend.api_key = api_key
        resend.default_http_client = resend.RequestsClient(
            timeout=int(max(1, round(self._settings.EMAIL_TIMEOUT_SECONDS)))
        )
        return api_key

    def send_email(
        self,
        *,
        from_address: str,
        to_emails: list[str],
        subject: str,
        html: str,
        text: str,
        idempotency_key: str,
        reply_to: str | None = None,
        tags: list[dict[str, str]] | None = None,
    ) -> ResendDispatchOutcome:
        """Send an email via Resend with configurable timeout and bounded exponential retries."""
        if not self._settings.EMAIL_ENABLED:
            return ResendDispatchOutcome(
                accepted=False,
                attempt_count=0,
                retryable=True,
                redacted_error="Email delivery is disabled by EMAIL_ENABLED=false.",
            )
        if not self._settings.RESEND_API_KEY:
            return ResendDispatchOutcome(
                accepted=False,
                attempt_count=0,
                retryable=True,
                redacted_error="RESEND_API_KEY is not configured on the server.",
            )

        params: resend.Emails.SendParams = {
            "from": from_address,
            "to": to_emails,
            "subject": subject,
            "html": html,
            "text": text,
        }
        if reply_to:
            params["reply_to"] = reply_to
        if tags:
            params["tags"] = tags

        options: resend.Emails.SendOptions = {"idempotency_key": idempotency_key[:256]}
        max_attempts = 1 + self._settings.EMAIL_MAX_RETRIES

        last_error = "Email delivery failed."
        last_retryable = True

        for attempt in range(1, max_attempts + 1):
            try:
                with _RESEND_CLIENT_LOCK:
                    self._configure_sdk()
                    response = resend.Emails.send(params, options)
                message_id = response.get("id") if isinstance(response, dict) else getattr(response, "id", None)
                return ResendDispatchOutcome(
                    accepted=True,
                    provider_message_id=str(message_id) if message_id else None,
                    attempt_count=attempt,
                    retryable=False,
                    redacted_error=None,
                )
            except _NON_RETRYABLE_ERRORS as exc:
                msg, retryable = redact_provider_error(exc)
                logger.warning("Non-retryable Resend failure on attempt=%d: %s", attempt, msg)
                return ResendDispatchOutcome(
                    accepted=False,
                    attempt_count=attempt,
                    retryable=retryable,
                    redacted_error=msg,
                )
            except Exception as exc:
                last_error, last_retryable = redact_provider_error(exc)
                logger.warning("Transient Resend error on attempt=%d/%d: %s", attempt, max_attempts, last_error)
                if not last_retryable or attempt >= max_attempts:
                    break
                time.sleep(min(1.5, 0.25 * (2 ** (attempt - 1))))

        return ResendDispatchOutcome(
            accepted=False,
            attempt_count=max_attempts,
            retryable=last_retryable,
            redacted_error=last_error,
        )

    def check_domain_status(self) -> ResendDomainSummary:
        """Query Resend domains API to check sending domain verification status without leaking secrets."""
        sender_identities = {
            "auth": f"{self._settings.RESEND_FROM_NAME} <{self._settings.EMAIL_FROM_AUTH}>",
            "welcome": f"{self._settings.RESEND_FROM_NAME} <{self._settings.EMAIL_FROM_WELCOME}>",
            "business": f"{self._settings.RESEND_FROM_NAME} <{self._settings.EMAIL_FROM_BUSINESS}>",
            "bookings": f"{self._settings.RESEND_FROM_NAME} <{self._settings.EMAIL_FROM_BOOKINGS}>",
            "payments": f"{self._settings.RESEND_FROM_NAME} <{self._settings.EMAIL_FROM_PAYMENTS}>",
            "notifications": f"{self._settings.RESEND_FROM_NAME} <{self._settings.EMAIL_FROM_NOTIFICATIONS}>",
            "security": f"{self._settings.RESEND_FROM_NAME} <{self._settings.EMAIL_FROM_SECURITY}>",
        }

        if not self._settings.EMAIL_ENABLED:
            return ResendDomainSummary(
                configured=bool(self._settings.RESEND_API_KEY),
                enabled=False,
                sending_domain=self._settings.RESEND_SENDING_DOMAIN,
                domain_verified=None,
                domain_status="disabled",
                sender_identities=sender_identities,
            )

        if not self._settings.RESEND_API_KEY:
            return ResendDomainSummary(
                configured=False,
                enabled=True,
                sending_domain=self._settings.RESEND_SENDING_DOMAIN,
                domain_verified=None,
                domain_status="not_configured",
                sender_identities=sender_identities,
            )

        try:
            with _RESEND_CLIENT_LOCK:
                self._configure_sdk()
                listed = resend.Domains.list()
            rows: list[Any] = listed.get("data", []) if isinstance(listed, dict) else getattr(listed, "data", []) or []
            target = self._settings.RESEND_SENDING_DOMAIN.lower()
            for item in rows:
                name = str(item.get("name", "") if isinstance(item, dict) else getattr(item, "name", "")).lower()
                if name == target:
                    raw_status = str(
                        item.get("status", "pending") if isinstance(item, dict) else getattr(item, "status", "pending")
                    ).lower()
                    verified = raw_status == "verified"
                    return ResendDomainSummary(
                        configured=True,
                        enabled=True,
                        sending_domain=self._settings.RESEND_SENDING_DOMAIN,
                        domain_verified=verified,
                        domain_status="verified" if verified else "pending",
                        sender_identities=sender_identities,
                    )
            return ResendDomainSummary(
                configured=True,
                enabled=True,
                sending_domain=self._settings.RESEND_SENDING_DOMAIN,
                domain_verified=False,
                domain_status="missing",
                sender_identities=sender_identities,
            )
        except Exception as exc:
            msg, _ = redact_provider_error(exc)
            logger.warning("Resend domain check failed: %s", msg)
            return ResendDomainSummary(
                configured=True,
                enabled=True,
                sending_domain=self._settings.RESEND_SENDING_DOMAIN,
                domain_verified=None,
                domain_status="unreachable",
                sender_identities=sender_identities,
            )


def verify_resend_webhook_signature(
    *,
    payload_bytes: bytes,
    svix_id: str | None,
    svix_timestamp: str | None,
    svix_signature: str | None,
    webhook_secret: str,
    tolerance_seconds: int = 300,
) -> bool:
    """Verify Svix/Resend webhook HMAC-SHA256 signature and timestamp replay window."""
    if not svix_id or not svix_timestamp or not svix_signature or not webhook_secret:
        return False

    try:
        ts_int = int(svix_timestamp)
    except ValueError:
        return False

    now = int(time.time())
    if abs(now - ts_int) > tolerance_seconds:
        return False

    secret_part = webhook_secret.strip()
    if secret_part.startswith("whsec_"):
        secret_part = secret_part[len("whsec_") :]

    try:
        secret_bytes = base64.b64decode(secret_part)
    except Exception:
        return False

    signed_content = f"{svix_id}.{svix_timestamp}.{payload_bytes.decode('utf-8', errors='strict')}".encode("utf-8")
    expected_sig = base64.b64encode(hmac.new(secret_bytes, signed_content, hashlib.sha256).digest()).decode("utf-8")

    # svix-signature can contain space-delimited versioned entries like "v1,<base64>"
    for token in svix_signature.split(" "):
        parts = token.strip().split(",", 1)
        if len(parts) == 2 and parts[0] == "v1" and hmac.compare_digest(parts[1], expected_sig):
            return True
    return False
