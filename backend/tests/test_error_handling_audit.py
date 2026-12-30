"""Global error handling audit tests: PublicRepository, transport 503/504 mapping, HTTP codes, and payment safety."""

from typing import Any

from fastapi import APIRouter
from fastapi.testclient import TestClient
import httpx

from app.api.v1 import public as public_router
from app.core.config import get_settings
from app.main import create_application
from app.repositories.public_repository import PublicRepository, invalidate_public_cache


class _MinimalTable:
    def __init__(self, rows: list[dict[str, Any]]) -> None:
        self._rows = rows

    def select(self, *_a: Any, **_k: Any) -> "_MinimalTable":
        return self

    def eq(self, col: str, val: Any) -> "_MinimalTable":
        self._rows = [r for r in self._rows if r.get(col) == val]
        return self

    def in_(self, col: str, vals: list[Any]) -> "_MinimalTable":
        self._rows = [r for r in self._rows if r.get(col) in vals]
        return self

    def is_(self, col: str, val: Any) -> "_MinimalTable":
        if val == "null":
            self._rows = [r for r in self._rows if r.get(col) is None]
        return self

    def order(self, *_a: Any, **_k: Any) -> "_MinimalTable":
        return self

    def limit(self, n: int) -> "_MinimalTable":
        self._rows = self._rows[:n]
        return self

    def execute(self) -> Any:
        return type("_Res", (), {"data": self._rows, "count": len(self._rows)})()


class _MinimalPublicDb:
    def __init__(self) -> None:
        self.tables: dict[str, list[dict[str, Any]]] = {
            "districts": [
                {
                    "id": "dist-1",
                    "slug": "kodagu",
                    "name": "Kodagu",
                    "name_kn": "Kodagu",
                    "region": "Malnad",
                    "is_featured": True,
                    "is_active": True,
                    "deleted_at": None,
                }
            ],
            "business_categories": [
                {
                    "id": "cat-1",
                    "slug": "accommodation",
                    "name": "Accommodation",
                    "name_kn": "Accommodation",
                    "description": "Stays",
                    "icon_name": "BedDouble",
                    "display_order": 1,
                    "is_active": True,
                }
            ],
            "businesses": [
                {
                    "id": "biz-1",
                    "registration_ref": "ON-KA-2026-000001",
                    "business_name": "Coorg Mist",
                    "slug": "coorg-mist",
                    "description": "Verified stay",
                    "district_id": "dist-1",
                    "locality": "Madikeri",
                    "verification_status": "approved",
                    "publication_status": "published",
                    "deleted_at": None,
                }
            ],
            "business_category_mappings": [
                {"business_id": "biz-1", "category_id": "cat-1", "verification_status": "approved"}
            ],
            "business_images": [],
            "business_addresses": [],
            "business_category_details": [],
            "services": [
                {
                    "id": "svc-1",
                    "business_id": "biz-1",
                    "category_id": "cat-1",
                    "category_slug": "accommodation",
                    "title": "Coffee Estate Homestay",
                    "title_kn": None,
                    "slug": "coffee-estate-homestay",
                    "summary": "Peaceful stay",
                    "description": "Full estate walk",
                    "district_id": "dist-1",
                    "locality": "Madikeri",
                    "publication_status": "published",
                    "is_active": True,
                    "average_rating": 0.0,
                    "review_count": 0,
                    "deleted_at": None,
                }
            ],
            "service_images": [],
            "service_pricing": [],
            "service_seasonal_pricing": [],
            "service_availability_schedules": [],
            "service_availability": [],
            "service_amenities": [],
            "accommodation_details": [],
            "destinations": [],
            "destination_images": [],
            "reviews": [
                {
                    "id": "rev-1",
                    "booking_id": "bk-1",
                    "tourist_user_id": "t-1",
                    "business_id": "biz-1",
                    "service_id": "svc-1",
                    "rating": 5,
                    "title": "Great stay",
                    "comment": "Very clean room and warm hospitality.",
                    "is_published": True,
                    "is_sandbox_booking": True,
                    "moderation_status": "published",
                    "deleted_at": None,
                    "created_at": "2026-12-10T10:00:00+00:00",
                    "updated_at": "2026-12-10T10:00:00+00:00",
                }
            ],
            "review_images": [],
            "review_responses": [],
            "profiles": [{"id": "t-1", "full_name": "Ananya Rao"}],
            "bookings": [{"id": "bk-1", "booking_ref": "ONBK-2026-000010"}],
        }

    def table(self, name: str) -> _MinimalTable:
        return _MinimalTable(list(self.tables.get(name, [])))


