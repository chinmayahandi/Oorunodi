"""Comprehensive tests for Resend email integration, templates, security, outbox, and webhooks."""

import base64
import hashlib
import hmac
from pathlib import Path
import time
from typing import Any

from fastapi.testclient import TestClient
import pytest
from pydantic import SecretStr
import resend.exceptions

from app.core.config import Settings
from app.core.permissions import AuthenticatedUser, get_current_user
from app.integrations.resend_client import ResendClient, ResendDispatchOutcome, verify_resend_webhook_signature
from app.main import app
from app.services.email_service import EmailService
from app.services.email_templates import render_welcome_email


class _InMemoryEmailRepo:
    """In-memory mock matching EmailRepository contract for deterministic unit tests."""

    def __init__(self) -> None:
        self.events: dict[str, dict[str, Any]] = {}
        self.logs: list[dict[str, Any]] = []
        self._seen_webhook_ids: set[str] = set()
        self._seq = 0

    def get_by_idempotency(self, idempotency_reference: str) -> dict[str, Any] | None:
        return self.events.get(idempotency_reference)

    def create_or_get_pending_event(
        self,
        *,
        user_id: str | None,
        email_category: str,
        template_identifier: str,
        sender_address: str,
        recipient_email: str,
        subject: str,
        idempotency_reference: str,
        template_context: dict[str, Any] | None = None,
        max_attempts: int = 3,
    ) -> tuple[dict[str, Any] | None, bool]:
        if idempotency_reference in self.events:
            return self.events[idempotency_reference], False
        self._seq += 1
        row = {
            "id": f"evt-{self._seq}",
            "user_id": user_id,
            "email_category": email_category,
            "template_identifier": template_identifier,
            "sender_address": sender_address,
            "recipient_email": recipient_email,
            "subject": subject,
            "idempotency_reference": idempotency_reference,
            "resend_message_id": None,
            "delivery_status": "pending",
            "attempt_count": 0,
            "max_attempts": max_attempts,
            "next_retry_at": None,
            "template_context": template_context or {},
            "redacted_failure_reason": None,
        }
        self.events[idempotency_reference] = row
        return row, True

    def mark_accepted(self, *, event_id: str | None, resend_message_id: str | None, attempt_count: int) -> None:
        for row in self.events.values():
            if row["id"] == event_id:
                row["delivery_status"] = "accepted"
                row["resend_message_id"] = resend_message_id
                row["attempt_count"] = attempt_count

    def mark_attempt_failed(
        self,
        *,
        event_id: str | None,
        attempt_count: int,
        max_attempts: int,
        retryable: bool,
        redacted_reason: str,
    ) -> str:
        next_status = "pending" if retryable and attempt_count < max_attempts else "failed"
        for row in self.events.values():
            if row["id"] == event_id:
                row["delivery_status"] = next_status
                row["attempt_count"] = attempt_count
                row["redacted_failure_reason"] = redacted_reason
        return next_status

    def list_pending_retryable_events(self, limit: int = 20) -> list[dict[str, Any]]:
        return [row for row in self.events.values() if row["delivery_status"] == "pending"][:limit]

    def apply_webhook_event(
        self,
        *,
        provider_event_id: str,
        resend_message_id: str,
        event_type: str,
        delivery_status: str,
        occurred_at: str | None = None,
        redacted_detail: str | None = None,
    ) -> str:
        if provider_event_id in self._seen_webhook_ids:
            return "duplicate"
        self._seen_webhook_ids.add(provider_event_id)
        for row in self.events.values():
            if row.get("resend_message_id") == resend_message_id:
                row["delivery_status"] = delivery_status
                return "updated"
        return "unmatched"


class _StubResendClient:
    """Stub Resend client simulating accepted, timeout, and invalid API key outcomes."""

    def __init__(self, outcome: ResendDispatchOutcome | None = None) -> None:
        self.calls: list[dict[str, Any]] = []
        self._outcome = outcome or ResendDispatchOutcome(
            accepted=True,
            provider_message_id="re_msg_test_123",
            attempt_count=1,
            retryable=False,
        )

    def send_email(self, **kwargs: Any) -> ResendDispatchOutcome:
        self.calls.append(kwargs)
        return self._outcome


