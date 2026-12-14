"""Comprehensive Phase 5 tests for category-specific services, pricing, availability, Cloudinary folders & admin moderation."""

from datetime import date, datetime, timezone
from typing import Any

from fastapi.testclient import TestClient
import jwt
import pytest

from app.api.v1 import admin as admin_router
from app.api.v1 import services as svc_router
from app.core.config import get_settings
from app.core.permissions import get_user_repository
from app.core.rate_limit import admin_rate_limiter, auth_rate_limiter
from app.integrations.cloudinary import build_cloudinary_folder
from app.main import create_application
from app.repositories.public_repository import PublicRepository
from app.schemas.service import compute_discount_percent, validate_service_category_details
from app.services.service_management_service import ServiceManagementService

TEST_JWT_SECRET = "phase5-test-only-hs256-secret-with-32-plus-bytes"
TEST_SUPABASE_URL = "https://phase5-test.supabase.co"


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
    def __init__(self, users: dict[str, dict[str, Any]]) -> None:
        self.users = users

    def get_user_security_context(self, user_id: str) -> dict[str, Any] | None:
        return self.users.get(user_id)


class _InMemoryAuditRepo:
    def __init__(self) -> None:
        self.events: list[dict[str, Any]] = []

    def record_event(self, **kwargs: Any) -> None:
        self.events.append(kwargs)