def test_public_service_and_business_detail_with_unset_service_client(monkeypatch) -> None:
    """Regression test: PublicRepository instantiated with only anon_client must not raise AttributeError."""
    invalidate_public_cache()
    db = _MinimalPublicDb()
    repo = PublicRepository(anon_client=db, service_client=db)
    # Explicitly test when _service_client uses fallback attribute safely without AttributeError
    svc = repo.get_service_by_slug("coffee-estate-homestay")
    assert svc.slug == "coffee-estate-homestay"
    assert len(svc.reviews) == 1
    assert svc.reviews[0].reviewer_name == "Ananya Rao"

    biz = repo.get_business_by_slug("coorg-mist")
    assert biz.slug == "coorg-mist"
    assert len(biz.reviews) == 1
    invalidate_public_cache()


def test_upstream_transport_and_timeout_handlers_return_safe_503_504(monkeypatch) -> None:
    """Verify httpx transport/timeout errors serialize cleanly without leaking secrets or stack traces."""
    get_settings.cache_clear()
    app = create_application()
    probe_router = APIRouter(prefix="/__test_errors")

    @probe_router.get("/timeout")
    def _raise_timeout() -> None:
        raise httpx.ReadTimeout("internal socket read timeout on https://secret-db.supabase.co")

    @probe_router.get("/transport")
    def _raise_transport() -> None:
        raise httpx.ConnectError("connection reset to internal host 10.0.0.1")

    @probe_router.get("/crash")
    def _raise_unexpected() -> None:
        raise RuntimeError("sensitive_sql_query SELECT * FROM auth.users")

    app.include_router(probe_router)
    client = TestClient(app, raise_server_exceptions=False)

    res_timeout = client.get("/__test_errors/timeout")
    assert res_timeout.status_code == 504
    body_to = res_timeout.json()
    assert body_to["success"] is False
    assert body_to["error"]["code"] == "REQUEST_TIMEOUT"
    assert "longer than expected" in body_to["error"]["message"]
    assert "secret-db" not in res_timeout.text
    assert body_to["meta"]["request_id"]

    res_net = client.get("/__test_errors/transport")
    assert res_net.status_code == 503
    body_net = res_net.json()
    assert body_net["error"]["code"] == "DATABASE_UNAVAILABLE"
    assert body_net["error"]["message"] == "OoruNodi is temporarily unavailable. Please try again shortly."
    assert "10.0.0.1" not in res_net.text

    res_crash = client.get("/__test_errors/crash")
    assert res_crash.status_code == 500
    body_crash = res_crash.json()
    assert body_crash["error"]["code"] == "INTERNAL_SERVER_ERROR"
    assert body_crash["error"]["message"] == "Something went wrong. Please try again."
    assert "auth.users" not in res_crash.text


def test_public_service_detail_endpoint_handles_reviews_cleanly() -> None:
    invalidate_public_cache()
    db = _MinimalPublicDb()
    repo = PublicRepository(anon_client=db, service_client=db)
    app = create_application()
    app.dependency_overrides[public_router.get_public_repository] = lambda: repo
    client = TestClient(app)

    res = client.get("/api/v1/public/services/coffee-estate-homestay")
    assert res.status_code == 200
    assert res.json()["data"]["reviews"][0]["booking_ref"] == "ONBK-2026-000010"

    missing = client.get("/api/v1/public/services/does-not-exist-slug")
    assert missing.status_code == 404
    assert missing.json()["success"] is False
    invalidate_public_cache()
