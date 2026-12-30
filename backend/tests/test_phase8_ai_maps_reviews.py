"""Phase 8 tests: Database-Driven Trip Planner, Tourism Hierarchy, Attractions Catalog, Maps, Verified Reviews & Recommendations."""

from datetime import date, datetime, timezone
from typing import Any
import uuid

from fastapi.testclient import TestClient
import jwt
import pytest

from app.api.v1 import admin as admin_router
from app.api.v1 import public as public_router
from app.api.v1 import reviews as reviews_router
from app.api.v1 import trip_planner as trip_planner_router
from app.core.config import get_settings
from app.core.permissions import get_user_repository
from app.core.rate_limit import admin_rate_limiter
from app.main import create_application
from app.repositories.audit_repository import AuditRepository
from app.repositories.dashboard_repository import DashboardRepository
from app.repositories.itinerary_repository import ItineraryRepository
from app.repositories.public_repository import PublicRepository, invalidate_public_cache
from app.repositories.review_repository import ReviewRepository
from app.services.dashboard_service import DashboardService
from app.services.review_service import ReviewService
from app.services.trip_planner_service import TripPlannerService

TEST_JWT_SECRET = "phase8-test-only-hs256-secret-with-32-plus-bytes"
TEST_SUPABASE_URL = "https://phase8-test.supabase.co"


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


class _FakeResult:
    def __init__(self, data: Any, count: int | None = None) -> None:
        self.data = data
        self.count = count


class _FakeTableQuery:
    def __init__(self, db: "_InMemorySupabase", table_name: str) -> None:
        self.db = db
        self.table_name = table_name
        self._op = "select"
        self._payload: Any = None
        self._filters: list[tuple[str, str, Any]] = []
        self._order_col: str | None = None
        self._order_desc = False
        self._limit: int | None = None
        self._count_mode: str | None = None
        self._or_expr: str | None = None

    def select(self, _cols: str = "*", count: str | None = None) -> "_FakeTableQuery":
        self._op = "select"
        self._count_mode = count
        return self

    def insert(self, payload: dict[str, Any] | list[dict[str, Any]]) -> "_FakeTableQuery":
        self._op = "insert"
        self._payload = payload
        return self

    def update(self, payload: dict[str, Any]) -> "_FakeTableQuery":
        self._op = "update"
        self._payload = payload
        return self

    def upsert(self, payload: dict[str, Any], on_conflict: str | None = None) -> "_FakeTableQuery":
        self._op = "upsert"
        self._payload = (payload, on_conflict)
        return self

    def delete(self) -> "_FakeTableQuery":
        self._op = "delete"
        return self

    def eq(self, col: str, val: Any) -> "_FakeTableQuery":
        self._filters.append(("eq", col, val))
        return self

    def neq(self, col: str, val: Any) -> "_FakeTableQuery":
        self._filters.append(("neq", col, val))
        return self

    def in_(self, col: str, vals: list[Any]) -> "_FakeTableQuery":
        self._filters.append(("in", col, list(vals)))
        return self

    def is_(self, col: str, val: Any) -> "_FakeTableQuery":
        self._filters.append(("is", col, val))
        return self

    def or_(self, expr: str) -> "_FakeTableQuery":
        self._or_expr = expr
        return self

    def order(self, col: str, desc: bool = False) -> "_FakeTableQuery":
        self._order_col = col
        self._order_desc = desc
        return self

    def limit(self, n: int) -> "_FakeTableQuery":
        self._limit = n
        return self

    def range(self, start: int, end: int) -> "_FakeTableQuery":
        self._limit = (end - start) + 1
        return self

    def _matches(self, row: dict[str, Any]) -> bool:
        for op, col, val in self._filters:
            rv = row.get(col)
            if op == "eq" and rv != val:
                return False
            if op == "neq" and rv == val:
                return False
            if op == "in" and rv not in val:
                return False
            if op == "is":
                if val == "null" and rv is not None:
                    return False
                if val == "not.null" and rv is None:
                    return False
        if self._or_expr:
            # Simple ilike parser for test search
            matched_any = False
            for clause in self._or_expr.split(","):
                parts = clause.split(".ilike.")
                if len(parts) == 2:
                    col = parts[0].strip()
                    needle = parts[1].strip("%").lower()
                    if needle in str(row.get(col) or "").lower():
                        matched_any = True
                        break
            if not matched_any:
                return False
        return True

    def execute(self) -> _FakeResult:
        rows = self.db.tables.setdefault(self.table_name, [])
        now_iso = datetime.now(timezone.utc).isoformat()
        if self._op == "select":
            matched = [dict(r) for r in rows if self._matches(r)]
            if self._order_col:
                matched.sort(key=lambda r: str(r.get(self._order_col) or ""), reverse=self._order_desc)
            total = len(matched)
            if self._limit is not None:
                matched = matched[: self._limit]
            return _FakeResult(matched, count=total if self._count_mode == "exact" else None)

        if self._op == "insert":
            items = self._payload if isinstance(self._payload, list) else [self._payload]
            inserted = []
            for item in items:
                row = dict(item)
                row.setdefault("id", str(uuid.uuid4()))
                row.setdefault("created_at", now_iso)
                row.setdefault("updated_at", now_iso)
                rows.append(row)
                inserted.append(dict(row))
            return _FakeResult(inserted)

        if self._op == "update":
            updated = []
            for row in rows:
                if self._matches(row):
                    row.update(self._payload)
                    row["updated_at"] = now_iso
                    updated.append(dict(row))
            return _FakeResult(updated)

        if self._op == "upsert":
            payload, on_conflict = self._payload
            conflict_cols = [c.strip() for c in (on_conflict or "").split(",") if c.strip()]
            existing = None
            if conflict_cols:
                for row in rows:
                    if all(row.get(c) == payload.get(c) for c in conflict_cols):
                        existing = row
                        break
            if existing is not None:
                existing.update(payload)
                existing["updated_at"] = now_iso
                return _FakeResult([dict(existing)])
            row = dict(payload)
            row.setdefault("id", str(uuid.uuid4()))
            row.setdefault("created_at", now_iso)
            row.setdefault("updated_at", now_iso)
            rows.append(row)
            return _FakeResult([dict(row)])

        if self._op == "delete":
            kept = [r for r in rows if not self._matches(r)]
            deleted = [dict(r) for r in rows if self._matches(r)]
            self.db.tables[self.table_name] = kept
            return _FakeResult(deleted)

        return _FakeResult([])