class _InMemoryPhase5ServiceRepo:
    def __init__(self) -> None:
        self._seq = 0
        self.categories = [
            {"id": f"cat-{i+1}", "slug": slug, "name": name, "is_active": True}
            for i, (slug, name) in enumerate(
                [
                    ("accommodation", "Accommodation"),
                    ("tourist-guides", "Tourist Guides"),
                    ("cultural-activities", "Cultural Activities"),
                    ("local-food", "Local Food"),
                    ("adventure-tourism", "Adventure Tourism"),
                    ("transportation", "Transportation"),
                    ("handicrafts", "Handicrafts"),
                    ("rural-tourism", "Rural Tourism"),
                ]
            )
        ]
        self.businesses: dict[str, dict[str, Any]] = {
            "biz-approved-1": {
                "id": "biz-approved-1",
                "owner_user_id": "owner-a",
                "business_name": "Kodagu Misty Retreat",
                "registration_ref": "ON-KA-2026-000001",
                "slug": "kodagu-misty-retreat",
                "district_id": "dist-kodagu",
                "district_name": "Kodagu",
                "locality": "Madikeri",
                "verification_status": "approved",
                "application_status": "approved",
                "publication_status": "published",
            },
            "biz-approved-2": {
                "id": "biz-approved-2",
                "owner_user_id": "owner-a",
                "business_name": "Mysuru Craft Studio",
                "registration_ref": "ON-KA-2026-000002",
                "slug": "mysuru-craft-studio",
                "district_id": "dist-mysuru",
                "district_name": "Mysuru",
                "locality": "Gokulam",
                "verification_status": "approved",
                "application_status": "approved",
                "publication_status": "published",
            },
            "biz-pending": {
                "id": "biz-pending",
                "owner_user_id": "owner-a",
                "business_name": "Pending Homestay",
                "registration_ref": "ON-KA-2026-000003",
                "slug": "pending-homestay",
                "district_id": "dist-kodagu",
                "district_name": "Kodagu",
                "locality": "Virajpet",
                "verification_status": "pending",
                "application_status": "under_review",
                "publication_status": "draft",
            },
            "biz-other-owner": {
                "id": "biz-other-owner",
                "owner_user_id": "owner-b",
                "business_name": "Hampi Tours",
                "registration_ref": "ON-KA-2026-000004",
                "slug": "hampi-tours",
                "district_id": "dist-vjn",
                "district_name": "Vijayanagara",
                "locality": "Hampi",
                "verification_status": "approved",
                "application_status": "approved",
                "publication_status": "published",
            },
        }
        # Only approved business+category pairs allow service creation
        self.mappings: dict[tuple[str, str], str] = {
            ("biz-approved-1", "cat-1"): "approved",  # accommodation approved
            ("biz-approved-1", "cat-8"): "under_review",  # rural-tourism NOT approved yet
            ("biz-approved-2", "cat-7"): "approved",  # handicrafts approved
            ("biz-pending", "cat-1"): "submitted",
            ("biz-other-owner", "cat-2"): "approved",
        }
        self.services: dict[str, dict[str, Any]] = {}
        self.details: dict[str, dict[str, Any]] = {}
        self.images: dict[str, list[dict[str, Any]]] = {}
        self.pricing: dict[str, list[dict[str, Any]]] = {}
        self.seasonal: dict[str, list[dict[str, Any]]] = {}
        self.schedules: dict[str, dict[str, Any]] = {}
        self.overrides: dict[str, list[dict[str, Any]]] = {}
        self.mod_logs: dict[str, list[dict[str, Any]]] = {}

    def get_eligible_owner_contexts(self, owner_user_id: str) -> list[dict[str, Any]]:
        out = []
        for b in self.businesses.values():
            if (
                b["owner_user_id"] == owner_user_id
                and b["verification_status"] == "approved"
                and b["publication_status"] == "published"
            ):
                cats = [
                    {"category_id": c["id"], "category_slug": c["slug"], "category_name": c["name"]}
                    for c in self.categories
                    if self.mappings.get((b["id"], c["id"])) == "approved"
                ]
                if cats:
                    out.append(
                        {
                            "business_id": b["id"],
                            "business_name": b["business_name"],
                            "registration_ref": b["registration_ref"],
                            "district_id": b["district_id"],
                            "district_name": b["district_name"],
                            "locality": b["locality"],
                            "approved_categories": cats,
                        }
                    )
        return out

    def get_business_category_eligibility(
        self, *, business_id: str, category_slug: str
    ) -> dict[str, Any] | None:
        biz = self.businesses.get(business_id)
        cat = next((c for c in self.categories if c["slug"] == category_slug), None)
        if not biz or not cat:
            return None
        return {
            "business": biz,
            "category": cat,
            "category_verification_status": self.mappings.get((business_id, cat["id"])),
        }

    def check_duplicate_service_title(
        self, *, business_id: str, category_id: str, title: str, exclude_service_id: str | None = None
    ) -> bool:
        norm = title.strip().lower()
        for sid, s in self.services.items():
            if exclude_service_id and sid == exclude_service_id:
                continue
            if (
                s["business_id"] == business_id
                and s["category_id"] == category_id
                and s["title"].strip().lower() == norm
            ):
                return True
        return False

    def create_service(
        self,
        *,
        business_id: str,
        category_id: str,
        category_slug: str,
        service_data: dict[str, Any],
        category_details: dict[str, Any],
        pricing_rows: list[dict[str, Any]],
        seasonal_rows: list[dict[str, Any]],
        schedule_data: dict[str, Any] | None,
        override_rows: list[dict[str, Any]],
    ) -> str:
        self._seq += 1
        sid = f"svc-uuid-{self._seq}"
        now = datetime.now(timezone.utc).isoformat()
        self.services[sid] = {
            "id": sid,
            "business_id": business_id,
            "category_id": category_id,
            "category_slug": category_slug,
            "slug": f"svc-{self._seq}",
            "publication_status": "draft",
            "is_active": True,
            "moderation_reason": None,
            "published_at": None,
            "archived_at": None,
            "moderated_at": None,
            "created_at": now,
            "updated_at": now,
            **service_data,
        }
        self.details[sid] = dict(category_details)
        self.images[sid] = []
        self.replace_service_pricing(
            service_id=sid, pricing_rows=pricing_rows, seasonal_rows=seasonal_rows
        )
        if schedule_data:
            self.replace_service_availability(
                service_id=sid, schedule_data=schedule_data, override_rows=override_rows
            )
        self.mod_logs[sid] = []
        return sid

    def update_service_core_and_details(
        self, *, service_id: str, category_slug: str, core_patch: dict[str, Any], category_details: dict[str, Any] | None
    ) -> None:
        self.services[service_id].update(core_patch)
        self.services[service_id]["updated_at"] = datetime.now(timezone.utc).isoformat()
        if category_details is not None:
            self.details[service_id] = dict(category_details)

    def replace_service_pricing(
        self, *, service_id: str, pricing_rows: list[dict[str, Any]], seasonal_rows: list[dict[str, Any]]
    ) -> None:
        self.pricing[service_id] = [
            {
                "id": f"pr-{service_id}-{i+1}",
                "currency": "INR",
                "discount_percent": compute_discount_percent(
                    int(r["base_amount_paise"]), r.get("discounted_amount_paise")
                ),
                **r,
            }
            for i, r in enumerate(pricing_rows)
        ]
        self.seasonal[service_id] = [
            {
                "id": f"sp-{service_id}-{i+1}",
                "discount_percent": compute_discount_percent(
                    int(r["price_paise"]), r.get("discounted_amount_paise")
                ),
                **r,
            }
            for i, r in enumerate(seasonal_rows)
        ]

    def replace_service_availability(
        self, *, service_id: str, schedule_data: dict[str, Any], override_rows: list[dict[str, Any]]
    ) -> None:
        self.schedules[service_id] = dict(schedule_data)
        self.overrides[service_id] = [
            {"id": f"ov-{service_id}-{i+1}", "reserved_capacity": 0, **ov}
            for i, ov in enumerate(override_rows)
        ]

    def transition_service_status(
        self, *, service_id: str, prev_status: str, new_status: str, patch: dict[str, Any]
    ) -> None:
        svc = self.services[service_id]
        if svc["publication_status"] != prev_status:
            raise RuntimeError("STATUS_CONFLICT")
        svc["publication_status"] = new_status
        svc.update(patch)
        svc["updated_at"] = datetime.now(timezone.utc).isoformat()

    def record_moderation_log(
        self, *, service_id: str, moderator_admin_id: str, action: str, previous_status: str, new_status: str, reason: str | None
    ) -> None:
        self.mod_logs.setdefault(service_id, []).insert(
            0,
            {
                "id": f"mod-{len(self.mod_logs[service_id])+1}",
                "action": action,
                "previous_status": previous_status,
                "new_status": new_status,
                "reason": reason,
                "moderator_name": "Admin Reviewer",
                "created_at": datetime.now(timezone.utc).isoformat(),
            },
        )

    def get_service_bundle(self, service_id: str) -> dict[str, Any] | None:
        s = self.services.get(service_id)
        if not s:
            return None
        biz = self.businesses[s["business_id"]]
        cat = next(c for c in self.categories if c["id"] == s["category_id"])
        pr_list = self.pricing.get(service_id, [])
        first_pr = pr_list[0] if pr_list else None
        sched = self.schedules.get(service_id)
        return {
            **s,
            "owner_user_id": biz["owner_user_id"],
            "business_name": biz["business_name"],
            "business_slug": biz["slug"],
            "business_verification_status": biz["verification_status"],
            "business_publication_status": biz["publication_status"],
            "category_name": cat["name"],
            "category_verification_status": self.mappings.get((s["business_id"], s["category_id"])),
            "district_name": biz["district_name"],
            "primary_image_url": None,
            "starting_price_paise": first_pr["base_amount_paise"] if first_pr else None,
            "discounted_price_paise": first_pr.get("discounted_amount_paise") if first_pr else None,
            "discount_percent": first_pr.get("discount_percent", 0) if first_pr else 0,
            "pricing_unit": first_pr["unit_type"] if first_pr else None,
            "availability_summary": f"Cap {sched['default_capacity']}" if sched else None,
            "is_temporarily_unavailable": bool(sched and sched.get("is_temporarily_unavailable")),
            "included_items": s.get("included_items", []),
            "excluded_items": s.get("excluded_items", []),
            "category_details": self.details.get(service_id, {}),
            "images": self.images.get(service_id, []),
            "pricing": pr_list,
            "seasonal_pricing": self.seasonal.get(service_id, []),
            "availability_schedule": sched,
            "date_overrides": self.overrides.get(service_id, []),
            "moderation_logs": self.mod_logs.get(service_id, []),
        }

    def list_services_paginated(
        self,
        *,
        owner_user_id: str | None = None,
        business_id: str | None = None,
        category_slug: str | None = None,
        publication_status: str | None = None,
        q: str | None = None,
        page: int = 1,
        page_size: int = 12,
    ) -> dict[str, Any]:
        bundles = [self.get_service_bundle(sid) for sid in self.services]
        scoped = [
            b
            for b in bundles
            if b is not None
            and (owner_user_id is None or b["owner_user_id"] == owner_user_id)
            and (business_id is None or b["business_id"] == business_id)
        ]
        counts: dict[str, int] = {}
        for b in scoped:
            st = b["publication_status"]
            counts[st] = counts.get(st, 0) + 1
        filtered = [
            b
            for b in scoped
            if (category_slug is None or b["category_slug"] == category_slug)
            and (publication_status is None or b["publication_status"] == publication_status)
            and (not q or q.lower() in b["title"].lower())
        ]
        start = (page - 1) * page_size
        return {"items": filtered[start : start + page_size], "total": len(filtered), "status_counts": counts}


