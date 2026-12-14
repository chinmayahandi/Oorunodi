"""Tests for Cloudinary file validation, folder structure, private documents, and reconciliation."""

from typing import Any

from fastapi.testclient import TestClient
import jwt
import pytest

from app.api.v1.storage import get_storage_service
from app.core.config import get_settings
from app.core.permissions import get_user_repository
from app.core.rate_limit import upload_rate_limiter
from app.integrations import cloudinary as cld_mod
from app.integrations.cloudinary import (
    build_cloudinary_folder,
    validate_upload_payload,
)
from app.main import create_application
from app.services.storage_service import StorageService

TEST_JWT_SECRET = "test-only-hs256-signing-secret-with-32-plus-bytes"
TEST_SUPABASE_URL = "https://example-project.supabase.co"
VALID_JPEG_BYTES = b"\xff\xd8\xff\xe0" + b"0" * 64
VALID_PDF_BYTES = b"%PDF-1.7\n1 0 obj\n<<>>\nendobj\n"


def _make_token(user_id: str, aal: str = "aal1") -> str:
    return jwt.encode(
        {
            "sub": user_id,
            "aud": "authenticated",
            "iss": f"{TEST_SUPABASE_URL}/auth/v1",
            "aal": aal,
            "exp": 4102444800,
        },
        TEST_JWT_SECRET,
        algorithm="HS256",
    )


def test_file_validation_and_folder_paths() -> None:
    # Valid JPEG for profile
    ok_img = validate_upload_payload(
        filename="../../my photo!.jpg",
        content_type="image/jpeg",
        content=VALID_JPEG_BYTES,
        scope="user_profile",
    )
    assert ok_img.detected_mime == "image/jpeg"
    assert ".." not in ok_img.sanitized_filename

    # Reject dangerous executable / SVG
    with pytest.raises(Exception) as exc_exe:
        validate_upload_payload(
            filename="payload.exe",
            content_type="application/octet-stream",
            content=b"MZ" + b"0" * 20,
            scope="business_document",
        )
    assert exc_exe.value.code == "UNSAFE_FILE_TYPE"

    # Reject mismatched magic bytes
    with pytest.raises(Exception) as exc_sig:
        validate_upload_payload(
            filename="fake.pdf",
            content_type="application/pdf",
            content=b"<html><script>alert(1)</script></html>",
            scope="business_document",
        )
    assert exc_sig.value.code == "INVALID_FILE_SIGNATURE"

    # Enforce 5 MB limit on profile photos
    with pytest.raises(Exception) as exc_size:
        validate_upload_payload(
            filename="huge.jpg",
            content_type="image/jpeg",
            content=VALID_JPEG_BYTES + b"0" * (5 * 1024 * 1024),
            scope="user_profile",
        )
    assert exc_size.value.code == "FILE_TOO_LARGE"

    # UUID-based folder paths without PII
    assert (
        build_cloudinary_folder(scope="user_profile", user_id="user-uuid-1")
        == "oorunodi/users/user-uuid-1/profile"
    )
    assert (
        build_cloudinary_folder(
            scope="business_document",
            user_id="owner-uuid-1",
            business_id="biz-uuid-1",
            document_type="licence",
        )
        == "oorunodi/businesses/biz-uuid-1/documents/licences"
    )


class InMemoryStorageRepo:
    def __init__(self, fail_insert: bool = False) -> None:
        self.fail_insert = fail_insert
        self.assets: dict[str, dict[str, Any]] = {}
        self.documents: list[dict[str, Any]] = []
        self.service_images: list[dict[str, Any]] = []

    def insert_media_asset(self, payload: dict[str, Any]) -> dict[str, Any]:
        if self.fail_insert:
            raise RuntimeError("Simulated DB persistence failure")
        row = {"id": f"asset-{len(self.assets) + 1}", **payload}
        self.assets[row["id"]] = row
        return row

    def insert_business_document(self, payload: dict[str, Any]) -> dict[str, Any]:
        self.documents.append(payload)
        return {"id": f"doc-{len(self.documents)}", **payload}

    def sync_service_image(self, **kwargs: Any) -> dict[str, Any]:
        self.service_images.append(kwargs)
        return {"id": f"svc-img-{len(self.service_images)}", **kwargs}

    def get_media_asset_by_id(self, asset_id: str) -> dict[str, Any] | None:
        return self.assets.get(asset_id)


class InMemoryBusinessRepo:
    def __init__(self, owned: dict[str, set[str]]) -> None:
        self.owned = owned

    def user_owns_business(self, *, owner_user_id: str, business_id: str) -> bool:
        return business_id in self.owned.get(owner_user_id, set())


class InMemoryUserRepo:
    def __init__(self, users: dict[str, dict[str, Any]]) -> None:
        self.users = users

    def get_user_security_context(self, user_id: str) -> dict[str, Any] | None:
        return self.users.get(user_id)

    def update_avatar_reference(self, **_kwargs: Any) -> None:
        return None


class InMemoryAuditRepo:
    def __init__(self) -> None:
        self.events: list[dict[str, Any]] = []

    def record_event(self, **kwargs: Any) -> None:
        self.events.append(kwargs)