class _FakeRpc:
    def __init__(self, db: "_InMemorySupabase", name: str, params: dict[str, Any]) -> None:
        self.db = db
        self.name = name
        self.params = params

    def execute(self) -> _FakeResult:
        if self.name == "recalculate_review_aggregates":
            sid = self.params["p_service_id"]
            bid = self.params["p_business_id"]
            revs = self.db.tables.get("reviews", [])
            pub_svc = [
                r
                for r in revs
                if r.get("service_id") == sid
                and r.get("is_published") is True
                and r.get("moderation_status") == "published"
                and r.get("deleted_at") is None
            ]
            pub_biz = [
                r
                for r in revs
                if r.get("business_id") == bid
                and r.get("is_published") is True
                and r.get("moderation_status") == "published"
                and r.get("deleted_at") is None
            ]
            for s in self.db.tables.get("services", []):
                if s["id"] == sid:
                    s["review_count"] = len(pub_svc)
                    s["average_rating"] = round(sum(r["rating"] for r in pub_svc) / len(pub_svc), 2) if pub_svc else 0.0
            for b in self.db.tables.get("businesses", []):
                if b["id"] == bid:
                    b["review_count"] = len(pub_biz)
                    b["average_rating"] = round(sum(r["rating"] for r in pub_biz) / len(pub_biz), 2) if pub_biz else 0.0
        return _FakeResult([])


