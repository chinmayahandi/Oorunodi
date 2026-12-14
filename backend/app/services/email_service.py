"""Reusable, idempotent Resend transactional email service with outbox recovery."""

import hashlib
import logging
import re
from typing import Any

from email_validator import EmailNotValidError, validate_email

from app.core.config import Settings, get_settings
from app.integrations.resend_client import ResendClient
from app.repositories.email_repository import EmailRepository, sanitize_email_context
from app.schemas.email import EmailCategory, EmailSendResult
from app.services.email_templates import render_notification_email, render_welcome_email

logger = logging.getLogger("oorunodi.services.email")

_HEADER_INJECTION_RE = re.compile(r"[\r\n]")


def is_test_email_job(template_identifier: str | None, subject: str | None = None) -> bool:
    """Identify synthetic or admin test email jobs so they are never queued/retried automatically."""
    tpl = (template_identifier or "").strip().lower()
    subj = (subject or "").strip().upper()
    return (
        tpl.startswith("admin_test_")
        or tpl == "connection_test"
        or tpl.endswith("_preview")
        or subj.startswith("[TEST]")
    )


def _reject_header_injection(value: str, field_name: str) -> str:
    if _HEADER_INJECTION_RE.search(value):
        raise ValueError(f"Invalid header control characters detected in {field_name}.")
    return value.strip()


def validate_recipient_email(raw_email: str) -> str:
    """Validate syntax and reject header injection characters in recipient email."""
    cleaned = _reject_header_injection(raw_email, "recipient_email")
    try:
        info = validate_email(cleaned, check_deliverability=False)
        return info.normalized.lower()
    except EmailNotValidError as exc:
        raise ValueError(f"Invalid recipient email address: {exc}") from exc


