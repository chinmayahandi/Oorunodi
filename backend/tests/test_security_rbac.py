"""Automated JWT, RBAC, MFA, suspension, and security header tests."""

import time
from typing import Any

from fastapi.testclient import TestClient
import jwt
import pytest

from app.api.v1.admin import get_audit_repository
from app.api.v1.businesses import get_business_repository
from app.core.config import get_settings
from app.core.permissions import get_user_repository
from app.core.rate_limit import admin_rate_limiter, auth_rate_limiter, upload_rate_limiter
from app.main import create_application

TEST_JWT_SECRET = "test-only-hs256-signing-secret-with-32-plus-bytes"
TEST_SUPABASE_URL = "https://example-project.supabase.co"


def _make_token(
    *,
    user_id: str,
    email: str = "user@example.com",
    aal: str = "aal1",
    exp_offset: int = 3600,
    aud: str = "authenticated",
    iss: str = f"{TEST_SUPABASE_URL}/auth/v1",
    secret: str = TEST_JWT_SECRET,
) -> str:
    payload: dict[str, Any] = {
        "sub": user_id,
        "email": email,
        "aud": aud,
        "iss": iss,
        "aal": aal,
        "exp": int(time.time()) + exp_offset,
        "amr": [{"method": "totp" if aal == "aal2" else "password"}],
    }
    return jwt.encode(payload, secret, algorithm="HS256")


class FakeUserRepository:
    def __init__(self, users: dict[str, dict[str, Any]]) -> None:
        self.users = users

    def get_user_security_context(self, user_id: str) -> dict[str, Any] | None:
        return self.users.get(user_id)

    def update_profile_and_preferences(self, **_kwargs: Any) -> dict[str, Any] | None:
        return self.users.get("tourist-1")

    def get_tourist_profile(self, user_id: str) -> dict[str, Any] | None:
        return {"user_id": user_id, "home_city": "Mysuru", "travel_interests": ["Heritage"]}

    def upsert_tourist_profile(self, user_id: str, updates: dict[str, Any]) -> dict[str, Any]:
        return {"user_id": user_id, **updates}


class FakeBusinessRepository:
    def get_owned_businesses(self, _owner_user_id: str) -> list[dict[str, Any]]:
        return []

    def user_owns_business(self, **_kwargs: Any) -> bool:
        return False


class FakeAuditRepository:
    def __init__(self) -> None:
        self.events: list[dict[str, Any]] = []

    def record_event(self, **kwargs: Any) -> None:
        self.events.append(kwargs)