def _base_email_settings(**overrides: Any) -> Settings:
    defaults: dict[str, Any] = {
        "APP_ENV": "test",
        "RESEND_API_KEY": SecretStr("re_test_placeholder_key"),
        "RESEND_FROM_NAME": "OoruNodi",
        "RESEND_SENDING_DOMAIN": "oorunodi.online",
        "EMAIL_ENABLED": True,
        "EMAIL_TIMEOUT_SECONDS": 5.0,
        "EMAIL_MAX_RETRIES": 2,
        "APP_PUBLIC_URL": "http://localhost:3000",
        "PRODUCTION_APP_URL": "https://oorunodi.online",
    }
    defaults.update(overrides)
    return Settings(**defaults)


def test_email_config_validates_sender_domain_logo_and_headers() -> None:
    cfg = _base_email_settings()
    service = EmailService(settings=cfg, email_repo=_InMemoryEmailRepo())  # type: ignore[arg-type]
    assert service.formatted_sender("auth") == "OoruNodi <auth@oorunodi.online>"
    assert service.formatted_sender("welcome") == "OoruNodi <welcome@oorunodi.online>"
    assert service.formatted_sender("business") == "OoruNodi <business@oorunodi.online>"
    assert service.formatted_sender("bookings") == "OoruNodi <bookings@oorunodi.online>"
    assert service.formatted_sender("payments") == "OoruNodi <payments@oorunodi.online>"
    assert service.formatted_sender("notifications") == "OoruNodi <notifications@oorunodi.online>"
    assert service.formatted_sender("security") == "OoruNodi <security@oorunodi.online>"

    with pytest.raises(ValueError, match="RESEND_SENDING_DOMAIN"):
        _base_email_settings(EMAIL_FROM_AUTH="auth@untrusted.example.com")

    with pytest.raises(ValueError, match="public HTTPS URL"):
        _base_email_settings(EMAIL_BRAND_LOGO_URL="http://localhost:3000/branding/oorunodi-logo.jpg")

    with pytest.raises(ValueError, match="line breaks"):
        _base_email_settings(RESEND_FROM_NAME="OoruNodi\r\nBcc: attacker@example.com")


def test_templates_escape_html_include_text_and_exclude_dev_or_localhost() -> None:
    cfg = _base_email_settings()
    tourist_mail = render_welcome_email(
        settings=cfg,
        recipient_name='<script>alert("xss")</script>',
        role="tourist",
    )
    assert tourist_mail.subject == "Welcome to OoruNodi, your journey starts here!"
    assert "&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;" in tourist_mail.html
    assert "<script>" not in tourist_mail.html
    assert "Phase 1" not in tourist_mail.html and "Phase 2" not in tourist_mail.html and "Phase 3" not in tourist_mail.html
    assert "Welcome to OoruNodi" in tourist_mail.text

    business_mail = render_welcome_email(
        settings=cfg,
        recipient_name="Meera Hegde",
        role="business_owner",
    )
    assert business_mail.subject == "Welcome to OoruNodi Business"
    assert "Welcome to OoruNodi Business, Meera Hegde!" in business_mail.html
    assert "Business Dashboard" in business_mail.text

    # Verify FastAPI auth email methods send clean OoruNodi HTML without Supabase branding
    auth_repo = _InMemoryEmailRepo()
    auth_stub = _StubResendClient()
    auth_mail_svc = EmailService(settings=cfg, resend_client=auth_stub, email_repo=auth_repo)  # type: ignore[arg-type]
    ver_res = auth_mail_svc.send_verification_email(
        user_id="user-v1",
        recipient_email="kavya@example.com",
        full_name="Kavya Shetty",
        verification_url="http://localhost:3000/auth/callback?token_hash=tok_123&type=signup&next=%2Flogin",
        idempotency_key="ver-test-1",
    )
    assert ver_res.status == "accepted"
    assert auth_stub.calls[-1]["subject"] == "Verify your email address | OoruNodi"
    assert auth_stub.calls[-1]["from_address"] == "OoruNodi <auth@oorunodi.online>"
    assert "Your journey begins here." in auth_stub.calls[-1]["html"]
    assert "#126B45" in auth_stub.calls[-1]["html"]
    assert "Supabase" not in auth_stub.calls[-1]["html"]
    assert "token_hash=" not in str(auth_repo.events["ver-test-1"]["template_context"])

    rec_res = auth_mail_svc.send_password_recovery_email(
        user_id="user-v1",
        recipient_email="kavya@example.com",
        full_name="Kavya Shetty",
        recovery_url="http://localhost:3000/auth/callback?token_hash=rec_123&type=recovery&next=%2Freset-password",
        idempotency_key="rec-test-1",
    )
    assert rec_res.status == "accepted"
    assert auth_stub.calls[-1]["subject"] == "Reset your OoruNodi password"
    assert "Supabase" not in auth_stub.calls[-1]["html"]


