"""Phase 6 tests for Role-Based Dashboards (Admin, Business Owner, Tourist)."""

from datetime import datetime, timezone
from typing import Any

from fastapi.testclient import TestClient
import jwt
import pytest

from app.api.v1 import admin as admin_router
from app.api.v1 import businesses as biz_router
from app.api.v1 import tourists as tourist_router
from app.core.config import get_settings
from app.core.permissions import get_user_repository
from app.core.rate_limit import admin_rate_limiter, auth_rate_limiter
from app.main import create_application
from app.services.dashboard_service import DashboardService

TEST_JWT_SECRET = "phase6-test-only-hs256-secret-with-32-plus-bytes"
TEST_SUPABASE_URL = "https://phase6-test.supabase.co"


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


class _InMemoryUserRepo:
    def __init__(self, users: dict[str, dict[str, Any]], tourist_profiles: dict[str, dict[str, Any]]) -> None:
        self.users = users
        self.tourist_profiles = tourist_profiles

    def get_user_security_context(self, user_id: str) -> dict[str, Any] | None:
        return self.users.get(user_id)

    def get_tourist_profile(self, user_id: str) -> dict[str, Any] | None:
        return self.tourist_profiles.get(user_id)


class _InMemoryAuditRepo:
    def __init__(self, events: list[dict[str, Any]]) -> None:
        self.events = events

    def record_event(self, **kwargs: Any) -> None:
        self.events.insert(
            0,
            {
                "id": f"audit-{len(self.events) + 1}",
                "actor_user_id": kwargs.get("actor_user_id"),
                "actor_role": kwargs.get("actor_role"),
                "event_type": kwargs["event_type"],
                "resource_type": kwargs["resource_type"],
                "resource_id": kwargs.get("resource_id"),
                "metadata": kwargs.get("metadata") or {},
                "created_at": datetime.now(timezone.utc),
            },
        )