@pytest.fixture
def storage_test_env(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("SUPABASE_URL", TEST_SUPABASE_URL)
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "sb_pub")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "sb_srv")
    monkeypatch.setenv("SUPABASE_JWT_SECRET", TEST_JWT_SECRET)
    monkeypatch.setenv("CLOUDINARY_CLOUD_NAME", "demo-cloud")
    monkeypatch.setenv("CLOUDINARY_API_KEY", "123456")
    monkeypatch.setenv("CLOUDINARY_API_SECRET", "top-secret-key")
    get_settings.cache_clear()
    upload_rate_limiter.reset()

    users = {
        "owner-1": {
            "id": "owner-1",
            "full_name": "Owner One",
            "email": "owner1@example.com",
            "phone": None,
            "avatar_url": None,
            "preferred_language": "en",
            "account_status": "active",
            "roles": ["business_owner"],
        },
        "tourist-1": {
            "id": "tourist-1",
            "full_name": "Tourist One",
            "email": "tourist1@example.com",
            "phone": None,
            "avatar_url": None,
            "preferred_language": "en",
            "account_status": "active",
            "roles": ["tourist"],
        },
        "admin-1": {
            "id": "admin-1",
            "full_name": "Admin One",
            "email": "admin@example.com",
            "phone": None,
            "avatar_url": None,
            "preferred_language": "en",
            "account_status": "active",
            "roles": ["admin"],
        },
    }

    storage_repo = InMemoryStorageRepo()
    business_repo = InMemoryBusinessRepo({"owner-1": {"biz-1"}})
    user_repo = InMemoryUserRepo(users)
    audit_repo = InMemoryAuditRepo()
    service = StorageService(
        storage_repo=storage_repo,
        business_repo=business_repo,
        user_repo=user_repo,
        audit_repo=audit_repo,
    )

    destroyed: list[str] = []

    def fake_upload(_content: bytes, **kwargs: Any) -> dict[str, Any]:
        return {
            "asset_id": "cld-asset-1",
            "public_id": f"{kwargs['folder']}/{kwargs['public_id']}",
            "type": kwargs["type"],
            "format": "pdf" if kwargs["resource_type"] == "raw" else "jpg",
            "bytes": len(_content),
            "secure_url": "https://res.cloudinary.com/demo-cloud/authenticated/sample.pdf",
        }

    def fake_destroy(public_id: str, **_kwargs: Any) -> dict[str, Any]:
        destroyed.append(public_id)
        return {"result": "ok"}

    def fake_private_download(public_id: str, *_args: Any, **kwargs: Any) -> str:
        return f"https://api.cloudinary.com/v1_1/demo-cloud/raw/download?public_id={public_id}&expires_at={kwargs['expires_at']}"

    monkeypatch.setattr(cld_mod.cloudinary.uploader, "upload", fake_upload)
    monkeypatch.setattr(cld_mod.cloudinary.uploader, "destroy", fake_destroy)
    monkeypatch.setattr(cld_mod.cloudinary.utils, "private_download_url", fake_private_download)

    app = create_application()
    app.dependency_overrides[get_user_repository] = lambda: user_repo
    app.dependency_overrides[get_storage_service] = lambda: service

    with TestClient(app) as client:
        yield client, storage_repo, destroyed, audit_repo

    app.dependency_overrides.clear()
    get_settings.cache_clear()


def test_private_document_upload_access_and_reconciliation(storage_test_env) -> None:
    client, storage_repo, destroyed, audit_repo = storage_test_env
    owner_token = _make_token("owner-1")
    tourist_token = _make_token("tourist-1")
    admin_token = _make_token("admin-1", aal="aal2")

    # 1. Owner uploads private PDF business document -> never exposes public URL
    upload_res = client.post(
        "/api/v1/storage/upload",
        headers={"Authorization": f"Bearer {owner_token}"},
        data={"scope": "business_document", "business_id": "biz-1", "document_type": "registration"},
        files={"file": ("gst-cert.pdf", VALID_PDF_BYTES, "application/pdf")},
    )
    assert upload_res.status_code == 200
    asset = upload_res.json()["data"]
    assert asset["delivery_type"] == "authenticated"
    assert asset["is_private_document"] is True
    assert asset["secure_url"] is None
    asset_id = asset["id"]

    # 2. Unrelated tourist cannot read private asset or request signed URL
    assert (
        client.get(
            f"/api/v1/storage/assets/{asset_id}",
            headers={"Authorization": f"Bearer {tourist_token}"},
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/v1/storage/assets/{asset_id}/access-url",
            headers={"Authorization": f"Bearer {tourist_token}"},
        ).status_code
        == 403
    )

    # 3. MFA-verified admin can issue short-lived signed access URL & event is audited
    admin_url_res = client.post(
        f"/api/v1/storage/assets/{asset_id}/access-url",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={"ttl_seconds": 300},
    )
    assert admin_url_res.status_code == 200
    assert "expires_at=" in admin_url_res.json()["data"]["access_url"]
    assert any(ev["event_type"] == "private_document_url_issued" for ev in audit_repo.events)

    # 3b. Service cover upload maps DB asset_scope to service_image and records cover folder
    svc_cover_res = client.post(
        "/api/v1/storage/upload",
        headers={"Authorization": f"Bearer {owner_token}"},
        data={"scope": "service_cover", "business_id": "biz-1", "service_id": "svc-1"},
        files={"file": ("villa.jpg", VALID_JPEG_BYTES, "image/jpeg")},
    )
    assert svc_cover_res.status_code == 200
    svc_asset = svc_cover_res.json()["data"]
    assert svc_asset["asset_scope"] == "service_image"
    assert svc_asset["folder_path"].endswith("/businesses/biz-1/services/svc-1/cover")
    assert len(storage_repo.service_images) == 1
    assert storage_repo.service_images[0]["image_role"] == "cover"

    # 4. Simulate DB insert failure -> unlinked Cloudinary upload is reconciled (destroyed)
    storage_repo.fail_insert = True
    fail_res = client.post(
        "/api/v1/storage/upload",
        headers={"Authorization": f"Bearer {owner_token}"},
        data={"scope": "business_document", "business_id": "biz-1", "document_type": "identity"},
        files={"file": ("doc.pdf", VALID_PDF_BYTES, "application/pdf")},
    )
    assert fail_res.status_code == 500
    assert len(destroyed) == 1