class _InMemorySupabase:
    def __init__(self) -> None:
        self.tables: dict[str, list[dict[str, Any]]] = {
            "profiles": [
                {"id": "tourist-1", "full_name": "Ananya Rao", "account_status": "active", "email": "ananya@example.com"},
                {"id": "tourist-2", "full_name": "Kiran Gowda", "account_status": "active", "email": "kiran@example.com"},
                {"id": "owner-1", "full_name": "Ramesh Shetty", "account_status": "active", "email": "owner1@example.com"},
                {"id": "owner-2", "full_name": "Deepa Naik", "account_status": "active", "email": "owner2@example.com"},
                {"id": "admin-1", "full_name": "Admin User", "account_status": "active", "email": "admin@example.com"},
            ],
            "districts": [
                {
                    "id": "dist-kodagu",
                    "slug": "kodagu",
                    "name": "Kodagu",
                    "name_kn": "Kodagu",
                    "region": "Malnad",
                    "short_description": "Coffee estates and misty hills.",
                    "latitude": 12.3375,
                    "longitude": 75.8069,
                    "is_featured": True,
                    "is_active": True,
                    "deleted_at": None,
                },
                {
                    "id": "dist-ballari",
                    "slug": "ballari",
                    "name": "Vijayanagara & Ballari",
                    "name_kn": "Ballari",
                    "region": "North Karnataka",
                    "short_description": "Hampi heritage ruins.",
                    "latitude": 15.335,
                    "longitude": 76.46,
                    "is_featured": True,
                    "is_active": True,
                    "deleted_at": None,
                },
            ],
            "destinations": [
                {
                    "id": "dest-abbey",
                    "slug": "abbey-falls",
                    "name": "Abbey Falls",
                    "name_kn": "Abbey Falls",
                    "district_id": "dist-kodagu",
                    "locality": "Madikeri",
                    "short_description": "Scenic waterfall surrounded by spice estates.",
                    "description": "Scenic waterfall surrounded by spice estates in Kodagu.",
                    "tourism_types": ["Nature", "Waterfalls"],
                    "best_time_to_visit": "Oct to Feb",
                    "latitude": 12.4567,
                    "longitude": 75.7168,
                    "location_verified": True,
                    "publication_status": "published",
                    "is_featured": True,
                    "deleted_at": None,
                }
            ],
            "tourist_attractions": [
                {
                    "id": "attr-abbey-view",
                    "slug": "abbey-falls-hanging-bridge",
                    "destination_id": "dest-abbey",
                    "district_id": "dist-kodagu",
                    "name": "Abbey Falls Hanging Bridge",
                    "attraction_type": "waterfall",
                    "summary": "Panoramic cascade view inside private coffee estate.",
                    "description": "Walk through cardamom and coffee trails to reach the hanging bridge overlooking Abbey Falls.",
                    "visiting_hours": "9:00 AM - 5:00 PM",
                    "entry_fees": "INR 15 per person",
                    "estimated_visit_minutes": 90,
                    "latitude": 12.4581,
                    "longitude": 75.7162,
                    "image_url": None,
                    "cloudinary_public_id": None,
                    "accessibility_info": "Paved steps with handrails for most of the walk.",
                    "visitor_tips": ["Visit early morning for misty views and less crowd."],
                    "publication_status": "published",
                    "is_featured": True,
                    "deleted_at": None,
                }
            ],
            "destination_images": [],
            "taluks": [],
            "villages": [],
            "business_categories": [
                {
                    "id": "cat-acc",
                    "slug": "accommodation",
                    "name": "Accommodation",
                    "name_kn": "Accommodation",
                    "description": "Homestays and lodges",
                    "icon_name": "BedDouble",
                    "display_order": 1,
                    "is_active": True,
                }
            ],
            "businesses": [
                {
                    "id": "biz-1",
                    "owner_user_id": "owner-1",
                    "registration_ref": "ON-KA-2026-000010",
                    "business_name": "Coorg Mist Homestay",
                    "slug": "coorg-mist-homestay",
                    "description": "Verified estate stay in Madikeri",
                    "district_id": "dist-kodagu",
                    "locality": "Madikeri",
                    "verification_status": "approved",
                    "publication_status": "published",
                    "average_rating": 0.0,
                    "review_count": 0,
                    "deleted_at": None,
                },
                {
                    "id": "biz-2",
                    "owner_user_id": "owner-2",
                    "registration_ref": "ON-KA-2026-000011",
                    "business_name": "Hampi Heritage Stays",
                    "slug": "hampi-heritage-stays",
                    "description": "Verified stone cottages near Hampi",
                    "district_id": "dist-ballari",
                    "locality": "Kamalapura",
                    "verification_status": "approved",
                    "publication_status": "published",
                    "average_rating": 0.0,
                    "review_count": 0,
                    "deleted_at": None,
                },
            ],
            "business_addresses": [
                {
                    "id": "addr-1",
                    "business_id": "biz-1",
                    "is_primary": True,
                    "latitude": 12.4244,
                    "longitude": 75.7382,
                    "location_verified": True,
                }
            ],
            "business_images": [],
            "business_category_mappings": [
                {"business_id": "biz-1", "category_id": "cat-acc", "verification_status": "approved"}
            ],
            "services": [
                {
                    "id": "svc-1",
                    "business_id": "biz-1",
                    "category_id": "cat-acc",
                    "category_slug": "accommodation",
                    "title": "Coffee Estate Cottage",
                    "title_kn": None,
                    "slug": "coffee-estate-cottage",
                    "summary": "Peaceful wooden cottage inside Madikeri coffee plantation.",
                    "description": "Enjoy fresh filter coffee and estate walks.",
                    "district_id": "dist-kodagu",
                    "locality": "Madikeri",
                    "latitude": 12.425,
                    "longitude": 75.739,
                    "publication_status": "published",
                    "is_active": True,
                    "average_rating": 4.8,
                    "review_count": 3,
                    "deleted_at": None,
                    "created_at": "2026-12-01T10:00:00+00:00",
                    "updated_at": "2026-12-01T10:00:00+00:00",
                },
                {
                    "id": "svc-2",
                    "business_id": "biz-2",
                    "category_id": "cat-acc",
                    "category_slug": "accommodation",
                    "title": "Riverside Stone Room",
                    "title_kn": None,
                    "slug": "riverside-stone-room",
                    "summary": "Quiet room near Tungabhadra river.",
                    "description": "Close to Hampi temples.",
                    "district_id": "dist-ballari",
                    "locality": "Hampi",
                    "latitude": 15.336,
                    "longitude": 76.462,
                    "publication_status": "published",
                    "is_active": True,
                    "average_rating": 0.0,
                    "review_count": 0,
                    "deleted_at": None,
                    "created_at": "2026-12-02T10:00:00+00:00",
                    "updated_at": "2026-12-02T10:00:00+00:00",
                },
            ],
            "service_images": [],
            "service_pricing": [
                {
                    "id": "pr-1",
                    "service_id": "svc-1",
                    "pricing_label": "Standard Night",
                    "unit_type": "per_night",
                    "currency": "INR",
                    "base_amount_paise": 350000,
                    "discounted_amount_paise": 300000,
                    "min_participants": 1,
                    "max_participants": 4,
                    "tax_rate_bps": 1200,
                    "is_active": True,
                },
                {
                    "id": "pr-2",
                    "service_id": "svc-2",
                    "pricing_label": "Standard Night",
                    "unit_type": "per_night",
                    "currency": "INR",
                    "base_amount_paise": 220000,
                    "discounted_amount_paise": None,
                    "min_participants": 1,
                    "max_participants": 2,
                    "tax_rate_bps": 1200,
                    "is_active": True,
                },
            ],
            "service_seasonal_pricing": [],
            "service_availability_schedules": [
                {
                    "service_id": "svc-1",
                    "availability_mode": "daily",
                    "timezone": "Asia/Kolkata",
                    "available_weekdays": [1, 2, 3, 4, 5, 6, 7],
                    "default_capacity": 4,
                    "is_temporarily_unavailable": False,
                },
                {
                    "service_id": "svc-2",
                    "availability_mode": "daily",
                    "timezone": "Asia/Kolkata",
                    "available_weekdays": [1, 2, 3, 4, 5],  # Closed Sat/Sun
                    "default_capacity": 2,
                    "is_temporarily_unavailable": False,
                },
            ],
            "service_availability": [
                {
                    "service_id": "svc-1",
                    "available_date": "2026-12-25",
                    "total_capacity": 0,
                    "is_blocked": True,
                }
            ],
            "service_amenities": [],
            "service_details_accommodation": [
                {"service_id": "svc-1", "max_guests": 4},
                {"service_id": "svc-2", "max_guests": 2},
            ],
            "bookings": [
                {
                    "id": "bk-completed-paid",
                    "booking_ref": "ONBK-2026-000101",
                    "tourist_user_id": "tourist-1",
                    "business_id": "biz-1",
                    "service_id": "svc-1",
                    "status": "completed",
                    "payment_status_snapshot": "captured",
                    "service_start_date": "2026-12-05",
                    "is_test_mode": True,
                },
                {
                    "id": "bk-pending-unpaid",
                    "booking_ref": "ONBK-2026-000102",
                    "tourist_user_id": "tourist-1",
                    "business_id": "biz-1",
                    "service_id": "svc-1",
                    "status": "pending_payment",
                    "payment_status_snapshot": "pending",
                    "service_start_date": "2026-12-20",
                    "is_test_mode": True,
                },
                {
                    "id": "bk-completed-2",
                    "booking_ref": "ONBK-2026-000103",
                    "tourist_user_id": "tourist-2",
                    "business_id": "biz-2",
                    "service_id": "svc-2",
                    "status": "completed",
                    "payment_status_snapshot": "captured",
                    "service_start_date": "2026-12-06",
                    "is_test_mode": True,
                },
            ],
            "reviews": [],
            "review_images": [],
            "review_responses": [],
            "review_moderation_logs": [],
            "saved_services": [{"user_id": "tourist-1", "service_id": "svc-1"}],
            "saved_destinations": [],
            "user_preferences": [
                {
                    "user_id": "tourist-1",
                    "preferred_categories": ["accommodation"],
                    "preferred_districts": ["kodagu"],
                }
            ],
            "saved_itineraries": [],
            "cultural_highlights": [],
            "tourism_events": [],
            "security_audit_logs": [],
        }

    def table(self, table_name: str) -> _FakeTableQuery:
        return _FakeTableQuery(self, table_name)

    def rpc(self, name: str, params: dict[str, Any]) -> _FakeRpc:
        return _FakeRpc(self, name, params)