def test_all_eight_service_category_validators_and_discount_math() -> None:
    samples = {
        "accommodation": {
            "stay_type": "Heritage Room",
            "available_rooms": 4,
            "max_guests": 3,
            "bedrooms": 1,
            "bed_type": "King Bed",
            "facilities": ["Wi-Fi", "Parking"],
            "check_in_time": "13:00",
            "check_out_time": "11:00",
            "breakfast_included": True,
        },
        "tourist-guides": {
            "languages_spoken": ["English", "Hindi"],
            "years_experience": 5,
            "specialization": "Hampi Heritage",
            "destinations_covered": ["Vittala Temple", "Virupaksha"],
            "tour_duration_hours": 6,
            "max_group_size": 12,
            "meeting_location": "Hampi Bazaar Arch",
        },
        "cultural-activities": {
            "art_form": "Yakshagana Performance",
            "venue_name": "Town Kalamandira",
            "duration_minutes": 120,
            "session_timing": "18:30 - 20:30",
            "participant_capacity": 80,
            "indoor_venue": True,
        },
        "local-food": {
            "cuisine_style": "Malnad Home Cuisine",
            "meal_types": ["Lunch", "Dinner"],
            "menu_items": ["Akki Rotti", "Bamboo Shoot Curry"],
            "veg_nonveg_options": ["Vegetarian", "Non-Vegetarian"],
            "seating_capacity": 24,
            "meal_timings": "12:00 - 15:30, 19:00 - 22:00",
            "fssai_declared": True,
        },
        "adventure-tourism": {
            "activity_type": "Kumara Parvatha Guided Trek",
            "duration_minutes": 480,
            "difficulty_level": "challenging",
            "participant_capacity": 15,
            "min_age_years": 16,
            "safety_instructions": "Carry 2L water and trek boots; follow lead guide.",
            "equipment_provided": ["First-Aid Kit", "Trek Poles"],
        },
        "transportation": {
            "vehicle_type": "Toyota Innova Crysta",
            "passenger_capacity": 6,
            "available_vehicles": 2,
            "service_areas": ["Kodagu", "Mysuru"],
            "pickup_dropoff_options": "Madikeri town & Mysuru railway station",
            "service_duration": "Full Day (8 hrs / 80 km)",
        },
        "handicrafts": {
            "product_name": "Channapatna Carved Chess Set",
            "craft_tradition": "Channapatna Lacquerware",
            "material": "Ivory Wood & Natural Lac",
            "dimensions": "30cm x 30cm",
            "available_quantity": 18,
            "preparation_time_days": 2,
            "origin_region": "Ramanagara",
        },
        "rural-tourism": {
            "experience_type": "Coffee Estate & Pepper Trail",
            "village_location": "Suntikoppa, Kodagu",
            "included_activities": ["Estate Walk", "Roasting Demo"],
            "duration_hours": 3,
            "visitor_capacity": 20,
            "available_timings": "09:00 AM & 03:30 PM",
        },
    }
    for slug, data in samples.items():
        validated = validate_service_category_details(slug, data, strict=True)
        assert validated

    assert compute_discount_percent(400000, 320000) == 20
    assert compute_discount_percent(400000, None) == 0


