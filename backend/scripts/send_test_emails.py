"""Development-only CLI tool for verifying Resend delivery and previewing OoruNodi templates.

Never expose this script via a public HTTP endpoint and never run in production.
Usage from backend/:
    .\\.venv\\Scripts\\python.exe scripts\\send_test_emails.py
"""

import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import sys
import time
from typing import Any

import resend

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.config import get_settings
from app.integrations.resend_client import ResendClient
from app.services.email_service import EmailService
from app.services.email_templates import render_notification_email, render_welcome_email


def main() -> int:
    parser = argparse.ArgumentParser(description="Send sequential [TEST] template previews via Resend.")
    parser.add_argument("--to", required=True, help="Explicit authorized test recipient email address")
    parser.add_argument("--name", default="OoruNodi Member", help="Preview recipient display name")
    parser.add_argument("--delay", type=float, default=0.75, help="Seconds between API calls (respects rate limits)")
    parser.add_argument(
        "--authorize-test-send",
        action="store_true",
        help="Explicit opt-in acknowledgement required alongside ENABLE_MANUAL_TEST_EMAILS=true.",
    )
    args = parser.parse_args()

    get_settings.cache_clear()
    settings = get_settings()
    if settings.is_production:
        print("ERROR: Refusing to run dev email preview script in APP_ENV=production.")
        return 1
    if not settings.ENABLE_MANUAL_TEST_EMAILS or not args.authorize_test_send:
        print(
            "ERROR: Manual test email script is disabled by default. "
            "Pass --authorize-test-send AND set ENABLE_MANUAL_TEST_EMAILS=true only for explicit authorized testing."
        )
        return 1

    recipient = args.to.strip()
    preview_name = args.name.strip() or "OoruNodi Member"

    if not settings.resend_configured:
        print("ERROR: RESEND_API_KEY is missing or EMAIL_ENABLED=false in backend/.env.")
        return 1

    client = ResendClient(settings)
    domain_status = client.check_domain_status()
    print(f"DOMAIN_CHECK: domain={domain_status.sending_domain} status={domain_status.domain_status} verified={domain_status.domain_verified}")
    if not domain_status.domain_verified:
        print("ERROR: Configured sending domain is not verified in Resend.")
        return 1

    # Bypass DB repo during standalone synthetic [TEST] preview dispatch so email_events stays clean of test noise,
    # or log explicitly via EmailService direct provider calls.
    service = EmailService(settings=settings, resend_client=client)
    run_tag = datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S")
    app_base = settings.APP_PUBLIC_URL.rstrip("/")

    jobs: list[dict[str, Any]] = []

    # 1. Resend connection test
    conn_mail = render_notification_email(
        settings=settings,
        subject="[TEST] Resend connection check | OoruNodi",
        category_badge="Connection Test",
        heading="OoruNodi email delivery connected",
        recipient_name=preview_name,
        lead_message="This message verifies local FastAPI connectivity to the Resend email API using your verified sending domain.",
        details={"Sending Domain": settings.RESEND_SENDING_DOMAIN, "Environment": "Local Development"},
        cta_label="Open OoruNodi Local",
        cta_url=app_base,
        security_note="Development connection verification test.",
    )
    jobs.append({"category": "notifications", "template": "connection_test", "subject": conn_mail.subject, "html": conn_mail.html, "text": conn_mail.text})

    # 2. Tourist welcome email
    tourist_mail = render_welcome_email(settings=settings, recipient_name=preview_name, role="tourist")
    jobs.append({"category": "welcome", "template": "welcome_tourist", "subject": f"[TEST] {tourist_mail.subject}", "html": tourist_mail.html, "text": tourist_mail.text})

    # 3. Business owner welcome email
    business_mail = render_welcome_email(settings=settings, recipient_name=preview_name, role="business_owner")
    jobs.append({"category": "welcome", "template": "welcome_business", "subject": f"[TEST] {business_mail.subject}", "html": business_mail.html, "text": business_mail.text})

    # 4. Email verification template preview (safe local destination, zero fabricated token)
    verify_mail = render_notification_email(
        settings=settings,
        subject="[TEST] Verify your email address | OoruNodi",
        category_badge="Email Verification",
        heading="Your journey begins here.",
        recipient_name=preview_name,
        lead_message="Thank you for registering with OoruNodi. Please verify your email address below to activate your account.",
        details={"Account Email": recipient, "Account Type": "Tourist Account"},
        cta_label="Verify Email Address",
        cta_url=f"{app_base}/verify-email",
        security_note="Preview only — no verification token was generated.",
    )
    jobs.append({"category": "auth", "template": "verification_preview", "subject": verify_mail.subject, "html": verify_mail.html, "text": verify_mail.text})

    # 5. Password recovery template preview (safe local destination, zero fabricated token)
    recovery_mail = render_notification_email(
        settings=settings,
        subject="[TEST] Reset your OoruNodi password",
        category_badge="Password Recovery",
        heading="Reset your OoruNodi password",
        recipient_name=preview_name,
        lead_message="We received a request to reset the password for your OoruNodi account.",
        details={"Account Email": recipient},
        cta_label="Reset Password",
        cta_url=f"{app_base}/forgot-password",
        security_note="Preview only — if you did not request a password reset, ignore this email.",
    )
    jobs.append({"category": "auth", "template": "recovery_preview", "subject": recovery_mail.subject, "html": recovery_mail.html, "text": recovery_mail.text})

    # 6. Password changed notification preview
    pwd_mail = render_notification_email(
        settings=settings,
        subject="[TEST] Your OoruNodi password has been updated",
        category_badge="Security Alert",
        heading="Your OoruNodi password has been updated",
        recipient_name=preview_name,
        lead_message="This confirmation lets you know that the password for your OoruNodi account was successfully updated.",
        details={"Account": recipient, "Security Action": "Password Updated (Preview)"},
        cta_label="Sign In",
        cta_url=f"{app_base}/login",
        security_note="If you did not authorize this change, reset your password immediately.",
    )
    jobs.append({"category": "security", "template": "password_changed_preview", "subject": pwd_mail.subject, "html": pwd_mail.html, "text": pwd_mail.text})

    # 7. Business approval template preview (clearly labelled synthetic preview)
    biz_approve_mail = render_notification_email(
        settings=settings,
        subject="[TEST] [PREVIEW] Business approved on OoruNodi: Sample Malnad Stay",
        category_badge="Template Preview",
        heading="Congratulations! Your business is verified",
        recipient_name=preview_name,
        lead_message="[TEMPLATE PREVIEW ONLY] Sample layout showing how an approved local tourism business will be notified once business onboarding launches.",
        details={"Sample Business": "Sample Malnad Heritage Homestay (Synthetic Preview)", "District": "Kodagu", "Status": "Approved (Preview)"},
        cta_label="Open Business Dashboard",
        cta_url=f"{app_base}/business",
        security_note="Synthetic preview content only — no production business record was created.",
    )
    jobs.append({"category": "business", "template": "business_approved_preview", "subject": biz_approve_mail.subject, "html": biz_approve_mail.html, "text": biz_approve_mail.text})

    # 8. Booking confirmation template preview (clearly labelled synthetic preview)
    booking_mail = render_notification_email(
        settings=settings,
        subject="[TEST] [PREVIEW] Booking confirmed (PREVIEW-0001) | OoruNodi",
        category_badge="Template Preview",
        heading="Your booking is confirmed!",
        recipient_name=preview_name,
        lead_message="[TEMPLATE PREVIEW ONLY] Sample layout showing how travelers will receive confirmed itinerary notifications.",
        details={"Sample Reference": "PREVIEW-0001 (Synthetic Preview)", "Destination": "Hampi, Vijayanagara", "Status": "Confirmed (Preview)"},
        cta_label="Open Traveler Dashboard",
        cta_url=f"{app_base}/tourist",
        security_note="Synthetic preview content only — no real booking or payment record exists.",
    )
    jobs.append({"category": "bookings", "template": "booking_confirmed_preview", "subject": booking_mail.subject, "html": booking_mail.html, "text": booking_mail.text})

    results: list[dict[str, Any]] = []
    for idx, job in enumerate(jobs, start=1):
        sender = service.formatted_sender(job["category"])
        submitted_at = datetime.now(timezone.utc).isoformat()
        outcome = client.send_email(
            from_address=sender,
            to_emails=[recipient],
            subject=job["subject"],
            html=job["html"],
            text=job["text"],
            idempotency_key=f"preview:{run_tag}:{idx}:{job['template']}",
            reply_to=str(settings.EMAIL_REPLY_TO) if settings.EMAIL_REPLY_TO else None,
            tags=[{"name": "env", "value": "local_test"}, {"name": "template", "value": job["template"][:40]}],
        )
        results.append({
            "index": idx,
            "recipient": recipient,
            "category": job["category"],
            "template": job["template"],
            "sender": sender,
            "subject": job["subject"],
            "submitted_at": submitted_at,
            "accepted": outcome.accepted,
            "message_id": outcome.provider_message_id,
            "error": outcome.redacted_error,
        })
        time.sleep(max(0.55, args.delay))

    # Inspect actual Resend status via resend.Emails.get(id)
    time.sleep(2.5)
    resend.api_key = settings.RESEND_API_KEY.get_secret_value()  # type: ignore[union-attr]
    for item in results:
        msg_id = item.get("message_id")
        if msg_id:
            try:
                detail = resend.Emails.get(msg_id)
                item["resend_last_event"] = detail.get("last_event") if isinstance(detail, dict) else getattr(detail, "last_event", None)
            except Exception as exc:
                item["resend_last_event"] = f"lookup_error:{type(exc).__name__}"
        else:
            item["resend_last_event"] = "not_submitted"

    print(json.dumps(results, indent=2))
    failed = [r for r in results if not r["accepted"]]
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