class _InMemoryUserRepo:
    def __init__(self, profiles: list[dict[str, Any]]) -> None:
        self.roles = {
            "tourist-1": ["tourist"],
            "tourist-2": ["tourist"],
            "owner-1": ["business_owner"],
            "owner-2": ["business_owner"],
            "admin-1": ["admin"],
        }
        self.users = {
            p["id"]: {
                **p,
                "roles": self.roles.get(p["id"], ["tourist"]),
            }
            for p in profiles
        }

    def get_user_security_context(self, user_id: str) -> dict[str, Any] | None:
        return self.users.get(user_id)


@pytest.fixture
def phase8_env(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("SUPABASE_URL", TEST_SUPABASE_URL)
    monkeypatch.setenv("SUPABASE_JWT_SECRET", TEST_JWT_SECRET)
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "service-role-test")
    monkeypatch.setenv("RESEND_API_KEY", "re_test_key")
    get_settings.cache_clear()
    invalidate_public_cache()

    db = _InMemorySupabase()
    settings = get_settings()

    itinerary_repo = ItineraryRepository(service_client=db)
    review_repo = ReviewRepository(service_client=db)
    public_repo = PublicRepository(anon_client=db, service_client=db)
    dashboard_repo = DashboardRepository(service_client=db)
    noop_audit = type("_NoopAudit", (), {"record_event": lambda *a, **k: None})()

    trip_planner_service = TripPlannerService(
        itinerary_repo=itinerary_repo,
        public_repo=public_repo,
    )
    review_service = ReviewService(review_repo=review_repo)
    user_repo = _InMemoryUserRepo(db.tables["profiles"])
    dashboard_service = DashboardService(
        dashboard_repo=dashboard_repo,
        audit_repo=noop_audit,  # type: ignore[arg-type]
        user_repo=user_repo,  # type: ignore[arg-type]
    )

    app = create_application()
    app.dependency_overrides[get_user_repository] = lambda: user_repo
    app.dependency_overrides[trip_planner_router.get_trip_planner_service] = lambda: trip_planner_service
    app.dependency_overrides[reviews_router.get_review_service] = lambda: review_service
    app.dependency_overrides[public_router.get_public_repository] = lambda: public_repo
    app.dependency_overrides[admin_router.get_dashboard_service] = lambda: dashboard_service
    app.dependency_overrides[admin_router.get_audit_repository] = lambda: noop_audit
    app.dependency_overrides[admin_rate_limiter.check] = lambda: None

    # Patch service lookup used inside admin coordinate verification
    monkeypatch.setattr(admin_router, "get_service_supabase_client", lambda: db)

    client = TestClient(app)
    yield client, db, None, settings
    invalidate_public_cache()
    get_settings.cache_clear()