def test_cloudinary_phase5_service_folders() -> None:
    assert (
        build_cloudinary_folder(scope="service_cover", user_id="u1", business_id="b-1", service_id="s-9")
        == "oorunodi/businesses/b-1/services/s-9/cover"
    )
    assert (
        build_cloudinary_folder(scope="service_gallery", user_id="u1", business_id="b-1", service_id="s-9")
        == "oorunodi/businesses/b-1/services/s-9/gallery"
    )


def test_phase5_end_to_end_services_pricing_availability_moderation_and_security(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("SUPABASE_URL", TEST_SUPABASE_URL)
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "sb_pub_test")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "sb_srv_test")
    monkeypatch.setenv("SUPABASE_JWT_SECRET", TEST_JWT_SECRET)
    get_settings.cache_clear()
    admin_rate_limiter.reset()
    auth_rate_limiter.reset()

    users = {
        "owner-a": {"id": "owner-a", "full_name": "Kavya Shetty", "email": "kavya@example.com", "account_status": "active", "roles": ["business_owner"]},
        "owner-b": {"id": "owner-b", "full_name": "Ravi Naik", "email": "ravi@example.com", "account_status": "active", "roles": ["business_owner"]},
        "admin-1": {"id": "admin-1", "full_name": "Admin Reviewer", "email": "admin@example.com", "account_status": "active", "roles": ["admin"]},
    }

    repo = _InMemoryPhase5ServiceRepo()
    audit = _InMemoryAuditRepo()
    mgr = ServiceManagementService(service_repo=repo, audit_repo=audit)  # type: ignore[arg-type]

    app = create_application()
    app.dependency_overrides[get_user_repository] = lambda: _InMemoryUserRepo(users)
    app.dependency_overrides[svc_router.get_service_management_service] = lambda: mgr
    app.dependency_overrides[admin_router.get_service_management_service] = lambda: mgr

    owner_a_tok = _make_token("owner-a")
    owner_b_tok = _make_token("owner-b")
    admin_aal1 = _make_token("admin-1", aal="aal1")
    admin_aal2 = _make_token("admin-1", aal="aal2")

    with TestClient(app) as client:
        # 1. Eligible contexts returns only approved businesses + approved categories
        ctx_res = client.get(
            "/api/v1/services/eligible-contexts",
            headers={"Authorization": f"Bearer {owner_a_tok}"},
        )
        assert ctx_res.status_code == 200
        contexts = ctx_res.json()["data"]
        assert len(contexts) == 2
        b1_ctx = next(c for c in contexts if c["business_id"] == "biz-approved-1")
        assert [c["category_slug"] for c in b1_ctx["approved_categories"]] == ["accommodation"]

        # 2. Block unapproved business and unapproved category
        bad_biz = client.post(
            "/api/v1/services",
            headers={"Authorization": f"Bearer {owner_a_tok}"},
            json={"business_id": "biz-pending", "category_slug": "accommodation", "title": "Blocked"},
        )
        assert bad_biz.status_code == 403

        bad_cat = client.post(
            "/api/v1/services",
            headers={"Authorization": f"Bearer {owner_a_tok}"},
            json={"business_id": "biz-approved-1", "category_slug": "rural-tourism", "title": "Blocked Cat"},
        )
        assert bad_cat.status_code == 403

        # 3. Create valid Accommodation service & Handicrafts service across 2 businesses
        s1_res = client.post(
            "/api/v1/services",
            headers={"Authorization": f"Bearer {owner_a_tok}"},
            json={
                "business_id": "biz-approved-1",
                "category_slug": "accommodation",
                "title": "Estate Pool Villa",
                "summary": "Private cottage overlooking coffee estate",
                "description": "Calm 2-bedroom cottage in Madikeri with estate breakfast.",
                "included_items": ["Breakfast", "Parking"],
                "excluded_items": ["Airport Transfer"],
                "category_details": {
                    "stay_type": "Villa",
                    "available_rooms": 3,
                    "max_guests": 4,
                    "bedrooms": 2,
                    "bed_type": "Queen Bed",
                    "facilities": ["Wi-Fi", "Hot Water"],
                    "check_in_time": "13:00",
                    "check_out_time": "11:00",
                },
            },
        )
        assert s1_res.status_code == 201
        s1_id = s1_res.json()["data"]["id"]

        # Duplicate service title blocked
        dup = client.post(
            "/api/v1/services",
            headers={"Authorization": f"Bearer {owner_a_tok}"},
            json={"business_id": "biz-approved-1", "category_slug": "accommodation", "title": "Estate Pool Villa"},
        )
        assert dup.status_code == 409

        # Multiple businesses: create Handicrafts service under biz-approved-2
        s2_res = client.post(
            "/api/v1/services",
            headers={"Authorization": f"Bearer {owner_a_tok}"},
            json={
                "business_id": "biz-approved-2",
                "category_slug": "handicrafts",
                "title": "Hand-Painted Channapatna Doll Set",
            },
        )
        assert s2_res.status_code == 201

        # 4. Pricing unit validation & discount computation + seasonal overlap guard
        wrong_unit = client.put(
            f"/api/v1/services/{s1_id}/pricing",
            headers={"Authorization": f"Bearer {owner_a_tok}"},
            json={
                "pricing": [
                    {"pricing_label": "Invalid Unit", "unit_type": "per_km", "base_amount_paise": 250000}
                ]
            },
        )
        assert wrong_unit.status_code == 422

        bad_discount = client.put(
            f"/api/v1/services/{s1_id}/pricing",
            headers={"Authorization": f"Bearer {owner_a_tok}"},
            json={
                "pricing": [
                    {
                        "pricing_label": "Night Rate",
                        "unit_type": "per_night",
                        "base_amount_paise": 250000,
                        "discounted_amount_paise": 300000,
                    }
                ]
            },
        )
        assert bad_discount.status_code == 422

        overlap_season = client.put(
            f"/api/v1/services/{s1_id}/pricing",
            headers={"Authorization": f"Bearer {owner_a_tok}"},
            json={
                "pricing": [
                    {"pricing_label": "Standard Room", "unit_type": "per_night", "base_amount_paise": 400000}
                ],
                "seasonal_pricing": [
                    {
                        "season_name": "Season A",
                        "start_date": "2026-12-20",
                        "end_date": "2026-12-30",
                        "price_paise": 500000,
                        "priority": 1,
                    },
                    {
                        "season_name": "Season B",
                        "start_date": "2026-12-24",
                        "end_date": "2027-01-02",
                        "price_paise": 550000,
                        "priority": 1,
                    },
                ],
            },
        )
        assert overlap_season.status_code == 422

        ok_pricing = client.put(
            f"/api/v1/services/{s1_id}/pricing",
            headers={"Authorization": f"Bearer {owner_a_tok}"},
            json={
                "pricing": [
                    {
                        "pricing_label": "Standard Villa Night",
                        "unit_type": "per_night",
                        "base_amount_paise": 500000,
                        "discounted_amount_paise": 400000,
                        "min_participants": 1,
                        "max_participants": 4,
                    }
                ],
                "seasonal_pricing": [
                    {
                        "season_name": "Winter Peak",
                        "start_date": "2026-12-20",
                        "end_date": "2027-01-05",
                        "price_paise": 600000,
                        "priority": 1,
                    }
                ],
            },
        )
        assert ok_pricing.status_code == 200
        assert ok_pricing.json()["data"]["pricing"][0]["discount_percent"] == 20

        # 5. Availability schedule validation (Asia/Kolkata + non-overlapping slots)
        overlap_slots = client.put(
            f"/api/v1/services/{s1_id}/availability",
            headers={"Authorization": f"Bearer {owner_a_tok}"},
            json={
                "available_weekdays": [1, 2, 3, 4, 5, 6, 7],
                "default_capacity": 3,
                "time_slots": [
                    {"slot_label": "Slot 1", "start_time": "09:00", "end_time": "12:00", "capacity": 2},
                    {"slot_label": "Slot 2", "start_time": "11:00", "end_time": "14:00", "capacity": 2},
                ],
            },
        )
        assert overlap_slots.status_code == 422

        ok_avail = client.put(
            f"/api/v1/services/{s1_id}/availability",
            headers={"Authorization": f"Bearer {owner_a_tok}"},
            json={
                "availability_mode": "room_inventory",
                "available_weekdays": [1, 2, 3, 4, 5, 6, 7],
                "operating_start_time": "12:00",
                "operating_end_time": "22:00",
                "default_capacity": 3,
                "date_overrides": [
                    {"available_date": "2026-12-31", "total_capacity": 0, "is_blocked": True, "notes": "Private family event"}
                ],
            },
        )
        assert ok_avail.status_code == 200

        # 6. Cross-account isolation
        assert (
            client.get(
                f"/api/v1/services/{s1_id}",
                headers={"Authorization": f"Bearer {owner_b_tok}"},
            ).status_code
            == 404
        )

        # 7. Publish & prevent duplicate publish
        pub_res = client.post(
            f"/api/v1/services/{s1_id}/status",
            headers={"Authorization": f"Bearer {owner_a_tok}"},
            json={"action": "publish"},
        )
        assert pub_res.status_code == 200
        assert pub_res.json()["data"]["publication_status"] == "published"

        assert (
            client.post(
                f"/api/v1/services/{s1_id}/status",
                headers={"Authorization": f"Bearer {owner_a_tok}"},
                json={"action": "publish"},
            ).status_code
            == 409
        )

        # 8. Admin MFA enforcement & moderation
        assert client.get("/api/v1/admin/services", headers={"Authorization": f"Bearer {admin_aal1}"}).status_code == 403
        assert client.get("/api/v1/admin/services", headers={"Authorization": f"Bearer {admin_aal2}"}).status_code == 200

        mod_res = client.post(
            f"/api/v1/admin/services/{s1_id}/moderate",
            headers={"Authorization": f"Bearer {admin_aal2}"},
            json={"action": "unpublish", "reason": "Pricing clarification needed"},
        )
        assert mod_res.status_code == 200
        assert mod_res.json()["data"]["publication_status"] == "unpublished"
        assert mod_res.json()["data"]["moderation_reason"] == "Pricing clarification needed"
        assert len(mod_res.json()["data"]["moderation_logs"]) == 1

    admin_rate_limiter.reset()
    auth_rate_limiter.reset()
    app.dependency_overrides.clear()
    get_settings.cache_clear()