class EmailService:
    """Central service for OoruNodi transactional emails, outbox persistence, and future phase hooks."""

    def __init__(
        self,
        *,
        settings: Settings | None = None,
        resend_client: ResendClient | None = None,
        email_repo: EmailRepository | None = None,
    ) -> None:
        self._settings = settings or get_settings()
        self._client = resend_client or ResendClient(self._settings)
        self._repo = email_repo or EmailRepository()

    def sender_email_for_category(self, category: EmailCategory) -> str:
        """Resolve configured sender email address for the given functional category."""
        mapping: dict[EmailCategory, str] = {
            "auth": str(self._settings.EMAIL_FROM_AUTH),
            "welcome": str(self._settings.EMAIL_FROM_WELCOME),
            "business": str(self._settings.EMAIL_FROM_BUSINESS),
            "bookings": str(self._settings.EMAIL_FROM_BOOKINGS),
            "payments": str(self._settings.EMAIL_FROM_PAYMENTS),
            "notifications": str(self._settings.EMAIL_FROM_NOTIFICATIONS),
            "security": str(self._settings.EMAIL_FROM_SECURITY),
        }
        return mapping[category]

    def formatted_sender(self, category: EmailCategory) -> str:
        """Format 'OoruNodi <sender@mail.oorunodi.online>' cleanly."""
        display_name = _reject_header_injection(self._settings.RESEND_FROM_NAME, "RESEND_FROM_NAME")
        email_addr = _reject_header_injection(self.sender_email_for_category(category), "sender_email")
        return f"{display_name} <{email_addr}>"

    def send_email(
        self,
        *,
        category: EmailCategory,
        template_identifier: str,
        recipient_email: str,
        subject: str,
        html_body: str,
        text_body: str,
        user_id: str | None = None,
        idempotency_key: str | None = None,
        template_context: dict[str, Any] | None = None,
    ) -> EmailSendResult:
        """Validate, persist outbox event, enforce idempotency, and dispatch through Resend."""
        normalized_recipient = validate_recipient_email(recipient_email)
        clean_subject = _reject_header_injection(subject, "subject")
        if not clean_subject:
            raise ValueError("Email subject cannot be empty.")

        sender_email = self.sender_email_for_category(category)
        from_header = self.formatted_sender(category)
        reply_to = (
            _reject_header_injection(str(self._settings.EMAIL_REPLY_TO), "EMAIL_REPLY_TO")
            if self._settings.EMAIL_REPLY_TO
            else None
        )

        idem_key = (
            _reject_header_injection(idempotency_key, "idempotency_key")
            if idempotency_key
            else hashlib.sha256(
                f"{category}:{template_identifier}:{normalized_recipient}:{clean_subject}".encode("utf-8")
            ).hexdigest()[:64]
        )

        is_test_job = is_test_email_job(template_identifier, clean_subject)
        event_row, created_new = self._repo.create_or_get_pending_event(
            user_id=user_id,
            email_category=category,
            template_identifier=template_identifier,
            sender_address=sender_email,
            recipient_email=normalized_recipient,
            subject=clean_subject,
            idempotency_reference=idem_key,
            template_context=sanitize_email_context(template_context),
            max_attempts=1 if is_test_job else 3,
        )
        if event_row and not created_new and event_row.get("delivery_status") in ("accepted", "delivered"):
            return EmailSendResult(
                event_id=str(event_row["id"]),
                status=event_row["delivery_status"],
                provider_message_id=event_row.get("resend_message_id"),
                idempotency_key=idem_key,
                skipped_duplicate=True,
            )

        event_id = str(event_row["id"]) if event_row and event_row.get("id") else None
        prior_attempts = int(event_row.get("attempt_count", 0)) if event_row else 0
        max_attempts = int(event_row.get("max_attempts", 3)) if event_row else 3

        outcome = self._client.send_email(
            from_address=from_header,
            to_emails=[normalized_recipient],
            subject=clean_subject,
            html=html_body,
            text=text_body,
            idempotency_key=idem_key,
            reply_to=reply_to,
            tags=[
                {"name": "category", "value": category},
                {"name": "template", "value": template_identifier[:50]},
            ],
        )

        total_attempts = prior_attempts + max(1, outcome.attempt_count)
        if outcome.accepted:
            self._repo.mark_accepted(
                event_id=event_id,
                resend_message_id=outcome.provider_message_id,
                attempt_count=total_attempts,
            )
            return EmailSendResult(
                event_id=event_id,
                status="accepted",
                provider_message_id=outcome.provider_message_id,
                idempotency_key=idem_key,
                skipped_duplicate=False,
            )

        next_status = self._repo.mark_attempt_failed(
            event_id=event_id,
            attempt_count=total_attempts,
            max_attempts=1 if is_test_job else max_attempts,
            retryable=False if is_test_job else outcome.retryable,
            redacted_reason=outcome.redacted_error or "Email dispatch failed.",
        )
        return EmailSendResult(
            event_id=event_id,
            status=next_status,
            provider_message_id=None,
            idempotency_key=idem_key,
            skipped_duplicate=False,
            redacted_error=outcome.redacted_error,
        )

    def send_verification_email(
        self,
        *,
        user_id: str,
        recipient_email: str,
        full_name: str,
        verification_url: str,
        idempotency_key: str,
        account_type: str | None = None,
    ) -> EmailSendResult:
        """Send Supabase-backed email verification link directly through Resend."""
        details: dict[str, Any] = {"Account Email": recipient_email}
        if account_type:
            details["Account Type"] = account_type
        return self.send_structured_notification(
            category="auth",
            template_identifier="email_verification",
            recipient_email=recipient_email,
            recipient_name=full_name,
            subject="Verify your email address | OoruNodi",
            category_badge="Email Verification",
            heading="Your journey begins here.",
            lead_message=(
                "Thank you for registering with OoruNodi, Karnataka's local tourism discovery platform. "
                "Please verify your email address below to activate your account and sign in securely."
            ),
            details=details,
            cta_label="Verify Email Address",
            cta_url=verification_url,
            security_note=(
                "This verification link expires automatically and works only once. "
                "Never share it with anyone. If you did not create an OoruNodi account, ignore this email."
            ),
            user_id=user_id,
            idempotency_key=idempotency_key,
        )

    def send_password_recovery_email(
        self,
        *,
        user_id: str,
        recipient_email: str,
        full_name: str,
        recovery_url: str,
        idempotency_key: str,
    ) -> EmailSendResult:
        """Send Supabase-backed password recovery link directly through Resend."""
        return self.send_structured_notification(
            category="auth",
            template_identifier="password_recovery",
            recipient_email=recipient_email,
            recipient_name=full_name,
            subject="Reset your OoruNodi password",
            category_badge="Password Recovery",
            heading="Reset your OoruNodi password",
            lead_message=(
                "We received a request to reset the password for your OoruNodi account. "
                "Click the secure button below to choose a strong new password."
            ),
            details={"Account Email": recipient_email},
            cta_label="Reset Password",
            cta_url=recovery_url,
            security_note=(
                "This recovery link expires automatically and is valid for single use. "
                "If you did not request a password reset, you can safely ignore this email — your password will remain unchanged."
            ),
            user_id=user_id,
            idempotency_key=idempotency_key,
        )

    def send_email_change_verification_email(
        self,
        *,
        user_id: str,
        target_email: str,
        full_name: str,
        confirmation_url: str,
        current_email: str,
        new_email: str,
        is_current_address: bool,
        idempotency_key: str,
    ) -> EmailSendResult:
        """Send Supabase-backed email address change confirmation via Resend."""
        lead = (
            f"A request was submitted to change your OoruNodi email from {current_email} to {new_email}. Confirm from your current email address to authorize this change."
            if is_current_address
            else f"Please confirm {new_email} as the new login email address for your OoruNodi account."
        )
        return self.send_structured_notification(
            category="auth",
            template_identifier="email_change_current" if is_current_address else "email_change_new",
            recipient_email=target_email,
            recipient_name=full_name,
            subject="Confirm your new OoruNodi email address",
            category_badge="Security Confirmation",
            heading="Confirm your new OoruNodi email address",
            lead_message=lead,
            details={"Current Email": current_email, "New Email": new_email},
            cta_label="Authorize Email Change" if is_current_address else "Confirm New Email Address",
            cta_url=confirmation_url,
            security_note=(
                "If you did not request this email change, do not click the link and reset your password immediately."
            ),
            user_id=user_id,
            idempotency_key=idempotency_key,
        )

    def send_admin_invitation_email(
        self,
        *,
        user_id: str,
        recipient_email: str,
        full_name: str,
        invite_url: str,
        idempotency_key: str,
    ) -> EmailSendResult:
        """Send authorized administrator invitation link via Resend (never includes passwords)."""
        return self.send_structured_notification(
            category="auth",
            template_identifier="admin_invitation",
            recipient_email=recipient_email,
            recipient_name=full_name,
            subject="Your OoruNodi administrator invitation",
            category_badge="Administrator Access",
            heading="Your OoruNodi administrator invitation",
            lead_message=(
                "An authorized OoruNodi provisioning administrator has invited you to activate an administrator account."
            ),
            details={"Invited Account": recipient_email},
            cta_label="Accept Invitation & Set Password",
            cta_url=invite_url,
            security_note=(
                "No password is ever included in email; set your strong unique password after accepting. "
                "Multi-factor authentication (TOTP) is required before accessing the administrator portal."
            ),
            user_id=user_id,
            idempotency_key=idempotency_key,
        )

    def send_welcome_email_for_user(
        self,
        *,
        user_id: str,
        recipient_email: str,
        full_name: str,
        role: str,
    ) -> EmailSendResult:
        """Send one-time post-verification welcome email; idempotency prevents duplicates."""
        resolved_role = "business_owner" if role == "business_owner" else "tourist"
        rendered = render_welcome_email(
            settings=self._settings,
            recipient_name=full_name,
            role=resolved_role,
        )
        return self.send_email(
            category="welcome",
            template_identifier=f"welcome_{resolved_role}",
            recipient_email=recipient_email,
            subject=rendered.subject,
            html_body=rendered.html,
            text_body=rendered.text,
            user_id=user_id,
            idempotency_key=f"welcome:{user_id}",
            template_context={"recipient_name": full_name, "role": resolved_role},
        )

    def send_password_changed_email(
        self,
        *,
        user_id: str,
        recipient_email: str,
        full_name: str,
        idempotency_key: str,
    ) -> EmailSendResult:
        """Send security alert notification when a user's password is actually updated."""
        app_base = self._settings.APP_PUBLIC_URL.rstrip("/")
        return self.send_structured_notification(
            category="security",
            template_identifier="password_changed",
            recipient_email=recipient_email,
            recipient_name=full_name,
            subject="Your OoruNodi password has been updated",
            category_badge="Security Alert",
            heading="Your OoruNodi password has been updated",
            lead_message=(
                "This confirmation lets you know that the password for your OoruNodi account "
                "was successfully updated. Active recovery sessions have been closed."
            ),
            details={"Account": recipient_email, "Security Action": "Password Updated"},
            cta_label="Sign In with New Password",
            cta_url=f"{app_base}/login",
            security_note=(
                "Did not authorize this password change? Reset your password immediately at "
                f"{app_base}/forgot-password and contact support right away."
            ),
            user_id=user_id,
            idempotency_key=idempotency_key,
        )

    def send_structured_notification(
        self,
        *,
        category: EmailCategory,
        template_identifier: str,
        recipient_email: str,
        recipient_name: str,
        subject: str,
        category_badge: str,
        heading: str,
        lead_message: str,
        details: dict[str, Any] | None = None,
        cta_label: str | None = None,
        cta_url: str | None = None,
        security_note: str | None = None,
        user_id: str | None = None,
        idempotency_key: str | None = None,
    ) -> EmailSendResult:
        """Render and dispatch any structured OoruNodi notification template."""
        rendered = render_notification_email(
            settings=self._settings,
            subject=subject,
            category_badge=category_badge,
            heading=heading,
            recipient_name=recipient_name,
            lead_message=lead_message,
            details=details,
            cta_label=cta_label,
            cta_url=cta_url,
            security_note=security_note,
        )
        return self.send_email(
            category=category,
            template_identifier=template_identifier,
            recipient_email=recipient_email,
            subject=rendered.subject,
            html_body=rendered.html,
            text_body=rendered.text,
            user_id=user_id,
            idempotency_key=idempotency_key,
            template_context={
                "recipient_name": recipient_name,
                "heading": heading,
                "lead_message": lead_message,
                "category_badge": category_badge,
                "cta_label": cta_label,
                "cta_url": None if category == "auth" else cta_url,
                "security_note": security_note,
            },
        )

    def process_pending_jobs(self, limit: int = 20) -> int:
        """Recover and dispatch pending retryable outbox jobs after a restart."""
        if not self._settings.resend_configured:
            return 0
        pending = self._repo.list_pending_retryable_events(limit=limit)
        processed = 0
        for job in pending:
            template_id = str(job.get("template_identifier") or "")
            if is_test_email_job(template_id, job.get("subject")):
                self._repo.mark_attempt_failed(
                    event_id=str(job.get("id") or "") or None,
                    attempt_count=int(job.get("attempt_count", 0)),
                    max_attempts=1,
                    retryable=False,
                    redacted_reason="Cancelled synthetic test email job.",
                )
                continue
            ctx = dict(job.get("template_context") or {})
            try:
                if template_id in ("welcome_tourist", "welcome_business"):
                    role = "business_owner" if template_id == "welcome_business" else "tourist"
                    rendered = render_welcome_email(
                        settings=self._settings,
                        recipient_name=str(ctx.get("recipient_name") or "Traveler"),
                        role=role,
                    )
                else:
                    rendered = render_notification_email(
                        settings=self._settings,
                        subject=str(job.get("subject") or "OoruNodi Update"),
                        category_badge=str(ctx.get("category_badge") or "Notification"),
                        heading=str(ctx.get("heading") or job.get("subject") or "OoruNodi Update"),
                        recipient_name=str(ctx.get("recipient_name") or "Member"),
                        lead_message=str(ctx.get("lead_message") or "You have an update on your OoruNodi account."),
                        cta_label=ctx.get("cta_label"),
                        cta_url=ctx.get("cta_url"),
                        security_note=ctx.get("security_note"),
                    )
                outcome = self._client.send_email(
                    from_address=self.formatted_sender(job["email_category"]),
                    to_emails=[str(job["recipient_email"])],
                    subject=rendered.subject,
                    html=rendered.html,
                    text=rendered.text,
                    idempotency_key=str(job["idempotency_reference"]),
                )
                event_id = str(job["id"])
                attempts = int(job.get("attempt_count", 0)) + max(1, outcome.attempt_count)
                if outcome.accepted:
                    self._repo.mark_accepted(
                        event_id=event_id,
                        resend_message_id=outcome.provider_message_id,
                        attempt_count=attempts,
                    )
                else:
                    self._repo.mark_attempt_failed(
                        event_id=event_id,
                        attempt_count=attempts,
                        max_attempts=int(job.get("max_attempts", 3)),
                        retryable=outcome.retryable,
                        redacted_reason=outcome.redacted_error or "Retry failed.",
                    )
                processed += 1
            except Exception as exc:
                logger.warning("Pending email job recovery skipped for id=%s (%s)", job.get("id"), type(exc).__name__)
        return processed

    # ------------------------------------------------------------------
    # Future Phase Reusable Interfaces (Phases 4, 5, 7, 8 — preparation only)
    # ------------------------------------------------------------------

    def send_business_submitted_email(
        self,
        *,
        user_id: str,
        recipient_email: str,
        owner_name: str,
        business_name: str,
        registration_ref: str,
        idempotency_key: str,
    ) -> EmailSendResult:
        return self.send_structured_notification(
            category="business",
            template_identifier="business_submitted",
            recipient_email=recipient_email,
            recipient_name=owner_name,
            subject=f"Business submission received: {business_name} | OoruNodi",
            category_badge="Business Onboarding",
            heading="We received your business submission",
            lead_message=f"Your submission for {business_name} has been received and queued for review.",
            details={"Business": business_name, "Reference ID": registration_ref, "Status": "Submitted"},
            cta_label="View Business Portal",
            cta_url=f"{self._settings.APP_PUBLIC_URL.rstrip('/')}/business",
            user_id=user_id,
            idempotency_key=idempotency_key,
        )

    def send_business_verification_pending_email(
        self,
        *,
        user_id: str,
        recipient_email: str,
        owner_name: str,
        business_name: str,
        registration_ref: str,
        idempotency_key: str,
    ) -> EmailSendResult:
        return self.send_structured_notification(
            category="business",
            template_identifier="business_verification_pending",
            recipient_email=recipient_email,
            recipient_name=owner_name,
            subject=f"Verification in review: {business_name} | OoruNodi",
            category_badge="Verification",
            heading="Your business verification is in progress",
            lead_message=f"Our verification team is reviewing your documents and details for {business_name}.",
            details={"Business": business_name, "Reference ID": registration_ref, "Status": "Pending Review"},
            cta_label="Check Onboarding Status",
            cta_url=f"{self._settings.APP_PUBLIC_URL.rstrip('/')}/business",
            user_id=user_id,
            idempotency_key=idempotency_key,
        )

    def send_business_approved_email(
        self,
        *,
        user_id: str,
        recipient_email: str,
        owner_name: str,
        business_name: str,
        registration_ref: str,
        idempotency_key: str,
    ) -> EmailSendResult:
        return self.send_structured_notification(
            category="business",
            template_identifier="business_approved",
            recipient_email=recipient_email,
            recipient_name=owner_name,
            subject=f"Business approved on OoruNodi: {business_name}",
            category_badge="Approved",
            heading="Congratulations! Your business is verified",
            lead_message=f"{business_name} has been verified and is eligible to appear in OoruNodi local tourism listings.",
            details={"Business": business_name, "Reference ID": registration_ref, "Status": "Approved"},
            cta_label="Open Business Dashboard",
            cta_url=f"{self._settings.APP_PUBLIC_URL.rstrip('/')}/business",
            user_id=user_id,
            idempotency_key=idempotency_key,
        )

    def send_business_rejected_email(
        self,
        *,
        user_id: str,
        recipient_email: str,
        owner_name: str,
        business_name: str,
        reason: str,
        idempotency_key: str,
    ) -> EmailSendResult:
        return self.send_structured_notification(
            category="business",
            template_identifier="business_rejected",
            recipient_email=recipient_email,
            recipient_name=owner_name,
            subject=f"Update on your OoruNodi business application: {business_name}",
            category_badge="Verification Update",
            heading="Business verification not approved",
            lead_message=f"Your submission for {business_name} could not be approved at this time.",
            details={"Business": business_name, "Status": "Rejected", "Reason": reason},
            cta_label="Review in Dashboard",
            cta_url=f"{self._settings.APP_PUBLIC_URL.rstrip('/')}/business",
            user_id=user_id,
            idempotency_key=idempotency_key,
        )

    def send_business_document_correction_email(
        self,
        *,
        user_id: str,
        recipient_email: str,
        owner_name: str,
        business_name: str,
        correction_note: str,
        idempotency_key: str,
    ) -> EmailSendResult:
        return self.send_structured_notification(
            category="business",
            template_identifier="business_document_correction",
            recipient_email=recipient_email,
            recipient_name=owner_name,
            subject=f"Action needed: Verification documents for {business_name} | OoruNodi",
            category_badge="Action Required",
            heading="Please update your verification documents",
            lead_message=f"Additional document clarification is needed for {business_name}.",
            details={"Business": business_name, "Action Needed": correction_note},
            cta_label="Upload Updated Document",
            cta_url=f"{self._settings.APP_PUBLIC_URL.rstrip('/')}/business",
            security_note="For your privacy, upload documents only inside your signed-in OoruNodi Business Dashboard.",
            user_id=user_id,
            idempotency_key=idempotency_key,
        )

    def send_business_under_review_email(
        self,
        *,
        user_id: str,
        recipient_email: str,
        owner_name: str,
        business_name: str,
        registration_ref: str,
        idempotency_key: str,
    ) -> EmailSendResult:
        return self.send_structured_notification(
            category="business",
            template_identifier="business_under_review",
            recipient_email=recipient_email,
            recipient_name=owner_name,
            subject=f"Application under review: {business_name} | OoruNodi",
            category_badge="Under Review",
            heading="Your business application is under review",
            lead_message=(
                f"An OoruNodi administrator has started reviewing your business details and documents for {business_name}."
            ),
            details={"Business": business_name, "Reference ID": registration_ref, "Status": "Under Review"},
            cta_label="Track Application Status",
            cta_url=f"{self._settings.APP_PUBLIC_URL.rstrip('/')}/business",
            user_id=user_id,
            idempotency_key=idempotency_key,
        )

    def send_business_correction_required_email(
        self,
        *,
        user_id: str,
        recipient_email: str,
        owner_name: str,
        business_name: str,
        registration_ref: str,
        reason: str,
        idempotency_key: str,
    ) -> EmailSendResult:
        return self.send_structured_notification(
            category="business",
            template_identifier="business_correction_required",
            recipient_email=recipient_email,
            recipient_name=owner_name,
            subject=f"Correction required for {business_name} | OoruNodi",
            category_badge="Correction Required",
            heading="Please update your business application",
            lead_message=(
                f"Our verification team reviewed {business_name} and requested updates before approval can proceed."
            ),
            details={
                "Business": business_name,
                "Reference ID": registration_ref,
                "Status": "Correction Required",
                "Requested Updates": reason,
            },
            cta_label="Update & Resubmit Application",
            cta_url=f"{self._settings.APP_PUBLIC_URL.rstrip('/')}/business",
            security_note="Upload updated documents and edit your application inside your signed-in OoruNodi Business Portal.",
            user_id=user_id,
            idempotency_key=idempotency_key,
        )

    def send_business_resubmitted_email(
        self,
        *,
        user_id: str,
        recipient_email: str,
        owner_name: str,
        business_name: str,
        registration_ref: str,
        version_number: int,
        idempotency_key: str,
    ) -> EmailSendResult:
        return self.send_structured_notification(
            category="business",
            template_identifier="business_resubmitted",
            recipient_email=recipient_email,
            recipient_name=owner_name,
            subject=f"Resubmission received: {business_name} | OoruNodi",
            category_badge="Resubmitted",
            heading="Updated application received",
            lead_message=(
                f"Thank you for updating {business_name}. Revision v{version_number} has been queued for administrator review."
            ),
            details={
                "Business": business_name,
                "Reference ID": registration_ref,
                "Revision": f"v{version_number}",
                "Status": "Submitted",
            },
            cta_label="View Application",
            cta_url=f"{self._settings.APP_PUBLIC_URL.rstrip('/')}/business",
            user_id=user_id,
            idempotency_key=idempotency_key,
        )

    def send_business_suspended_email(
        self,
        *,
        user_id: str,
        recipient_email: str,
        owner_name: str,
        business_name: str,
        registration_ref: str,
        reason: str,
        idempotency_key: str,
    ) -> EmailSendResult:
        return self.send_structured_notification(
            category="business",
            template_identifier="business_suspended",
            recipient_email=recipient_email,
            recipient_name=owner_name,
            subject=f"Business listing suspended: {business_name} | OoruNodi",
            category_badge="Account Action",
            heading="Your OoruNodi business listing has been suspended",
            lead_message=(
                f"Public visibility for {business_name} has been temporarily suspended while the issue below is addressed."
            ),
            details={
                "Business": business_name,
                "Reference ID": registration_ref,
                "Status": "Suspended",
                "Reason": reason,
            },
            cta_label="Open Business Portal",
            cta_url=f"{self._settings.APP_PUBLIC_URL.rstrip('/')}/business",
            user_id=user_id,
            idempotency_key=idempotency_key,
        )

    def send_business_reinstated_email(
        self,
        *,
        user_id: str,
        recipient_email: str,
        owner_name: str,
        business_name: str,
        registration_ref: str,
        reason: str | None,
        idempotency_key: str,
    ) -> EmailSendResult:
        details = {
            "Business": business_name,
            "Reference ID": registration_ref,
            "Status": "Approved & Active",
        }
        if reason:
            details["Review Note"] = reason
        return self.send_structured_notification(
            category="business",
            template_identifier="business_reinstated",
            recipient_email=recipient_email,
            recipient_name=owner_name,
            subject=f"Business reinstated: {business_name} | OoruNodi",
            category_badge="Reinstated",
            heading="Your business listing has been reinstated",
            lead_message=(
                f"{business_name} has been reinstated by an OoruNodi administrator and is eligible for public discovery again."
            ),
            details=details,
            cta_label="Open Business Dashboard",
            cta_url=f"{self._settings.APP_PUBLIC_URL.rstrip('/')}/business",
            user_id=user_id,
            idempotency_key=idempotency_key,
        )

    def send_service_submitted_email(
        self,
        *,
        user_id: str,
        recipient_email: str,
        owner_name: str,
        service_title: str,
        category_name: str,
        idempotency_key: str,
    ) -> EmailSendResult:
        return self.send_structured_notification(
            category="business",
            template_identifier="service_submitted",
            recipient_email=recipient_email,
            recipient_name=owner_name,
            subject=f"Service listing submitted: {service_title} | OoruNodi",
            category_badge="Service Listing",
            heading="Service listing received",
            lead_message=f"Your service listing '{service_title}' has been submitted for review.",
            details={"Service": service_title, "Category": category_name, "Status": "Submitted"},
            cta_label="Manage Services",
            cta_url=f"{self._settings.APP_PUBLIC_URL.rstrip('/')}/business",
            user_id=user_id,
            idempotency_key=idempotency_key,
        )

    def send_service_approved_email(
        self,
        *,
        user_id: str,
        recipient_email: str,
        owner_name: str,
        service_title: str,
        idempotency_key: str,
    ) -> EmailSendResult:
        return self.send_structured_notification(
            category="business",
            template_identifier="service_approved",
            recipient_email=recipient_email,
            recipient_name=owner_name,
            subject=f"Service listing approved: {service_title} | OoruNodi",
            category_badge="Published",
            heading="Your service listing is approved",
            lead_message=f"'{service_title}' is now approved for publication on OoruNodi.",
            details={"Service": service_title, "Status": "Approved"},
            cta_label="View Dashboard",
            cta_url=f"{self._settings.APP_PUBLIC_URL.rstrip('/')}/business",
            user_id=user_id,
            idempotency_key=idempotency_key,
        )

    def send_service_rejected_email(
        self,
        *,
        user_id: str,
        recipient_email: str,
        owner_name: str,
        service_title: str,
        reason: str,
        idempotency_key: str,
    ) -> EmailSendResult:
        return self.send_structured_notification(
            category="business",
            template_identifier="service_rejected",
            recipient_email=recipient_email,
            recipient_name=owner_name,
            subject=f"Service listing update: {service_title} | OoruNodi",
            category_badge="Service Review",
            heading="Service listing requires changes",
            lead_message=f"'{service_title}' could not be published without updates.",
            details={"Service": service_title, "Status": "Changes Requested", "Reason": reason},
            cta_label="Edit Service Listing",
            cta_url=f"{self._settings.APP_PUBLIC_URL.rstrip('/')}/business",
            user_id=user_id,
            idempotency_key=idempotency_key,
        )

    def send_booking_requested_email(
        self,
        *,
        user_id: str,
        recipient_email: str,
        recipient_name: str,
        booking_ref: str,
        service_title: str,
        idempotency_key: str,
    ) -> EmailSendResult:
        return self.send_structured_notification(
            category="bookings",
            template_identifier="booking_requested",
            recipient_email=recipient_email,
            recipient_name=recipient_name,
            subject=f"Booking request submitted ({booking_ref}) | OoruNodi",
            category_badge="Booking Request",
            heading="Booking request submitted",
            lead_message=f"Your booking request for '{service_title}' has been submitted.",
            details={"Booking Reference": booking_ref, "Service": service_title, "Status": "Pending Approval"},
            cta_label="View Booking Status",
            cta_url=f"{self._settings.APP_PUBLIC_URL.rstrip('/')}/tourist",
            user_id=user_id,
            idempotency_key=idempotency_key,
        )

    def send_booking_accepted_email(
        self,
        *,
        user_id: str,
        recipient_email: str,
        recipient_name: str,
        booking_ref: str,
        service_title: str,
        idempotency_key: str,
    ) -> EmailSendResult:
        return self.send_structured_notification(
            category="bookings",
            template_identifier="booking_accepted",
            recipient_email=recipient_email,
            recipient_name=recipient_name,
            subject=f"Booking accepted ({booking_ref}) | OoruNodi",
            category_badge="Booking Accepted",
            heading="Your booking request was accepted",
            lead_message=f"The local business accepted your request for '{service_title}'.",
            details={"Booking Reference": booking_ref, "Service": service_title, "Status": "Accepted"},
            cta_label="Complete Booking",
            cta_url=f"{self._settings.APP_PUBLIC_URL.rstrip('/')}/tourist",
            user_id=user_id,
            idempotency_key=idempotency_key,
        )

    def send_booking_rejected_email(
        self,
        *,
        user_id: str,
        recipient_email: str,
        recipient_name: str,
        booking_ref: str,
        service_title: str,
        reason: str,
        idempotency_key: str,
    ) -> EmailSendResult:
        return self.send_structured_notification(
            category="bookings",
            template_identifier="booking_rejected",
            recipient_email=recipient_email,
            recipient_name=recipient_name,
            subject=f"Booking update ({booking_ref}) | OoruNodi",
            category_badge="Booking Update",
            heading="Booking request unavailable",
            lead_message=f"Unfortunately, '{service_title}' could not accommodate booking {booking_ref}.",
            details={"Booking Reference": booking_ref, "Service": service_title, "Reason": reason},
            cta_label="Explore Alternatives",
            cta_url=f"{self._settings.APP_PUBLIC_URL.rstrip('/')}/explore",
            user_id=user_id,
            idempotency_key=idempotency_key,
        )

    def send_booking_confirmed_email(
        self,
        *,
        user_id: str,
        recipient_email: str,
        recipient_name: str,
        booking_ref: str,
        service_title: str,
        service_date: str,
        idempotency_key: str,
    ) -> EmailSendResult:
        return self.send_structured_notification(
            category="bookings",
            template_identifier="booking_confirmed",
            recipient_email=recipient_email,
            recipient_name=recipient_name,
            subject=f"Booking confirmed ({booking_ref}) | OoruNodi",
            category_badge="Confirmed",
            heading="Your booking is confirmed!",
            lead_message=f"We look forward to hosting your upcoming experience: '{service_title}'.",
            details={"Booking Reference": booking_ref, "Service": service_title, "Date": service_date, "Status": "Confirmed"},
            cta_label="View Booking Details",
            cta_url=f"{self._settings.APP_PUBLIC_URL.rstrip('/')}/tourist",
            user_id=user_id,
            idempotency_key=idempotency_key,
        )

    def send_payment_receipt_email(
        self,
        *,
        user_id: str,
        recipient_email: str,
        recipient_name: str,
        booking_ref: str,
        amount_display: str,
        payment_ref: str,
        idempotency_key: str,
    ) -> EmailSendResult:
        return self.send_structured_notification(
            category="payments",
            template_identifier="payment_receipt",
            recipient_email=recipient_email,
            recipient_name=recipient_name,
            subject=f"Payment receipt for {booking_ref} | OoruNodi",
            category_badge="Payment Receipt",
            heading="Payment received",
            lead_message="Thank you. Your payment has been recorded for your OoruNodi booking.",
            details={"Booking Reference": booking_ref, "Payment Reference": payment_ref, "Amount Paid": amount_display},
            cta_label="View Receipt in Dashboard",
            cta_url=f"{self._settings.APP_PUBLIC_URL.rstrip('/')}/tourist",
            user_id=user_id,
            idempotency_key=idempotency_key,
        )

    def send_qr_ticket_email(
        self,
        *,
        user_id: str,
        recipient_email: str,
        recipient_name: str,
        booking_ref: str,
        ticket_code: str,
        service_title: str,
        idempotency_key: str,
    ) -> EmailSendResult:
        return self.send_structured_notification(
            category="bookings",
            template_identifier="qr_ticket",
            recipient_email=recipient_email,
            recipient_name=recipient_name,
            subject=f"Your entry ticket ({booking_ref}) | OoruNodi",
            category_badge="Booking Ticket",
            heading="Your booking ticket is ready",
            lead_message=f"Present your verified booking ticket inside your OoruNodi account when arriving for '{service_title}'.",
            details={"Booking Reference": booking_ref, "Ticket Reference": ticket_code, "Service": service_title},
            cta_label="Open My Ticket",
            cta_url=f"{self._settings.APP_PUBLIC_URL.rstrip('/')}/tourist",
            security_note="Keep your ticket reference confidential until check-in.",
            user_id=user_id,
            idempotency_key=idempotency_key,
        )

    def send_booking_cancelled_email(
        self,
        *,
        user_id: str,
        recipient_email: str,
        recipient_name: str,
        booking_ref: str,
        service_title: str,
        idempotency_key: str,
    ) -> EmailSendResult:
        return self.send_structured_notification(
            category="bookings",
            template_identifier="booking_cancelled",
            recipient_email=recipient_email,
            recipient_name=recipient_name,
            subject=f"Booking cancelled ({booking_ref}) | OoruNodi",
            category_badge="Cancelled",
            heading="Booking cancellation confirmed",
            lead_message=f"Booking {booking_ref} for '{service_title}' has been cancelled.",
            details={"Booking Reference": booking_ref, "Service": service_title, "Status": "Cancelled"},
            cta_label="View Booking History",
            cta_url=f"{self._settings.APP_PUBLIC_URL.rstrip('/')}/tourist",
            user_id=user_id,
            idempotency_key=idempotency_key,
        )

    def send_refund_confirmation_email(
        self,
        *,
        user_id: str,
        recipient_email: str,
        recipient_name: str,
        booking_ref: str,
        refund_amount_display: str,
        refund_ref: str,
        idempotency_key: str,
    ) -> EmailSendResult:
        return self.send_structured_notification(
            category="payments",
            template_identifier="refund_confirmation",
            recipient_email=recipient_email,
            recipient_name=recipient_name,
            subject=f"Refund processed ({booking_ref}) | OoruNodi",
            category_badge="Refund",
            heading="Your refund has been initiated",
            lead_message="A refund has been processed to your original payment method.",
            details={"Booking Reference": booking_ref, "Refund Reference": refund_ref, "Refund Amount": refund_amount_display},
            cta_label="View Payment Details",
            cta_url=f"{self._settings.APP_PUBLIC_URL.rstrip('/')}/tourist",
            user_id=user_id,
            idempotency_key=idempotency_key,
        )

    def send_booking_reminder_email(
        self,
        *,
        user_id: str,
        recipient_email: str,
        recipient_name: str,
        booking_ref: str,
        service_title: str,
        service_date: str,
        idempotency_key: str,
    ) -> EmailSendResult:
        return self.send_structured_notification(
            category="bookings",
            template_identifier="booking_reminder",
            recipient_email=recipient_email,
            recipient_name=recipient_name,
            subject=f"Upcoming trip reminder ({booking_ref}) | OoruNodi",
            category_badge="Reminder",
            heading="Reminder for your upcoming OoruNodi experience",
            lead_message=f"You have an upcoming confirmed booking for '{service_title}'.",
            details={"Booking Reference": booking_ref, "Service": service_title, "Scheduled Date": service_date},
            cta_label="View Itinerary",
            cta_url=f"{self._settings.APP_PUBLIC_URL.rstrip('/')}/tourist",
            user_id=user_id,
            idempotency_key=idempotency_key,
        )

    def send_review_request_email(
        self,
        *,
        user_id: str,
        recipient_email: str,
        recipient_name: str,
        service_title: str,
        booking_ref: str,
        idempotency_key: str,
    ) -> EmailSendResult:
        return self.send_structured_notification(
            category="notifications",
            template_identifier="review_request",
            recipient_email=recipient_email,
            recipient_name=recipient_name,
            subject=f"Share your experience with {service_title} | OoruNodi",
            category_badge="Feedback",
            heading="How was your experience?",
            lead_message=f"Thank you for traveling with OoruNodi. We would value your honest feedback on '{service_title}'.",
            details={"Booking Reference": booking_ref, "Experience": service_title},
            cta_label="Leave a Review",
            cta_url=f"{self._settings.APP_PUBLIC_URL.rstrip('/')}/tourist",
            user_id=user_id,
            idempotency_key=idempotency_key,
        )

    def send_support_response_email(
        self,
        *,
        user_id: str,
        recipient_email: str,
        recipient_name: str,
        ticket_ref: str,
        summary_message: str,
        idempotency_key: str,
    ) -> EmailSendResult:
        return self.send_structured_notification(
            category="notifications",
            template_identifier="support_response",
            recipient_email=recipient_email,
            recipient_name=recipient_name,
            subject=f"Support update ({ticket_ref}) | OoruNodi",
            category_badge="Support",
            heading="Update on your support request",
            lead_message=summary_message,
            details={"Ticket Reference": ticket_ref, "Status": "Updated"},
            cta_label="Open Dashboard",
            cta_url=f"{self._settings.APP_PUBLIC_URL.rstrip('/')}/login",
            user_id=user_id,
            idempotency_key=idempotency_key,
        )

    def send_general_notification_email(
        self,
        *,
        recipient_email: str,
        recipient_name: str,
        subject: str,
        heading: str,
        message: str,
        user_id: str | None = None,
        category: EmailCategory = "notifications",
        cta_label: str | None = None,
        cta_url: str | None = None,
        idempotency_key: str | None = None,
    ) -> EmailSendResult:
        return self.send_structured_notification(
            category=category,
            template_identifier="general_notification",
            recipient_email=recipient_email,
            recipient_name=recipient_name,
            subject=subject,
            category_badge="Notification" if category == "notifications" else "Security Alert",
            heading=heading,
            lead_message=message,
            cta_label=cta_label,
            cta_url=cta_url,
            user_id=user_id,
            idempotency_key=idempotency_key,
        )