def test_tourism_hierarchy_attractions_and_admin_catalog(phase8_env) -> None:
    client, db, _, _ = phase8_env
    admin_tok = _make_token("admin-1", aal="aal2")

    # 1. Public destination detail automatically includes published attractions and 8-category nearby services
    dest_res = client.get("/api/v1/public/destinations/abbey-falls?travelers=2")
    assert dest_res.status_code == 200
    dest_data = dest_res.json()["data"]
    assert any(a["slug"] == "abbey-falls-hanging-bridge" for a in dest_data["attractions"])
    assert len(dest_data["nearby_service_items"]) >= 1
    assert "accommodation" in dest_data["nearby_services_by_category"]
    assert len(dest_data["nearby_services_by_category"]["accommodation"]) >= 1

    # 2. Attraction detail endpoint returns verified metadata, nearby attractions/destinations & related services
    attr_res = client.get("/api/v1/public/attractions/abbey-falls-hanging-bridge")
    assert attr_res.status_code == 200
    attr_data = attr_res.json()["data"]
    assert attr_data["destination_slug"] == "abbey-falls"
    assert attr_data["district_slug"] == "kodagu"
    assert attr_data["visiting_hours"] == "9:00 AM - 5:00 PM"
    assert len(attr_data["nearby_service_items"]) >= 1

    # 3. Admin creates & updates a new attraction in catalog and invalidates public cache
    create_res = client.post(
        "/api/v1/admin/catalog/attractions",
        json={
            "destination_id": "dest-abbey",
            "name": "Raja Seat Sunset Viewpoint",
            "attraction_type": "viewpoint",
            "description": "Terraced garden viewpoint overlooking misty Kodagu hills.",
            "visiting_hours": "5:30 AM - 7:30 PM",
            "entry_fees": "INR 20",
            "estimated_visit_minutes": 60,
            "latitude": 12.414,
            "longitude": 75.734,
            "publication_status": "published",
        },
        headers={"Authorization": f"Bearer {admin_tok}"},
    )
    assert create_res.status_code == 201
    created_attr_id = create_res.json()["data"]["id"]

    list_res = client.get(
        "/api/v1/admin/catalog/attractions",
        headers={"Authorization": f"Bearer {admin_tok}"},
    )
    assert list_res.status_code == 200
    assert any(a["id"] == created_attr_id for a in list_res.json()["data"]["items"])

    patch_res = client.patch(
        f"/api/v1/admin/catalog/attractions/{created_attr_id}",
        json={"visiting_hours": "6:00 AM - 7:30 PM", "is_featured": True},
        headers={"Authorization": f"Bearer {admin_tok}"},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["data"]["visiting_hours"] == "6:00 AM - 7:30 PM"


def test_database_trip_planner_saves_updates_and_exports_pdf(phase8_env) -> None:
    client, db, _, _ = phase8_env
    tok1 = _make_token("tourist-1")
    tok2 = _make_token("tourist-2")

    # Ensure legacy AI endpoint is gone
    legacy_ai = client.post("/api/v1/ai/assistant", json={"question": "Hi"})
    assert legacy_ai.status_code == 404

    plan_res = client.post(
        "/api/v1/trip-planner/generate",
        json={
            "starting_city": "Bengaluru",
            "district_slugs": ["kodagu"],
            "destination_slug": "abbey-falls",
            "days_count": 2,
            "travelers_count": 2,
            "budget_inr": 10000,
            "interests": ["Nature", "Waterfalls"],
        },
        headers={"Authorization": f"Bearer {tok1}"},
    )
    assert plan_res.status_code == 200
    itinerary = plan_res.json()["data"]
    assert len(itinerary["days"]) == 2
    assert any(s["slug"] == "coffee-estate-cottage" for s in itinerary["recommended_services"])
    assert any(
        stop["slug"] == "abbey-falls-hanging-bridge"
        for day in itinerary["days"]
        for stop in day["stops"]
    )

    # Save itinerary (non-booking planning record)
    save_res = client.post(
        "/api/v1/itineraries",
        json={
            "title": itinerary["title"],
            "starting_city": itinerary["starting_city"],
            "destination_slug": "abbey-falls",
            "destination_name": itinerary["destination_name"],
            "days_count": itinerary["days_count"],
            "travelers_count": itinerary["travelers_count"],
            "budget_inr": itinerary["budget_inr"],
            "interests": ["Nature", "Waterfalls"],
            "itinerary_json": itinerary,
            "estimated_total_inr": itinerary["estimated_total_inr"],
        },
        headers={"Authorization": f"Bearer {tok1}"},
    )
    assert save_res.status_code == 201
    saved_id = save_res.json()["data"]["id"]

    # Update saved itinerary stops/title
    patch_res = client.patch(
        f"/api/v1/itineraries/{saved_id}",
        json={"title": "Custom Kodagu Weekend Plan"},
        headers={"Authorization": f"Bearer {tok1}"},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["data"]["title"] == "Custom Kodagu Weekend Plan"

    # Another tourist cannot view, update, or delete it
    other_del = client.delete(
        f"/api/v1/itineraries/{saved_id}",
        headers={"Authorization": f"Bearer {tok2}"},
    )
    assert other_del.status_code == 404

    # Export PDF returns valid PDF bytes
    pdf_res = client.get(
        f"/api/v1/itineraries/{saved_id}/pdf",
        headers={"Authorization": f"Bearer {tok1}"},
    )
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"].startswith("application/pdf")
    assert pdf_res.content[:4] == b"%PDF"

    # Owner delete works
    del_res = client.delete(
        f"/api/v1/itineraries/{saved_id}",
        headers={"Authorization": f"Bearer {tok1}"},
    )
    assert del_res.status_code == 200


def test_verified_reviews_eligibility_responses_and_moderation(phase8_env) -> None:
    client, db, _, _ = phase8_env
    t1_tok = _make_token("tourist-1")
    owner1_tok = _make_token("owner-1")
    owner2_tok = _make_token("owner-2")
    admin_tok = _make_token("admin-1", aal="aal2")

    # 1. Eligible bookings endpoint excludes unpaid/pending bookings
    elig = client.get("/api/v1/reviews/eligible-bookings", headers={"Authorization": f"Bearer {t1_tok}"})
    assert elig.status_code == 200
    elig_ids = [b["booking_id"] for b in elig.json()["data"]]
    assert elig_ids == ["bk-completed-paid"]

    # 2. Cannot review an unpaid/pending booking
    bad_rev = client.post(
        "/api/v1/reviews",
        json={
            "booking_id": "bk-pending-unpaid",
            "rating": 5,
            "title": "Trying early review",
            "comment": "This booking was never paid or completed yet.",
        },
        headers={"Authorization": f"Bearer {t1_tok}"},
    )
    assert bad_rev.status_code == 400

    # 3. Create verified review with photo
    good_rev = client.post(
        "/api/v1/reviews",
        json={
            "booking_id": "bk-completed-paid",
            "rating": 2,
            "title": "Needs better hot water",
            "comment": "Location inside the coffee plantation was lovely, hot water took a while.",
            "images": [
                {
                    "cloudinary_asset_id": "asset_rev_1",
                    "cloudinary_public_id": "oorunodi/reviews/tourist-1/images/1",
                    "secure_url": "https://res.cloudinary.com/demo/image/upload/v1/rev1.jpg",
                }
            ],
        },
        headers={"Authorization": f"Bearer {t1_tok}"},
    )
    assert good_rev.status_code == 201
    rev_id = good_rev.json()["data"]["id"]
    assert good_rev.json()["data"]["is_sandbox_booking"] is True
    assert len(good_rev.json()["data"]["images"]) == 1

    # 4. Duplicate review for same booking rejected
    dup_rev = client.post(
        "/api/v1/reviews",
        json={
            "booking_id": "bk-completed-paid",
            "rating": 5,
            "title": "Duplicate",
            "comment": "Attempting to submit a duplicate review for the same trip.",
        },
        headers={"Authorization": f"Bearer {t1_tok}"},
    )
    assert dup_rev.status_code == 409

    # 5. Another business owner cannot reply to biz-1's review; owner-1 can reply, and cannot delete negative review
    wrong_reply = client.post(
        f"/api/v1/businesses/reviews/{rev_id}/response",
        json={"response_text": "Unauthorized reply attempt"},
        headers={"Authorization": f"Bearer {owner2_tok}"},
    )
    assert wrong_reply.status_code == 403

    owner_del_attempt = client.delete(f"/api/v1/reviews/{rev_id}", headers={"Authorization": f"Bearer {owner1_tok}"})
    assert owner_del_attempt.status_code == 403

    right_reply = client.post(
        f"/api/v1/businesses/reviews/{rev_id}/response",
        json={"response_text": "Thank you for your feedback! Solar heaters have been upgraded."},
        headers={"Authorization": f"Bearer {owner1_tok}"},
    )
    assert right_reply.status_code == 200
    assert "Solar heaters" in right_reply.json()["data"]["business_response"]

    # 6. Public review summary & recalculated rating on service
    pub_revs = client.get("/api/v1/reviews/services/svc-1")
    assert pub_revs.status_code == 200
    assert pub_revs.json()["data"]["summary"]["average_rating"] == 2.0
    assert pub_revs.json()["data"]["summary"]["distribution"]["2"] == 1

    # Service with 0 reviews returns empty distribution (UI displays "No reviews yet")
    zero_revs = client.get("/api/v1/reviews/services/svc-2")
    assert zero_revs.status_code == 200
    assert zero_revs.json()["data"]["summary"]["total_reviews"] == 0

    # 7. Admin MFA hides abusive/test review & logs history, then restores
    mod_res = client.post(
        f"/api/v1/admin/reviews/{rev_id}/moderate",
        json={"moderation_status": "hidden", "reason": "Verified duplicate test note"},
        headers={"Authorization": f"Bearer {admin_tok}"},
    )
    assert mod_res.status_code == 200
    assert mod_res.json()["data"]["moderation_status"] == "hidden"

    pub_after_hide = client.get("/api/v1/reviews/services/svc-1")
    assert pub_after_hide.json()["data"]["summary"]["total_reviews"] == 0

    hist_res = client.get(
        f"/api/v1/admin/reviews/moderation-history?review_id={rev_id}",
        headers={"Authorization": f"Bearer {admin_tok}"},
    )
    assert hist_res.status_code == 200
    assert len(hist_res.json()["data"]) == 1
    assert hist_res.json()["data"][0]["new_status"] == "hidden"


def test_advanced_search_maps_coordinates_and_recommendations(phase8_env) -> None:
    client, db, _, _ = phase8_env
    tok1 = _make_token("tourist-1")
    admin_tok = _make_token("admin-1", aal="aal2")

    # Advanced search: min_rating=4.5 + Saturday 2026-12-19 (svc-2 is weekday-only Mon-Fri, svc-1 has rating 4.8)
    srch = client.get("/api/v1/public/search?min_rating=4.5&available_date=2026-12-19&max_price_paise=400000")
    assert srch.status_code == 200
    slugs = [item["slug"] for item in srch.json()["data"]["items"]]
    assert slugs == ["coffee-estate-cottage"]

    # Blocked date 2026-12-25 excludes svc-1
    blocked_srch = client.get("/api/v1/public/search?available_date=2026-12-25")
    assert blocked_srch.status_code == 200
    assert blocked_srch.json()["data"]["items"] == []

    # Map locations supports service markers & category filter
    map_res = client.get("/api/v1/public/map/locations?marker_type=service&category=accommodation")
    assert map_res.status_code == 200
    marker_types = {m["marker_type"] for m in map_res.json()["data"]}
    assert marker_types == {"service"}
    assert any(m["slug"] == "coffee-estate-cottage" and m["starting_price_paise"] == 300000 for m in map_res.json()["data"])

    # Admin updates destination coordinates
    coord_res = client.patch(
        "/api/v1/admin/catalog/destinations/dest-abbey/coordinates",
        json={"latitude": 12.458, "longitude": 75.719, "location_verified": True},
        headers={"Authorization": f"Bearer {admin_tok}"},
    )
    assert coord_res.status_code == 200
    assert coord_res.json()["data"]["location_verified"] is True

    # Personalized smart recommendations
    rec_res = client.get(
        "/api/v1/public/recommendations?latitude=12.42&longitude=75.73",
        headers={"Authorization": f"Bearer {tok1}"},
    )
    assert rec_res.status_code == 200
    rec = rec_res.json()["data"]
    assert rec["recommended_for_you"][0]["slug"] == "coffee-estate-cottage"
    assert rec["explore_nearby"][0]["slug"] == "coffee-estate-cottage"
    assert len(rec["popular_destinations"]) >= 1