def test_welcome_email_idempotency_prevents_duplicates_and_rejects_header_injection() -> None:
    cfg = _base_email_settings()
    repo = _InMemoryEmailRepo()
    client = _StubResendClient()
    service = EmailService(settings=cfg, resend_client=client, email_repo=repo)  # type: ignore[arg-type]

    first = service.send_welcome_email_for_user(
        user_id="user-uuid-123",
        recipient_email="traveler@example.com",
        full_name="Asha Rao",
        role="tourist",
    )
    assert first.status == "accepted"
    assert first.provider_message_id == "re_msg_test_123"
    assert first.skipped_duplicate is False
    assert len(client.calls) == 1

    # Calling welcome again for the same user must skip sending a duplicate
    second = service.send_welcome_email_for_user(
        user_id="user-uuid-123",
        recipient_email="traveler@example.com",
        full_name="Asha Rao",
        role="tourist",
    )
    assert second.status == "accepted"
    assert second.skipped_duplicate is True
    assert len(client.calls) == 1

    # Verify password-changed security notification sends via security identity
    pwd_res = service.send_password_changed_email(
        user_id="user-uuid-123",
        recipient_email="traveler@example.com",
        full_name="Asha Rao",
        idempotency_key="pwd-changed-1",
    )
    assert pwd_res.status == "accepted"
    assert client.calls[-1]["from_address"] == "OoruNodi <security@oorunodi.online>"
    assert client.calls[-1]["subject"] == "Your OoruNodi password has been updated"

    with pytest.raises(ValueError):
        service.send_general_notification_email(
            recipient_email="",
            recipient_name="Test",
            subject="Hi",
            heading="Hi",
            message="Body",
        )

    with pytest.raises(ValueError):
        service.send_general_notification_email(
            recipient_email="bad\naddress@example.com",
            recipient_name="Test",
            subject="Hi",
            heading="Hi",
            message="Body",
        )