@pytest.fixture
def rbac_client(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("SUPABASE_URL", TEST_SUPABASE_URL)
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test_key")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "sb_secret_test_key")
    monkeypatch.setenv("SUPABASE_JWT_SECRET", TEST_JWT_SECRET)
    get_settings.cache_clear()
    auth_rate_limiter.reset()
    admin_rate_limiter.reset()
    upload_rate_limiter.reset()

    users = {
        "tourist-1": {
            "id": "tourist-1",
            "full_name": "Kavya Tourist",
            "email": "kavya@example.com",
            "phone": "+919876543210",
            "avatar_url": None,
            "preferred_language": "en",
            "account_status": "active",
            "roles": ["tourist"],
        },
        "owner-1": {
            "id": "owner-1",
            "full_name": "Raghav Host",
            "email": "raghav@example.com",
            "phone": "+919876543211",
            "avatar_url": None,
            "preferred_language": "kn",
            "account_status": "active",
            "roles": ["business_owner"],
        },
        "admin-1": {
            "id": "admin-1",
            "full_name": "Portal Admin",
            "email": "admin@example.com",
            "phone": None,
            "avatar_url": None,
            "preferred_language": "en",
            "account_status": "active",
            "roles": ["admin"],
        },
        "suspended-1": {
            "id": "suspended-1",
            "full_name": "Suspended User",
            "email": "suspended@example.com",
            "phone": None,
            "avatar_url": None,
            "preferred_language": "en",
            "account_status": "suspended",
            "roles": ["tourist"],
        },
    }

    fake_user_repo = FakeUserRepository(users)
    fake_business_repo = FakeBusinessRepository()
    fake_audit_repo = FakeAuditRepository()

    app = create_application()
    app.dependency_overrides[get_user_repository] = lambda: fake_user_repo
    app.dependency_overrides[get_business_repository] = lambda: fake_business_repo
    app.dependency_overrides[get_audit_repository] = lambda: fake_audit_repo

    with TestClient(app) as client:
        yield client, fake_audit_repo

    app.dependency_overrides.clear()
    get_settings.cache_clear()


def test_unauthenticated_and_invalid_tokens_rejected(rbac_client) -> None:
    client, _ = rbac_client

    for path in (
        "/api/v1/auth/me",
        "/api/v1/users/me",
        "/api/v1/tourists/me",
        "/api/v1/businesses/onboarding-status",
        "/api/v1/admin/me",
    ):
        assert client.get(path).status_code == 401

    expired = _make_token(user_id="tourist-1", exp_offset=-60)
    res_exp = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {expired}"})
    assert res_exp.status_code == 401
    assert res_exp.json()["error"]["code"] == "TOKEN_EXPIRED"

    bad_sig = _make_token(user_id="tourist-1", secret="wrong-secret-01234567890123456789")
    res_bad = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {bad_sig}"})
    assert res_bad.status_code == 401
    assert res_bad.json()["error"]["code"] == "INVALID_TOKEN"


def test_suspended_account_is_blocked(rbac_client) -> None:
    client, _ = rbac_client
    token = _make_token(user_id="suspended-1")
    res = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 403
    assert res.json()["error"]["code"] == "ACCOUNT_SUSPENDED"


def test_role_permissions_matrix_and_admin_mfa(rbac_client) -> None:
    client, audit_repo = rbac_client

    tourist_token = _make_token(user_id="tourist-1")
    owner_token = _make_token(user_id="owner-1")
    admin_aal1 = _make_token(user_id="admin-1", aal="aal1")
    admin_aal2 = _make_token(user_id="admin-1", aal="aal2")

    # Tourist allowed on tourist endpoints, blocked on business/admin
    assert (
        client.get("/api/v1/tourists/me", headers={"Authorization": f"Bearer {tourist_token}"}).status_code
        == 200
    )
    assert (
        client.get(
            "/api/v1/businesses/onboarding-status",
            headers={"Authorization": f"Bearer {tourist_token}"},
        ).status_code
        == 403
    )
    assert (
        client.get("/api/v1/admin/me", headers={"Authorization": f"Bearer {tourist_token}"}).status_code
        == 403
    )

    # Business owner allowed on onboarding status, sees onboarding_required=True
    biz_res = client.get(
        "/api/v1/businesses/onboarding-status",
        headers={"Authorization": f"Bearer {owner_token}"},
    )
    assert biz_res.status_code == 200
    assert biz_res.json()["data"]["onboarding_required"] is True
    assert (
        client.get("/api/v1/tourists/me", headers={"Authorization": f"Bearer {owner_token}"}).status_code
        == 403
    )

    # Admin without MFA (aal1) rejected; Admin with MFA (aal2) succeeds and logs audit event
    no_mfa_res = client.get("/api/v1/admin/me", headers={"Authorization": f"Bearer {admin_aal1}"})
    assert no_mfa_res.status_code == 403
    assert no_mfa_res.json()["error"]["code"] == "MFA_REQUIRED"

    mfa_res = client.get(
        "/api/v1/admin/access-check", headers={"Authorization": f"Bearer {admin_aal2}"}
    )
    assert mfa_res.status_code == 200
    assert mfa_res.json()["data"]["mfa_verified"] is True
    assert any(ev["event_type"] == "admin_access_verified" for ev in audit_repo.events)


def test_security_headers_present_on_responses(rbac_client) -> None:
    client, _ = rbac_client
    res = client.get("/")
    assert res.headers.get("X-Content-Type-Options") == "nosniff"
    assert res.headers.get("X-Frame-Options") == "DENY"


def test_clock_skew_leeway_and_wrong_issuer_rejected(rbac_client) -> None:
    from app.core.security import SupabaseJWTVerifier

    client, _ = rbac_client
    verifier = SupabaseJWTVerifier()

    # Token with iat 5s ahead (within 30s leeway) succeeds
    slight_skew_token = jwt.encode(
        {
            "sub": "tourist-1",
            "aud": "authenticated",
            "iss": f"{TEST_SUPABASE_URL}/auth/v1",
            "iat": int(time.time()) + 5,
            "exp": int(time.time()) + 3600,
        },
        TEST_JWT_SECRET,
        algorithm="HS256",
    )
    claims = verifier.verify_access_token(slight_skew_token)
    assert claims.user_id == "tourist-1"
    assert (
        client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {slight_skew_token}"}).status_code
        == 200
    )

    # Token with iat 120s ahead (beyond 30s leeway) rejected cleanly
    far_future_token = jwt.encode(
        {
            "sub": "tourist-1",
            "aud": "authenticated",
            "iss": f"{TEST_SUPABASE_URL}/auth/v1",
            "iat": int(time.time()) + 120,
            "exp": int(time.time()) + 3600,
        },
        TEST_JWT_SECRET,
        algorithm="HS256",
    )
    res_skew = client.get(
        "/api/v1/auth/me", headers={"Authorization": f"Bearer {far_future_token}"}
    )
    assert res_skew.status_code == 401
    assert res_skew.json()["error"]["code"] == "TOKEN_CLOCK_SKEW"

    # Token from another Supabase project (issuer mismatch) rejected
    other_project_token = _make_token(
        user_id="tourist-1", iss="https://other-project.supabase.co/auth/v1"
    )
    res_other = client.get(
        "/api/v1/auth/me", headers={"Authorization": f"Bearer {other_project_token}"}
    )
    assert res_other.status_code == 401
    assert res_other.json()["error"]["code"] == "INVALID_TOKEN"


def test_es256_jwks_verification_with_ec_key(monkeypatch: pytest.MonkeyPatch) -> None:
    from cryptography.hazmat.primitives.asymmetric import ec
    from app.core.security import SupabaseJWTVerifier

    monkeypatch.setenv("SUPABASE_URL", TEST_SUPABASE_URL)
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "sb_pub")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "sb_srv")
    monkeypatch.setenv("SUPABASE_JWT_SECRET", "")
    get_settings.cache_clear()

    private_key = ec.generate_private_key(ec.SECP256R1())
    public_key = private_key.public_key()

    token = jwt.encode(
        {
            "sub": "ec-user-1",
            "email": "ec@example.com",
            "aud": "authenticated",
            "iss": f"{TEST_SUPABASE_URL}/auth/v1",
            "aal": "aal1",
            "iat": int(time.time()) + 3,
            "exp": int(time.time()) + 3600,
        },
        private_key,
        algorithm="ES256",
        headers={"kid": "test-ec-kid"},
    )

    class FakeSigningKey:
        key = public_key

    class FakeJWKClient:
        def get_signing_key_from_jwt(self, _tok: str) -> FakeSigningKey:
            return FakeSigningKey()

    verifier = SupabaseJWTVerifier()
    monkeypatch.setattr(verifier, "_get_jwk_client", lambda **_kw: FakeJWKClient())
    claims = verifier.verify_access_token(token)
    assert claims.user_id == "ec-user-1"
    assert claims.email == "ec@example.com"
    get_settings.cache_clear()