class _InMemoryDashboardRepo:
    def __init__(
        self,
        users: dict[str, dict[str, Any]],
        tourist_profiles: dict[str, dict[str, Any]],
        audit_events: list[dict[str, Any]],
    ) -> None:
        self.users = users
        self.tourist_profiles = tourist_profiles
        self.audit_events = audit_events
        self.districts = [
            {"id": "dist-1", "state_id": "state-ka", "name": "Mysuru", "region": "Southern Karnataka"},
            {"id": "dist-2", "state_id": "state-ka", "name": "Kodagu", "region": "Malnad"},
        ]
        self.categories = [
            {
                "id": "cat-1",
                "slug": "accommodation",
                "name": "Accommodation",
                "description": "Homestays & resorts",
                "icon_name": "BedDouble",
                "display_order": 1,
                "is_active": True,
            },
            {
                "id": "cat-2",
                "slug": "tourist-guides",
                "name": "Tourist Guides",
                "description": "Certified regional guides",
                "icon_name": "Compass",
                "display_order": 2,
                "is_active": True,
            },
        ]
        self.destinations = [
            {
                "id": "dest-1",
                "slug": "mysuru-palace",
                "name": "Mysuru Palace",
                "district_id": "dist-1",
                "locality": "Mysuru",
                "description": "Royal Indo-Saracenic palace of the Wadiyar dynasty.",
                "historical_info": None,
                "cultural_info": None,
                "best_time_to_visit": "Oct to Feb",
                "tourism_types": ["heritage"],
                "latitude": 12.3052,
                "longitude": 76.6552,
                "publication_status": "published",
                "is_featured": True,
                "deleted_at": None,
                "created_at": "2026-12-01T10:00:00+00:00",
                "updated_at": "2026-12-01T10:00:00+00:00",
            },
            {
                "id": "dest-2",
                "slug": "abbey-falls",
                "name": "Abbey Falls",
                "district_id": "dist-2",
                "locality": "Madikeri",
                "description": "Scenic waterfall surrounded by coffee estates in Kodagu.",
                "historical_info": None,
                "cultural_info": None,
                "best_time_to_visit": "Jul to Dec",
                "tourism_types": ["nature"],
                "latitude": 12.4557,
                "longitude": 75.7169,
                "publication_status": "archived",
                "is_featured": False,
                "deleted_at": None,
                "created_at": "2026-12-02T10:00:00+00:00",
                "updated_at": "2026-12-02T10:00:00+00:00",
            },
        ]
        self.businesses = [
            {
                "id": "biz-1",
                "registration_ref": "ON-KA-2026-000001",
                "owner_user_id": "owner-1",
                "business_name": "Kaveri Heritage Homestay",
                "slug": "kaveri-heritage-homestay",
                "district_id": "dist-2",
                "locality": "Madikeri",
                "verification_status": "approved",
                "application_status": "approved",
                "created_at": "2026-12-01T09:00:00+00:00",
                "updated_at": "2026-12-02T09:00:00+00:00",
            },
            {
                "id": "biz-2",
                "registration_ref": "ON-KA-2026-000002",
                "owner_user_id": "owner-1",
                "business_name": "=SUM(1,2) Mysuru Walks",
                "slug": "mysuru-walks",
                "district_id": "dist-1",
                "locality": "Mysuru",
                "verification_status": "pending",
                "application_status": "submitted",
                "created_at": "2026-12-05T09:00:00+00:00",
                "updated_at": "2026-12-05T09:00:00+00:00",
            },
        ]
        self.services = [
            {
                "id": "svc-1",
                "business_id": "biz-1",
                "category_id": "cat-1",
                "category_slug": "accommodation",
                "title": "Estate Plantation Cottage",
                "slug": "estate-plantation-cottage",
                "publication_status": "published",
                "is_active": True,
                "deleted_at": None,
                "created_at": "2026-12-03T10:00:00+00:00",
                "updated_at": "2026-12-03T10:00:00+00:00",
            },
            {
                "id": "svc-2",
                "business_id": "biz-1",
                "category_id": "cat-2",
                "category_slug": "tourist-guides",
                "title": "Coffee Trail Walk",
                "slug": "coffee-trail-walk",
                "publication_status": "unpublished",
                "is_active": True,
                "deleted_at": None,
                "created_at": "2026-12-04T10:00:00+00:00",
                "updated_at": "2026-12-04T10:00:00+00:00",
            },
        ]
        self.notifications: list[dict[str, Any]] = [
            {
                "id": "notif-t1",
                "user_id": "tourist-1",
                "notification_type": "welcome",
                "title": "Welcome to OoruNodi",
                "body": "Explore verified Karnataka places.",
                "is_read": False,
                "read_at": None,
                "metadata": {},
                "created_at": "2026-12-01T08:00:00+00:00",
            },
            {
                "id": "notif-o1",
                "user_id": "owner-1",
                "notification_type": "business_approved",
                "title": "Business Approved",
                "body": "Kaveri Heritage Homestay is approved.",
                "is_read": False,
                "read_at": None,
                "metadata": {},
                "created_at": "2026-12-02T08:00:00+00:00",
            },
        ]
        self.saved_dest: list[dict[str, Any]] = []
        self.saved_svc: list[dict[str, Any]] = []

    def get_admin_overview_snapshot(self) -> dict[str, Any]:
        roles: list[dict[str, str]] = []
        for uid, u in self.users.items():
            for r in u["roles"]:
                roles.append({"user_id": uid, "role": r})
        return {
            "roles": roles,
            "businesses": self.businesses,
            "services": self.services,
            "categories": self.categories,
            "destinations": self.destinations,
            "audit_logs": self.audit_events[:10],
            "actor_profiles": self.users,
        }

    def list_admin_tourists(self) -> list[dict[str, Any]]:
        out = []
        for uid, u in self.users.items():
            if "tourist" in u["roles"]:
                tp = self.tourist_profiles.get(uid, {})
                out.append(
                    {
                        "user_id": uid,
                        "full_name": u["full_name"],
                        "email": u["email"],
                        "phone": u.get("phone"),
                        "avatar_url": u.get("avatar_url"),
                        "account_status": u["account_status"],
                        "home_city": tp.get("home_city"),
                        "home_state": tp.get("home_state"),
                        "travel_interests": list(tp.get("travel_interests") or []),
                        "created_at": u.get("created_at"),
                        "updated_at": u.get("updated_at"),
                    }
                )
        return out

    def update_profile_account_status(self, *, user_id: str, account_status: str) -> dict[str, Any] | None:
        if user_id not in self.users:
            return None
        self.users[user_id]["account_status"] = account_status
        return self.users[user_id]

    def create_notification(self, **kwargs: Any) -> dict[str, Any]:
        row = {
            "id": f"notif-{len(self.notifications) + 1}",
            "user_id": kwargs["user_id"],
            "notification_type": kwargs["notification_type"],
            "title": kwargs["title"],
            "body": kwargs["body"],
            "is_read": False,
            "read_at": None,
            "metadata": kwargs.get("metadata") or {},
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        self.notifications.insert(0, row)
        return row

    def list_user_notifications(self, user_id: str, limit: int = 30) -> list[dict[str, Any]]:
        return [n for n in self.notifications if n["user_id"] == user_id][:limit]

    def count_unread_user_notifications(self, user_id: str) -> int:
        return sum(1 for n in self.notifications if n["user_id"] == user_id and not n["is_read"])

    def mark_user_notification_read(self, *, user_id: str, notification_id: str) -> bool:
        for n in self.notifications:
            if n["id"] == notification_id and n["user_id"] == user_id:
                n["is_read"] = True
                return True
        return False

    def mark_all_user_notifications_read(self, *, user_id: str) -> int:
        cnt = 0
        for n in self.notifications:
            if n["user_id"] == user_id and not n["is_read"]:
                n["is_read"] = True
                cnt += 1
        return cnt

    def list_admin_destinations(self) -> list[dict[str, Any]]:
        dmap = {d["id"]: d["name"] for d in self.districts}
        return [
            {**d, "district_name": dmap.get(d["district_id"]), "primary_image_url": None, "image_count": 0}
            for d in self.destinations
        ]

    def get_district_with_state(self, district_id: str) -> dict[str, Any] | None:
        return next((d for d in self.districts if d["id"] == district_id), None)

    def create_admin_destination(self, payload: dict[str, Any]) -> dict[str, Any]:
        row = {
            "id": f"dest-{len(self.destinations) + 1}",
            "slug": payload.get("slug") or payload["name"].lower().replace(" ", "-"),
            "name": payload["name"],
            "district_id": payload["district_id"],
            "locality": payload.get("locality"),
            "description": payload["description"],
            "historical_info": None,
            "cultural_info": None,
            "best_time_to_visit": payload.get("best_time_to_visit"),
            "tourism_types": payload.get("tourism_types") or [],
            "latitude": payload.get("latitude"),
            "longitude": payload.get("longitude"),
            "publication_status": payload.get("publication_status", "published"),
            "is_featured": bool(payload.get("is_featured", False)),
            "deleted_at": None,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "updated_at": datetime.now(timezone.utc).isoformat(),
        }
        self.destinations.append(row)
        return row

    def update_admin_destination(self, *, destination_id: str, updates: dict[str, Any]) -> dict[str, Any] | None:
        for d in self.destinations:
            if d["id"] == destination_id:
                d.update(updates)
                return d
        return None

    def list_admin_categories(self) -> list[dict[str, Any]]:
        return [
            {
                **c,
                "business_count": 1 if c["slug"] == "accommodation" else 0,
                "total_service_count": sum(1 for s in self.services if s["category_slug"] == c["slug"]),
                "published_service_count": sum(
                    1
                    for s in self.services
                    if s["category_slug"] == c["slug"] and s["publication_status"] == "published"
                ),
            }
            for c in self.categories
        ]

    def update_admin_category(self, *, category_id: str, updates: dict[str, Any]) -> dict[str, Any] | None:
        for c in self.categories:
            if c["id"] == category_id:
                c.update(updates)
                return c
        return None

    def get_report_source_data(self) -> dict[str, Any]:
        return {
            "tourist_roles": [{"user_id": uid} for uid, u in self.users.items() if "tourist" in u["roles"]],
            "profiles": [
                {
                    "id": uid,
                    "full_name": u["full_name"],
                    "email": u["email"],
                    "phone": u.get("phone"),
                    "account_status": u["account_status"],
                    "created_at": u.get("created_at"),
                }
                for uid, u in self.users.items()
            ],
            "businesses": self.businesses,
            "districts": self.districts,
            "categories": self.categories,
            "services": self.services,
        }

    def list_admin_audit_logs(self) -> tuple[list[dict[str, Any]], dict[str, dict[str, Any]]]:
        return self.audit_events, self.users

    def get_owner_dashboard_raw(self, owner_user_id: str) -> dict[str, Any]:
        owned_biz = [b for b in self.businesses if b["owner_user_id"] == owner_user_id]
        biz_ids = {b["id"] for b in owned_biz}
        owned_svc = [s for s in self.services if s["business_id"] in biz_ids]
        return {
            "businesses": owned_biz,
            "services": owned_svc,
            "pricing_service_ids": {"svc-1"},
            "availability_service_ids": {"svc-1"},
            "notifications": self.list_user_notifications(owner_user_id),
            "unread_count": self.count_unread_user_notifications(owner_user_id),
        }

    def destination_is_published(self, destination_id: str) -> bool:
        return any(
            d["id"] == destination_id and d["publication_status"] == "published"
            for d in self.destinations
        )

    def service_is_published(self, service_id: str) -> bool:
        return any(
            s["id"] == service_id and s["publication_status"] == "published"
            for s in self.services
        )

    def save_destination(self, *, user_id: str, destination_id: str) -> None:
        if not any(r["user_id"] == user_id and r["destination_id"] == destination_id for r in self.saved_dest):
            self.saved_dest.append(
                {
                    "id": f"sd-{len(self.saved_dest) + 1}",
                    "user_id": user_id,
                    "destination_id": destination_id,
                    "created_at": datetime.now(timezone.utc).isoformat(),
                }
            )

    def remove_saved_destination(self, *, user_id: str, destination_id: str) -> None:
        self.saved_dest = [
            r for r in self.saved_dest if not (r["user_id"] == user_id and r["destination_id"] == destination_id)
        ]

    def save_service(self, *, user_id: str, service_id: str) -> None:
        if not any(r["user_id"] == user_id and r["service_id"] == service_id for r in self.saved_svc):
            self.saved_svc.append(
                {
                    "id": f"ss-{len(self.saved_svc) + 1}",
                    "user_id": user_id,
                    "service_id": service_id,
                    "created_at": datetime.now(timezone.utc).isoformat(),
                }
            )

    def remove_saved_service(self, *, user_id: str, service_id: str) -> None:
        self.saved_svc = [
            r for r in self.saved_svc if not (r["user_id"] == user_id and r["service_id"] == service_id)
        ]

    def get_saved_ids(self, user_id: str) -> dict[str, list[str]]:
        return {
            "destination_ids": [r["destination_id"] for r in self.saved_dest if r["user_id"] == user_id],
            "service_ids": [r["service_id"] for r in self.saved_svc if r["user_id"] == user_id],
        }

    def get_saved_collections(self, user_id: str) -> dict[str, Any]:
        dmap = {d["id"]: d for d in self.destinations}
        smap = {s["id"]: s for s in self.services}
        dist_map = {d["id"]: d["name"] for d in self.districts}
        cat_map = {c["slug"]: c["name"] for c in self.categories}
        biz_map = {b["id"]: b for b in self.businesses}

        dest_items = []
        for r in self.saved_dest:
            if r["user_id"] != user_id:
                continue
            d = dmap.get(r["destination_id"])
            if not d:
                continue
            avail = d["publication_status"] == "published"
            dest_items.append(
                {
                    "saved_id": r["id"],
                    "destination_id": d["id"],
                    "slug": d["slug"],
                    "name": d["name"],
                    "district_name": dist_map.get(d["district_id"]),
                    "locality": d.get("locality"),
                    "best_time_to_visit": d.get("best_time_to_visit"),
                    "tourism_types": d["tourism_types"],
                    "primary_image_url": None,
                    "is_available": avail,
                    "unavailable_reason": None if avail else "Destination is currently archived.",
                    "saved_at": r["created_at"],
                }
            )

        svc_items = []
        for r in self.saved_svc:
            if r["user_id"] != user_id:
                continue
            s = smap.get(r["service_id"])
            if not s:
                continue
            biz = biz_map.get(s["business_id"], {})
            avail = s["publication_status"] == "published" and biz.get("application_status") == "approved"
            svc_items.append(
                {
                    "saved_id": r["id"],
                    "service_id": s["id"],
                    "slug": s["slug"],
                    "title": s["title"],
                    "category_slug": s["category_slug"],
                    "category_name": cat_map.get(s["category_slug"]),
                    "business_name": biz.get("business_name"),
                    "district_name": dist_map.get(biz.get("district_id", "")),
                    "primary_image_url": None,
                    "starting_price_paise": 250000,
                    "discounted_price_paise": None,
                    "pricing_unit": "per_night",
                    "is_available": avail,
                    "unavailable_reason": None if avail else "Service is currently unavailable.",
                    "saved_at": r["created_at"],
                }
            )

        return {"destinations": dest_items, "services": svc_items}


@pytest.fixture
def phase6_client(monkeypatch: pytest.MonkeyPatch) -> TestClient:
    monkeypatch.setenv("APP_ENV", "development")
    monkeypatch.setenv("SUPABASE_URL", TEST_SUPABASE_URL)
    monkeypatch.setenv("SUPABASE_JWT_SECRET", TEST_JWT_SECRET)
    get_settings.cache_clear()

    users: dict[str, dict[str, Any]] = {
        "admin-1": {
            "id": "admin-1",
            "full_name": "Admin Reviewer",
            "email": "admin@oorunodi.online",
            "phone": None,
            "avatar_url": None,
            "account_status": "active",
            "roles": ["admin"],
            "created_at": "2026-12-01T00:00:00+00:00",
            "updated_at": "2026-12-01T00:00:00+00:00",
        },
        "owner-1": {
            "id": "owner-1",
            "full_name": "Kaveri Owner",
            "email": "owner@example.com",
            "phone": "+919876543210",
            "avatar_url": None,
            "account_status": "active",
            "roles": ["business_owner"],
            "created_at": "2026-12-01T00:00:00+00:00",
            "updated_at": "2026-12-01T00:00:00+00:00",
        },
        "tourist-1": {
            "id": "tourist-1",
            "full_name": "Aarav Traveler",
            "email": "aarav@example.com",
            "phone": "+919111222333",
            "avatar_url": None,
            "account_status": "active",
            "roles": ["tourist"],
            "created_at": "2026-12-02T00:00:00+00:00",
            "updated_at": "2026-12-02T00:00:00+00:00",
        },
        "tourist-2": {
            "id": "tourist-2",
            "full_name": "Meera Explorer",
            "email": "meera@example.com",
            "phone": None,
            "avatar_url": None,
            "account_status": "active",
            "roles": ["tourist"],
            "created_at": "2026-12-03T00:00:00+00:00",
            "updated_at": "2026-12-03T00:00:00+00:00",
        },
    }
    tourist_profiles: dict[str, dict[str, Any]] = {
        "tourist-1": {
            "user_id": "tourist-1",
            "home_city": "Bengaluru",
            "home_state": "Karnataka",
            "travel_interests": ["Heritage", "Nature"],
        }
    }
    audit_events: list[dict[str, Any]] = []
    user_repo = _InMemoryUserRepo(users, tourist_profiles)
    audit_repo = _InMemoryAuditRepo(audit_events)
    dash_repo = _InMemoryDashboardRepo(users, tourist_profiles, audit_events)
    dash_service = DashboardService(
        dashboard_repo=dash_repo,  # type: ignore[arg-type]
        user_repo=user_repo,  # type: ignore[arg-type]
        audit_repo=audit_repo,  # type: ignore[arg-type]
    )

    app = create_application()
    app.dependency_overrides[get_user_repository] = lambda: user_repo
    app.dependency_overrides[admin_router.get_dashboard_service] = lambda: dash_service
    app.dependency_overrides[biz_router.get_business_dashboard_service] = lambda: dash_service
    app.dependency_overrides[tourist_router.get_dashboard_service] = lambda: dash_service
    app.dependency_overrides[admin_rate_limiter.check] = lambda: None
    app.dependency_overrides[auth_rate_limiter.check] = lambda: None
    return TestClient(app)


def test_admin_overview_tourists_catalog_reports_and_audit(phase6_client: TestClient) -> None:
    admin_aal2 = {"Authorization": f"Bearer {_make_token('admin-1', 'aal2')}"}
    admin_aal1 = {"Authorization": f"Bearer {_make_token('admin-1', 'aal1')}"}
    tourist_hdr = {"Authorization": f"Bearer {_make_token('tourist-1')}"}

    # Enforce MFA + admin role on /admin/overview
    assert phase6_client.get("/api/v1/admin/overview", headers=tourist_hdr).status_code == 403
    assert phase6_client.get("/api/v1/admin/overview", headers=admin_aal1).status_code == 403

    # 1. Admin Overview real aggregate stats
    ov = phase6_client.get("/api/v1/admin/overview", headers=admin_aal2)
    assert ov.status_code == 200
    data = ov.json()["data"]
    assert data["total_tourists"] == 2
    assert data["total_business_owners"] == 1
    assert data["total_businesses"] == 2
    assert data["approved_businesses"] == 1
    assert data["pending_verification_applications"] == 1
    assert data["total_services"] == 2
    assert data["published_services"] == 1
    assert len(data["services_by_category"]) == 2

    # 2. Admin Tourist Management + Audit Trail + Self/Admin protection
    t_list = phase6_client.get("/api/v1/admin/tourists?q=Aarav", headers=admin_aal2)
    assert t_list.status_code == 200
    assert t_list.json()["data"]["total"] == 1
    assert "password" not in str(t_list.json()).lower()

    # Cannot moderate admin via tourist endpoint
    assert (
        phase6_client.patch(
            "/api/v1/admin/tourists/owner-1/status",
            headers=admin_aal2,
            json={"account_status": "suspended", "reason": "Test non-tourist"},
        ).status_code
        == 403
    )

    restrict = phase6_client.patch(
        "/api/v1/admin/tourists/tourist-2/status",
        headers=admin_aal2,
        json={"account_status": "suspended", "reason": "Abusive behavior verified"},
    )
    assert restrict.status_code == 200
    assert restrict.json()["data"]["account_status"] == "suspended"

    restore = phase6_client.patch(
        "/api/v1/admin/tourists/tourist-2/status",
        headers=admin_aal2,
        json={"account_status": "active", "reason": "Appeal approved"},
    )
    assert restore.status_code == 200
    assert restore.json()["data"]["account_status"] == "active"

    # 3. Admin Destination & Category Management (non-destructive)
    new_dest = phase6_client.post(
        "/api/v1/admin/catalog/destinations",
        headers=admin_aal2,
        json={
            "district_id": "dist-1",
            "name": "Chamundi Hill",
            "locality": "Mysuru",
            "description": "Sacred hilltop overlooking Mysuru city with panoramic views.",
            "publication_status": "published",
        },
    )
    assert new_dest.status_code == 201
    created_dest_id = new_dest.json()["data"]["id"]

    toggled_cat = phase6_client.patch(
        "/api/v1/admin/catalog/categories/cat-2",
        headers=admin_aal2,
        json={"is_active": False},
    )
    assert toggled_cat.status_code == 200
    assert toggled_cat.json()["data"]["is_active"] is False

    # 4. Reports + CSV Export (with formula-injection escape)
    for rtype in (
        "tourist_registrations",
        "business_registrations",
        "verification_status",
        "services_by_category",
        "businesses_by_district",
        "service_publication_status",
    ):
        rep = phase6_client.get(f"/api/v1/admin/reports?report_type={rtype}", headers=admin_aal2)
        assert rep.status_code == 200
        assert rep.json()["data"]["report_type"] == rtype

    csv_res = phase6_client.get(
        "/api/v1/admin/reports/export?report_type=business_registrations",
        headers=admin_aal2,
    )
    assert csv_res.status_code == 200
    assert "text/csv" in csv_res.headers["content-type"]
    assert "'=SUM(1,2) Mysuru Walks" in csv_res.text

    # 5. Audit Logs verification
    aud = phase6_client.get("/api/v1/admin/audit-logs", headers=admin_aal2)
    assert aud.status_code == 200
    events = [item["event_type"] for item in aud.json()["data"]["items"]]
    assert "tourist_account_suspended" in events
    assert "tourist_account_restored" in events
    assert "admin_destination_created" in events
    assert created_dest_id


def test_business_owner_overview_and_tourist_saved_flow(phase6_client: TestClient) -> None:
    owner_hdr = {"Authorization": f"Bearer {_make_token('owner-1')}"}
    tourist1_hdr = {"Authorization": f"Bearer {_make_token('tourist-1')}"}
    tourist2_hdr = {"Authorization": f"Bearer {_make_token('tourist-2')}"}
    admin_aal2 = {"Authorization": f"Bearer {_make_token('admin-1', 'aal2')}"}

    # 1. Business Owner Dashboard Overview
    biz_ov = phase6_client.get("/api/v1/businesses/dashboard-overview", headers=owner_hdr)
    assert biz_ov.status_code == 200
    bdata = biz_ov.json()["data"]
    assert bdata["registered_businesses"] == 2
    assert bdata["approved_businesses"] == 1
    assert bdata["pending_applications"] == 1
    assert bdata["total_services"] == 2
    assert bdata["published_services"] == 1
    assert bdata["unpublished_services"] == 1
    assert bdata["unread_notifications"] == 1
    assert len(bdata["services_requiring_attention"]) == 1

    # Role separation check
    assert phase6_client.get("/api/v1/tourists/dashboard", headers=owner_hdr).status_code == 403

    # 2. Tourist Saved Destinations & Services (idempotency + unavailable protection + isolation)
    # Cannot save archived destination or unpublished service
    assert (
        phase6_client.post("/api/v1/tourists/saved/destinations/dest-2", headers=tourist1_hdr).status_code
        == 404
    )
    assert (
        phase6_client.post("/api/v1/tourists/saved/services/svc-2", headers=tourist1_hdr).status_code
        == 404
    )

    # Save published destination & service twice (duplicate prevention)
    assert (
        phase6_client.post("/api/v1/tourists/saved/destinations/dest-1", headers=tourist1_hdr).status_code
        == 200
    )
    dup = phase6_client.post("/api/v1/tourists/saved/destinations/dest-1", headers=tourist1_hdr)
    assert dup.status_code == 200
    assert dup.json()["data"]["destination_ids"] == ["dest-1"]

    svc_save = phase6_client.post("/api/v1/tourists/saved/services/svc-1", headers=tourist1_hdr)
    assert svc_save.status_code == 200
    assert svc_save.json()["data"]["service_ids"] == ["svc-1"]

    # Tourist 2 cannot see Tourist 1 saved items
    t2_saved = phase6_client.get("/api/v1/tourists/saved", headers=tourist2_hdr)
    assert t2_saved.status_code == 200
    assert t2_saved.json()["data"]["destinations"] == []
    assert t2_saved.json()["data"]["services"] == []

    # Archive dest-1 later -> Tourist 1 still sees it cleanly marked unavailable and can remove it
    phase6_client.patch(
        "/api/v1/admin/catalog/destinations/dest-1",
        headers=admin_aal2,
        json={"publication_status": "archived"},
    )
    t1_saved = phase6_client.get("/api/v1/tourists/saved", headers=tourist1_hdr)
    assert t1_saved.status_code == 200
    saved_dest = t1_saved.json()["data"]["destinations"][0]
    assert saved_dest["is_available"] is False
    assert "archived" in saved_dest["unavailable_reason"].lower()

    # Tourist Dashboard & Notifications
    tdash = phase6_client.get("/api/v1/tourists/dashboard", headers=tourist1_hdr)
    assert tdash.status_code == 200
    tdata = tdash.json()["data"]
    assert tdata["saved_destinations_count"] == 1
    assert tdata["saved_services_count"] == 1
    assert tdata["unread_notifications"] == 1
    assert tdata["profile_completion"]["percentage"] == 80  # missing avatar_url

    phase6_client.post("/api/v1/tourists/notifications/notif-t1/read", headers=tourist1_hdr)
    tdash2 = phase6_client.get("/api/v1/tourists/dashboard", headers=tourist1_hdr)
    assert tdash2.json()["data"]["unread_notifications"] == 0

    # Remove saved destination
    rem = phase6_client.delete("/api/v1/tourists/saved/destinations/dest-1", headers=tourist1_hdr)
    assert rem.status_code == 200
    assert rem.json()["data"]["destination_ids"] == []