def test_public_service_hydration_blocks_unapproved_category_mapping() -> None:
    class _FakeTable:
        def __init__(self, rows: list[dict[str, Any]]) -> None:
            self._rows = rows

        def select(self, *_args: Any) -> "_FakeTable":
            return self

        def eq(self, *_args: Any) -> "_FakeTable":
            return self

        def in_(self, *_args: Any) -> "_FakeTable":
            return self

        def is_(self, *_args: Any) -> "_FakeTable":
            return self

        def order(self, *_args: Any, **_kwargs: Any) -> "_FakeTable":
            return self

        def execute(self) -> Any:
            return type("Res", (), {"data": self._rows})()

    class _FakeAnonClient:
        def table(self, name: str) -> _FakeTable:
            if name == "businesses":
                return _FakeTable(
                    [
                        {
                            "id": "b1",
                            "registration_ref": "ON-KA-2026-000001",
                            "slug": "malnad-stay",
                            "business_name": "Malnad Stay",
                            "district_id": "d1",
                            "locality": "Madikeri",
                            "verification_status": "approved",
                            "publication_status": "published",
                        }
                    ]
                )
            if name == "districts":
                return _FakeTable([{"id": "d1", "name": "Kodagu", "slug": "kodagu", "region": "Malnad", "code": "KA-KDG"}])
            if name == "business_categories":
                return _FakeTable(
                    [
                        {"id": "c1", "slug": "accommodation", "name": "Accommodation", "name_kn": "ವಸತಿ", "description": "Stays", "icon_name": "Bed", "display_order": 1},
                        {"id": "c8", "slug": "rural-tourism", "name": "Rural Tourism", "name_kn": "ಗ್ರಾಮೀಣ", "description": "Rural", "icon_name": "Trees", "display_order": 8},
                    ]
                )
            if name == "business_category_mappings":
                return _FakeTable(
                    [
                        {"business_id": "b1", "category_id": "c1", "verification_status": "approved"},
                        {"business_id": "b1", "category_id": "c8", "verification_status": "suspended"},
                    ]
                )
            return _FakeTable([])

    pub_repo = PublicRepository(anon_client=_FakeAnonClient())  # type: ignore[arg-type]
    hydrated = pub_repo._hydrate_services(
        [
            {
                "id": "s1",
                "business_id": "b1",
                "category_id": "c1",
                "category_slug": "accommodation",
                "title": "Approved Villa",
                "slug": "approved-villa",
            },
            {
                "id": "s2",
                "business_id": "b1",
                "category_id": "c8",
                "category_slug": "rural-tourism",
                "title": "Suspended Category Trail",
                "slug": "suspended-category-trail",
            },
        ]
    )
    assert [s.id for s in hydrated] == ["s1"]