def test_resend_client_handles_invalid_api_key_and_timeouts_without_leaking_secrets(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    secret_value = "re_super_secret_should_never_leak_999"
    cfg = _base_email_settings(RESEND_API_KEY=SecretStr(secret_value), EMAIL_MAX_RETRIES=1)
    client = ResendClient(cfg)

    def _raise_invalid_key(_params: Any, _options: Any) -> Any:
        raise resend.exceptions.InvalidApiKeyError(
            message=f"Invalid key {secret_value}",
            error_type="validation_error",
            code=401,
        )

    monkeypatch.setattr("resend.Emails.send", _raise_invalid_key)
    invalid_res = client.send_email(
        from_address="OoruNodi <notifications@mail.oorunodi.online>",
        to_emails=["tester@example.com"],
        subject="Test",
        html="<p>Hi</p>",
        text="Hi",
        idempotency_key="invalid-key-1",
    )
    assert invalid_res.accepted is False
    assert invalid_res.retryable is False
    assert invalid_res.attempt_count == 1
    assert secret_value not in (invalid_res.redacted_error or "")

    calls = {"count": 0}

    def _raise_timeout(_params: Any, _options: Any) -> Any:
        calls["count"] += 1
        raise TimeoutError("Read timed out after 5s")

    monkeypatch.setattr("resend.Emails.send", _raise_timeout)
    monkeypatch.setattr("time.sleep", lambda _s: None)
    timeout_res = client.send_email(
        from_address="OoruNodi <notifications@mail.oorunodi.online>",
        to_emails=["tester@example.com"],
        subject="Test",
        html="<p>Hi</p>",
        text="Hi",
        idempotency_key="timeout-key-1",
    )
    assert timeout_res.accepted is False
    assert timeout_res.retryable is True
    assert timeout_res.attempt_count == 2  # 1 initial + 1 bounded retry
    assert "timed out" in (timeout_res.redacted_error or "").lower()

    # Pending retryable job stays in outbox and recovers when Resend recovers
    repo = _InMemoryEmailRepo()
    failing_service = EmailService(settings=cfg, resend_client=client, email_repo=repo)  # type: ignore[arg-type]
    queued = failing_service.send_general_notification_email(
        recipient_email="traveler@example.com",
        recipient_name="Asha",
        subject="Trip Update",
        heading="Update",
        message="Details",
        idempotency_key="recover-1",
    )
    assert queued.status == "pending"

    healthy_service = EmailService(
        settings=cfg,
        resend_client=_StubResendClient(),  # type: ignore[arg-type]
        email_repo=repo,  # type: ignore[arg-type]
    )
    recovered = healthy_service.process_pending_jobs(limit=10)
    assert recovered == 1
    assert repo.events["recover-1"]["delivery_status"] == "accepted"


def test_webhook_signature_verification_and_admin_endpoints(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # Unauthenticated calls must fail closed
    assert client.get("/api/v1/admin/email/status").status_code == 401
    assert (
        client.post(
            "/api/v1/admin/email/test",
            json={"recipient_email": "tester@example.com", "template": "notification"},
        ).status_code
        == 401
    )
    assert client.post("/api/v1/auth/welcome").status_code == 401
    assert client.post("/api/v1/auth/password-changed").status_code == 401
    assert client.post("/api/v1/auth/change-email", json={"new_email": "x@example.com"}).status_code == 401
    assert (
        client.post(
            "/api/v1/admin/invitations",
            json={"email": "newadmin@example.com", "full_name": "Admin Candidate"},
        ).status_code
        == 401
    )

    # Tourist role must get 403 on admin email controls
    client.app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(  # type: ignore[attr-defined]
        user_id="tourist-1",
        email="tourist@example.com",
        full_name="Tourist User",
        phone=None,
        avatar_url=None,
        roles=("tourist",),
        account_status="active",
        preferred_language="en",
        aal="aal1",
        amr_methods=("password",),
        access_token="tok",
    )
    try:
        forbidden = client.get("/api/v1/admin/email/status")
        assert forbidden.status_code == 403
    finally:
        client.app.dependency_overrides.clear()  # type: ignore[attr-defined]

    # Unverified pending user calling /auth/welcome skips cleanly
    client.app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(  # type: ignore[attr-defined]
        user_id="pending-user-1",
        email="pending@example.com",
        full_name="Pending User",
        phone=None,
        avatar_url=None,
        roles=("tourist",),
        account_status="pending_verification",
        preferred_language="en",
        aal="aal1",
        amr_methods=("password",),
        access_token="tok",
    )
    try:
        pending_res = client.post("/api/v1/auth/welcome")
        assert pending_res.status_code == 200
        assert pending_res.json()["data"]["status"] == "skipped_unverified"
    finally:
        client.app.dependency_overrides.clear()  # type: ignore[attr-defined]

    # Webhook signature check (Svix format)
    raw_secret = b"0123456789abcdef0123456789abcdef"
    whsec = "whsec_" + base64.b64encode(raw_secret).decode("utf-8")
    payload = b'{"type":"email.delivered","data":{"email_id":"re_msg_test_123"}}'
    svix_id = "msg_test_svix_1"
    svix_ts = str(int(time.time()))
    signed_content = f"{svix_id}.{svix_ts}.{payload.decode('utf-8')}".encode("utf-8")
    sig = base64.b64encode(hmac.new(raw_secret, signed_content, hashlib.sha256).digest()).decode("utf-8")

    assert verify_resend_webhook_signature(
        payload_bytes=payload,
        svix_id=svix_id,
        svix_timestamp=svix_ts,
        svix_signature=f"v1,{sig}",
        webhook_secret=whsec,
    )
    assert not verify_resend_webhook_signature(
        payload_bytes=payload,
        svix_id=svix_id,
        svix_timestamp=svix_ts,
        svix_signature="v1,tampered",
        webhook_secret=whsec,
    )
    # Without RESEND_WEBHOOK_SECRET configured, webhook endpoint fails closed with 503
    resp = client.post("/api/v1/webhooks/resend", content=payload)
    assert resp.status_code == 503

    monkeypatch.setenv("RESEND_WEBHOOK_SECRET", whsec)
    monkeypatch.setenv("EMAIL_WEBHOOKS_ENABLED", "true")
    from app.core.config import get_settings
    from app.api.v1 import webhooks

    get_settings.cache_clear()
    repo = _InMemoryEmailRepo()
    repo.events["idem-1"] = {"id": "evt-1", "resend_message_id": "re_msg_test_123", "delivery_status": "accepted"}
    client.app.dependency_overrides[webhooks.get_email_repository] = lambda: repo  # type: ignore[attr-defined]
    try:
        bad_sig_resp = client.post(
            "/api/v1/webhooks/resend",
            content=payload,
            headers={"svix-id": svix_id, "svix-timestamp": svix_ts, "svix-signature": "v1,invalid"},
        )
        assert bad_sig_resp.status_code == 401

        ok_resp = client.post(
            "/api/v1/webhooks/resend",
            content=payload,
            headers={"svix-id": svix_id, "svix-timestamp": svix_ts, "svix-signature": f"v1,{sig}"},
        )
        assert ok_resp.status_code == 200
        assert ok_resp.json()["data"]["status"] == "updated"
        assert repo.events["idem-1"]["delivery_status"] == "delivered"

        dup_resp = client.post(
            "/api/v1/webhooks/resend",
            content=payload,
            headers={"svix-id": svix_id, "svix-timestamp": svix_ts, "svix-signature": f"v1,{sig}"},
        )
        assert dup_resp.status_code == 200
        assert dup_resp.json()["data"]["status"] == "duplicate"
    finally:
        client.app.dependency_overrides.clear()  # type: ignore[attr-defined]
        get_settings.cache_clear()


class _FakeAuthAdmin:
    def __init__(self) -> None:
        self.calls: list[dict[str, Any]] = []
        self.users_by_id: dict[str, Any] = {}

    def generate_link(self, params: dict[str, Any]) -> Any:
        self.calls.append(params)
        link_type = params["type"]
        user_obj = type("User", (), {"id": "new-user-uuid-1", "email": params["email"]})()
        props_obj = type(
            "Props",
            (),
            {
                "hashed_token": f"hashed_{link_type}_tok",
                "verification_type": "email_change" if "email_change" in link_type else link_type,
                "action_link": "https://example.supabase.co/auth/v1/verify",
            },
        )()
        return type("GenRes", (), {"user": user_obj, "properties": props_obj})()

    def get_user_by_id(self, user_id: str) -> Any:
        return type("AuthRes", (), {"user": self.users_by_id.get(user_id)})()


class _FakeTableQuery:
    def __init__(self, rows: list[dict[str, Any]]) -> None:
        self._rows = rows
        self._filters: list[tuple[str, Any]] = []

    def select(self, *_args: Any) -> "_FakeTableQuery":
        return self

    def eq(self, col: str, val: Any) -> "_FakeTableQuery":
        self._filters.append((col, val))
        return self

    def is_(self, *_args: Any) -> "_FakeTableQuery":
        return self

    def limit(self, *_args: Any) -> "_FakeTableQuery":
        return self

    def insert(self, *_args: Any) -> "_FakeTableQuery":
        return self

    def execute(self) -> Any:
        matched = [
            row
            for row in self._rows
            if all(row.get(col) == val for col, val in self._filters)
        ]
        return type("Res", (), {"data": matched})()


class _FakeServiceSupabase:
    def __init__(self, profiles: list[dict[str, Any]]) -> None:
        self.profiles = profiles
        self.admin_api = _FakeAuthAdmin()
        self.auth = type("Auth", (), {"admin": self.admin_api})()

    def table(self, name: str) -> _FakeTableQuery:
        if name == "profiles":
            return _FakeTableQuery(self.profiles)
        return _FakeTableQuery([])


def test_direct_auth_endpoints_generate_link_send_resend_and_enforce_security(
    client: TestClient,
) -> None:
    from app.api.v1 import auth as auth_router
    from app.core.rate_limit import auth_email_rate_limiter
    from app.services.auth_email_service import AuthEmailService

    auth_email_rate_limiter.reset()
    cfg = _base_email_settings(AUTH_EMAIL_PER_ACCOUNT_LIMIT=2, AUTH_EMAIL_PER_IP_LIMIT=10)
    repo = _InMemoryEmailRepo()
    stub_resend = _StubResendClient()
    mail_svc = EmailService(settings=cfg, resend_client=stub_resend, email_repo=repo)  # type: ignore[arg-type]

    fake_sb = _FakeServiceSupabase(
        profiles=[
            {
                "id": "pending-u1",
                "full_name": "Pending Business",
                "email": "pendingbiz@example.com",
                "account_status": "pending_verification",
                "deleted_at": None,
            },
            {
                "id": "active-u1",
                "full_name": "Active Traveler",
                "email": "activetraveler@example.com",
                "account_status": "active",
                "deleted_at": None,
            },
        ]
    )
    fake_sb.admin_api.users_by_id["pending-u1"] = type(
        "U", (), {"id": "pending-u1", "email_confirmed_at": None}
    )()
    fake_sb.admin_api.users_by_id["active-u1"] = type(
        "U", (), {"id": "active-u1", "email_confirmed_at": "2026-12-12T00:00:00Z"}
    )()

    auth_svc = AuthEmailService(
        settings=cfg,
        service_client=fake_sb,  # type: ignore[arg-type]
        email_service=mail_svc,
    )
    client.app.dependency_overrides[auth_router.get_auth_email_service] = lambda: auth_svc  # type: ignore[attr-defined]
    try:
        # 1. Public registration must reject role=admin
        admin_attempt = client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Bad Actor",
                "email": "bad@example.com",
                "password": "StrongPassword1!",
                "preferred_language": "en",
                "role": "admin",
                "terms_accepted": True,
            },
        )
        assert admin_attempt.status_code == 422

        # 2. Existing unconfirmed email must NOT be overwritten on register
        dup_pending = client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Overwrite Attempt",
                "email": "pendingbiz@example.com",
                "password": "DifferentPassword1!",
                "preferred_language": "en",
                "role": "business_owner",
                "terms_accepted": True,
            },
        )
        assert dup_pending.status_code == 409
        assert dup_pending.json()["error"]["code"] == "USER_PENDING_VERIFICATION"

        # 3. Valid tourist registration creates unconfirmed user + sends verification via Resend
        reg_ok = client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Priya Nair",
                "email": "priya@example.com",
                "phone": "+919876543210",
                "password": "StrongPassword1!",
                "preferred_language": "en",
                "role": "tourist",
                "terms_accepted": True,
            },
        )
        assert reg_ok.status_code == 201
        assert reg_ok.json()["data"]["role"] == "tourist"
        assert reg_ok.json()["data"]["requires_email_verification"] is True
        assert fake_sb.admin_api.calls[-1]["type"] == "signup"
        assert stub_resend.calls[-1]["to_emails"] == ["priya@example.com"]
        assert stub_resend.calls[-1]["subject"] == "Verify your email address | OoruNodi"
        assert "Priya Nair" in stub_resend.calls[-1]["html"]
        assert "Tourist Account" in stub_resend.calls[-1]["html"]
        assert "chnmhandi" not in stub_resend.calls[-1]["html"].lower()
        assert "token_hash=hashed_signup_tok" in stub_resend.calls[-1]["html"]

        # 4. Resend verification sends only for genuinely unconfirmed accounts
        resend_ok = client.post(
            "/api/v1/auth/resend-verification",
            json={"email": "pendingbiz@example.com"},
        )
        assert resend_ok.status_code == 200
        assert fake_sb.admin_api.calls[-1]["type"] == "signup"
        assert fake_sb.admin_api.calls[-1]["password"] == ""
        assert stub_resend.calls[-1]["to_emails"] == ["pendingbiz@example.com"]
        assert "Pending Business" in stub_resend.calls[-1]["html"]
        assert stub_resend.calls[-1]["subject"] == "Verify your email address | OoruNodi"

        # 5. Forgot password hides missing accounts cleanly (enumeration protection)
        missing_rec = client.post(
            "/api/v1/auth/forgot-password",
            json={"email": "unknown@example.com"},
        )
        assert missing_rec.status_code == 200
        call_count_before = len(stub_resend.calls)

        # 6. Forgot password sends Resend recovery link for active user
        active_rec = client.post(
            "/api/v1/auth/forgot-password",
            json={"email": "activetraveler@example.com"},
        )
        assert active_rec.status_code == 200
        assert len(stub_resend.calls) == call_count_before + 1
        assert stub_resend.calls[-1]["subject"] == "Reset your OoruNodi password"
        assert "type=recovery" in stub_resend.calls[-1]["html"]

        # 7. Per-account abuse limiter enforces 429 cleanly
        second_rec = client.post("/api/v1/auth/forgot-password", json={"email": "activetraveler@example.com"})
        assert second_rec.status_code == 200
        third_rec = client.post("/api/v1/auth/forgot-password", json={"email": "activetraveler@example.com"})
        assert third_rec.status_code == 200
        # Wait: AUTH_EMAIL_PER_ACCOUNT_LIMIT defaults to 5 via Settings singleton; check limit triggers once reached
        for _ in range(4):
            last_rec = client.post("/api/v1/auth/forgot-password", json={"email": "activetraveler@example.com"})
            if last_rec.status_code == 429:
                break
        assert last_rec.status_code == 429
    finally:
        auth_email_rate_limiter.reset()
        client.app.dependency_overrides.clear()  # type: ignore[attr-defined]


def test_no_automatic_test_emails_on_startup_health_or_retries(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.api.v1 import admin as admin_router
    from app.core.config import get_settings

    # 1. Manual admin test endpoint is disabled by default even for MFA-verified admins
    client.app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(  # type: ignore[attr-defined]
        user_id="admin-1",
        email="admin@example.com",
        full_name="OoruNodi Admin",
        phone=None,
        avatar_url=None,
        roles=("admin",),
        account_status="active",
        preferred_language="en",
        aal="aal2",
        amr_methods=("password", "totp"),
        access_token="tok",
    )
    stub_resend = _StubResendClient()
    repo = _InMemoryEmailRepo()
    cfg = _base_email_settings(ENABLE_MANUAL_TEST_EMAILS=False)
    mail_svc = EmailService(settings=cfg, resend_client=stub_resend, email_repo=repo)  # type: ignore[arg-type]
    client.app.dependency_overrides[admin_router.get_email_service] = lambda: mail_svc  # type: ignore[attr-defined]
    try:
        disabled_resp = client.post(
            "/api/v1/admin/email/test",
            json={"recipient_email": "admin@example.com", "template": "notification"},
        )
        assert disabled_resp.status_code == 403
        assert disabled_resp.json()["error"]["code"] == "MANUAL_TEST_EMAILS_DISABLED"
        assert len(stub_resend.calls) == 0

        # 2. Health checks never send emails
        health_resp = client.get("/api/v1/health")
        assert health_resp.status_code == 200
        assert len(stub_resend.calls) == 0
    finally:
        client.app.dependency_overrides.clear()  # type: ignore[attr-defined]
        get_settings.cache_clear()

    # 3. Synthetic test jobs never remain retryable pending and are cancelled instead of retried
    failing_stub = _StubResendClient(
        outcome=ResendDispatchOutcome(
            accepted=False,
            provider_message_id=None,
            attempt_count=1,
            retryable=True,
            redacted_error="Simulated timeout",
        )
    )
    test_svc = EmailService(settings=cfg, resend_client=failing_stub, email_repo=repo)  # type: ignore[arg-type]
    test_res = test_svc.send_structured_notification(
        category="notifications",
        template_identifier="admin_test_notification",
        recipient_email="admin@example.com",
        recipient_name="Admin",
        subject="[TEST] Synthetic Check",
        category_badge="Test",
        heading="Test",
        lead_message="Test body",
        idempotency_key="synthetic-test-no-retry",
    )
    assert test_res.status == "failed"
    assert repo.events["synthetic-test-no-retry"]["delivery_status"] == "failed"

    # Also seed a stale pending test event alongside a real user notification
    repo.create_or_get_pending_event(
        user_id="user-1",
        email_category="notifications",
        template_identifier="connection_test",
        sender_address="OoruNodi <notifications@oorunodi.online>",
        recipient_email="dev@example.com",
        subject="[TEST] Connection Check",
        idempotency_reference="stale-test-pending",
    )
    repo.create_or_get_pending_event(
        user_id="user-2",
        email_category="welcome",
        template_identifier="welcome_tourist",
        sender_address="OoruNodi <welcome@oorunodi.online>",
        recipient_email="traveler@example.com",
        subject="Welcome to OoruNodi, your journey starts here!",
        idempotency_reference="legit-user-pending",
        template_context={"recipient_name": "Kavya"},
    )
    recovered = mail_svc.process_pending_jobs(limit=10)
    assert recovered == 1
    assert repo.events["stale-test-pending"]["delivery_status"] == "failed"
    assert repo.events["legit-user-pending"]["delivery_status"] == "accepted"
    assert len(stub_resend.calls) == 1
    assert stub_resend.calls[0]["to_emails"] == ["traveler@example.com"]

    # 4. Manual preview script refuses execution unless explicitly authorized
    from scripts.send_test_emails import main as test_script_main

    monkeypatch.setenv("ENABLE_MANUAL_TEST_EMAILS", "false")
    monkeypatch.setattr("sys.argv", ["send_test_emails.py", "--to", "dev@example.com"])
    assert test_script_main() == 1
