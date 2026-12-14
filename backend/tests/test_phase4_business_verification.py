"""Comprehensive Phase 4 tests for multi-business registration, 8 category schemas, Cloudinary folders,
state-machine verification, cross-account isolation, public visibility, and mocked Resend emails.
"""

from datetime import datetime, timezone
from typing import Any

from fastapi.testclient import TestClient
import jwt
import pytest
from pydantic import SecretStr

from app.api.v1 import admin as admin_router
from app.api.v1 import businesses as biz_router
from app.core.config import Settings, get_settings
from app.core.permissions import get_user_repository
from app.core.rate_limit import admin_rate_limiter, auth_rate_limiter
from app.integrations.cloudinary import build_cloudinary_folder
from app.integrations.resend_client import ResendDispatchOutcome
from app.main import create_application
from app.schemas.business import validate_category_details_for_slug
from app.services.business_service import BusinessService
from app.services.email_service import EmailService

TEST_JWT_SECRET = "phase4-test-only-hs256-secret-with-32-plus-bytes"
TEST_SUPABASE_URL = "https://phase4-test.supabase.co"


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


class _StubResendClient:
    def __init__(self) -> None:
        self.calls: list[dict[str, Any]] = []

    def send_email(self, **kwargs: Any) -> ResendDispatchOutcome:
        self.calls.append(kwargs)
        return ResendDispatchOutcome(
            accepted=True,
            provider_message_id=f"re_phase4_{len(self.calls)}",
            attempt_count=1,
            retryable=False,
        )


class _InMemoryEmailRepo:
    def __init__(self) -> None:
        self.events: dict[str, dict[str, Any]] = {}

    def create_or_get_pending_event(self, **kwargs: Any) -> tuple[dict[str, Any], bool]:
        key = kwargs["idempotency_reference"]
        if key in self.events:
            return self.events[key], False
        row = {"id": f"evt-{len(self.events) + 1}", "delivery_status": "pending", "attempt_count": 0, **kwargs}
        self.events[key] = row
        return row, True

    def mark_accepted(self, *, event_id: str | None, resend_message_id: str | None, attempt_count: int) -> None:
        for row in self.events.values():
            if row["id"] == event_id:
                row["delivery_status"] = "accepted"
                row["resend_message_id"] = resend_message_id

    def mark_attempt_failed(self, **_kwargs: Any) -> str:
        return "failed"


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


class _InMemoryPhase4BusinessRepo:
    """In-memory relational simulator enforcing unique references, versions, docs, and admin notes."""

    def __init__(self, users: dict[str, dict[str, Any]]) -> None:
        self.users = users
        self._seq = 0
        self._biz_seq = 0
        self.categories = [
            {"id": f"cat-{i+1}", "slug": slug, "name": name, "description": name, "icon_name": "Star", "display_order": i + 1, "document_requirements": [
                {"id": f"req-{i+1}-1", "category_id": f"cat-{i+1}", "category_slug": slug, "requirement_key": "identity_proof", "document_type": "identity", "label": "Identity Proof", "description": "Govt ID", "is_required": True, "display_order": 1},
                {"id": f"req-{i+1}-2", "category_id": f"cat-{i+1}", "category_slug": slug, "requirement_key": "reg_doc", "document_type": "registration", "label": "Registration Document", "description": "Business registration", "is_required": True, "display_order": 2},
            ]}
            for i, (slug, name) in enumerate([
                ("accommodation", "Accommodation"),
                ("tourist-guides", "Tourist Guides"),
                ("cultural-activities", "Cultural Activities"),
                ("local-food", "Local Food"),
                ("adventure-tourism", "Adventure Tourism"),
                ("transportation", "Transportation"),
                ("handicrafts", "Handicrafts"),
                ("rural-tourism", "Rural Tourism"),
            ])
        ]
        self.districts = {"dist-mysuru": "Mysuru", "dist-kodagu": "Kodagu"}
        self.taluks = {"taluk-madikeri": ("dist-kodagu", "Madikeri")}
        self.businesses: dict[str, dict[str, Any]] = {}
        self.addresses: dict[str, dict[str, Any]] = {}
        self.mappings: dict[str, list[dict[str, Any]]] = {}
        self.cat_details: dict[str, dict[str, dict[str, Any]]] = {}
        self.images: dict[str, list[dict[str, Any]]] = {}
        self.documents: dict[str, list[dict[str, Any]]] = {}
        self.versions: dict[str, list[dict[str, Any]]] = {}
        self.history: dict[str, list[dict[str, Any]]] = {}
        self.admin_notes: dict[str, list[dict[str, Any]]] = {}
        self.notifications: dict[str, list[dict[str, Any]]] = {}

    def next_registration_ref(self) -> str:
        self._seq += 1
        return f"ON-KA-2026-{self._seq:06d}"

    def list_categories_with_requirements(self) -> list[dict[str, Any]]:
        return self.categories

    def get_categories_by_slugs(self, slugs: list[str]) -> dict[str, dict[str, Any]]:
        return {c["slug"]: c for c in self.categories if c["slug"] in slugs}

    def validate_district_taluk(self, district_id: str | None, taluk_id: str | None) -> bool:
        if district_id and district_id not in self.districts:
            return False
        if taluk_id:
            pair = self.taluks.get(taluk_id)
            if not pair or pair[0] != district_id:
                return False
        return True

    def get_owned_businesses(self, owner_user_id: str) -> list[dict[str, Any]]:
        return [
            {
                **b,
                "district_name": self.districts.get(str(b.get("district_id") or "")),
                "categories": [
                    {
                        **m,
                        "category_slug": next(c["slug"] for c in self.categories if c["id"] == m["category_id"]),
                        "category_name": next(c["name"] for c in self.categories if c["id"] == m["category_id"]),
                        "details": {},
                    }
                    for m in self.mappings.get(b["id"], [])
                ],
            }
            for b in self.businesses.values()
            if b["owner_user_id"] == owner_user_id
        ]

    def create_business_draft(self, *, owner_user_id: str, business_data: dict[str, Any], location_data: dict[str, Any], category_entries: list[dict[str, Any]]) -> str:
        self._biz_seq += 1
        bid = f"biz-uuid-{self._biz_seq}"
        ref = self.next_registration_ref()
        now = datetime.now(timezone.utc).isoformat()
        self.businesses[bid] = {
            "id": bid,
            "registration_ref": ref,
            "slug": f"biz-{self._biz_seq}",
            "owner_user_id": owner_user_id,
            **business_data,
            "district_id": location_data.get("district_id"),
            "taluk_id": location_data.get("taluk_id"),
            "locality": location_data.get("locality"),
            "verification_status": "draft",
            "application_status": "draft",
            "publication_status": "draft",
            "onboarding_completed": False,
            "current_version": 1,
            "last_decision_reason": None,
            "registered_at": now,
            "submitted_at": None,
            "under_review_at": None,
            "approved_at": None,
            "suspended_at": None,
        }
        self.addresses[bid] = dict(location_data)
        self.mappings[bid] = [
            {"id": f"map-{bid}-{i}", "category_id": e["category_id"], "is_primary": e["is_primary"], "verification_status": "draft", "decision_reason": None, "reviewed_at": None}
            for i, e in enumerate(category_entries)
        ]
        self.cat_details[bid] = {e["category_id"]: e["details"] for e in category_entries}
        self.images[bid] = []
        self.documents[bid] = []
        self.versions[bid] = []
        self.history[bid] = []
        self.admin_notes[bid] = []
        return bid

    def update_business_draft(self, *, business_id: str, business_patch: dict[str, Any], location_data: dict[str, Any] | None, category_entries: list[dict[str, Any]] | None) -> None:
        biz = self.businesses[business_id]
        if biz["application_status"] != prev_app_status:
            raise RuntimeError("STATUS_CONFLICT")
        biz.update(business_patch)
        if location_data is not None:
            biz["district_id"] = location_data.get("district_id")
            biz["taluk_id"] = location_data.get("taluk_id")
            biz["locality"] = location_data.get("locality")
            self.addresses[business_id] = dict(location_data)
        if category_entries is not None:
            existing_status = {m["category_id"]: m["verification_status"] for m in self.mappings.get(business_id, [])}
            self.mappings[business_id] = [
                {
                    "id": f"map-{business_id}-{i}",
                    "category_id": e["category_id"],
                    "is_primary": e["is_primary"],
                    "verification_status": existing_status.get(e["category_id"], "draft"),
                    "decision_reason": None,
                    "reviewed_at": None,
                }
                for i, e in enumerate(category_entries)
            ]
            self.cat_details[business_id] = {e["category_id"]: e["details"] for e in category_entries}

    def attach_test_document(self, business_id: str, doc_type: str, doc_id: str | None = None) -> dict[str, Any]:
        docs = self.documents[business_id]
        row = {
            "id": doc_id or f"doc-{len(docs) + 1}",
            "business_id": business_id,
            "media_asset_id": f"asset-{len(docs) + 1}",
            "category_id": None,
            "document_type": doc_type,
            "document_label": doc_type.title(),
            "resource_type": "raw",
            "delivery_type": "authenticated",
            "filename": f"{doc_type}.pdf",
            "mime_type": "application/pdf",
            "bytes_size": 2048,
            "version_number": 1 + sum(1 for d in docs if d["document_type"] == doc_type),
            "verification_status": "pending",
            "rejection_reason": None,
            "verified_at": None,
            "uploaded_at": datetime.now(timezone.utc).isoformat(),
        }
        docs.insert(0, row)
        return row

    def get_business_bundle(self, *, business_id: str, include_admin_notes: bool = False) -> dict[str, Any] | None:
        biz = self.businesses.get(business_id)
        if not biz:
            return None
        addr = self.addresses.get(business_id, {})
        owner = self.users.get(biz["owner_user_id"], {})
        cats = []
        reqs = []
        for m in self.mappings.get(business_id, []):
            cmeta = next(c for c in self.categories if c["id"] == m["category_id"])
            cats.append({
                **m,
                "category_slug": cmeta["slug"],
                "category_name": cmeta["name"],
                "details": self.cat_details[business_id].get(m["category_id"], {}),
            })
            reqs.extend(cmeta["document_requirements"])
        return {
            **biz,
            "owner_name": owner.get("full_name"),
            "owner_email": owner.get("email"),
            "owner_phone": owner.get("phone"),
            "location": {
                **addr,
                "district_name": self.districts.get(str(addr.get("district_id") or "")),
                "taluk_name": self.taluks.get(str(addr.get("taluk_id") or ""), (None, None))[1],
            },
            "categories": cats,
            "images": self.images.get(business_id, []),
            "documents": self.documents.get(business_id, []),
            "document_requirements": reqs,
            "verification_history": [
                {**h, "review_notes": h.get("review_notes") if include_admin_notes else None}
                for h in self.history.get(business_id, [])
            ],
            "versions": self.versions.get(business_id, []),
            "admin_notes": self.admin_notes.get(business_id, []) if include_admin_notes else [],
        }

    def record_application_submission(self, *, business_id: str, actor_user_id: str, prev_ver_status: str, prev_app_status: str, next_version: int, is_resubmission: bool, submission_notes: str | None, snapshot_data: dict[str, Any]) -> None:
        now = datetime.now(timezone.utc).isoformat()
        biz = self.businesses[business_id]
        if biz["application_status"] != prev_app_status:
            raise RuntimeError("STATUS_CONFLICT")
        biz.update({"verification_status": "pending", "application_status": "submitted", "publication_status": "draft", "onboarding_completed": True, "current_version": next_version, "submitted_at": now})
        for m in self.mappings[business_id]:
            if m["verification_status"] in ("draft", "correction_required"):
                m["verification_status"] = "submitted"
        self.versions[business_id].insert(0, {"id": f"ver-{next_version}", "version_number": next_version, "application_status": "submitted", "submission_notes": submission_notes, "snapshot_data": snapshot_data, "created_at": now})
        self.history[business_id].insert(0, {"id": f"hist-{len(self.history[business_id])+1}", "previous_status": prev_ver_status, "new_status": "pending", "previous_app_status": prev_app_status, "new_app_status": "submitted", "decision_action": "resubmit" if is_resubmission else "submit", "application_version": next_version, "reviewed_by": actor_user_id, "reviewer_name": "Owner", "reviewed_at": now})

    def create_notification(self, *, user_id: str, notification_type: str, title: str, body: str, metadata: dict[str, Any] | None = None) -> None:
        self.notifications.setdefault(user_id, []).insert(0, {"id": f"notif-{len(self.notifications.get(user_id, [])) + 1}", "notification_type": notification_type, "title": title, "body": body, "is_read": False, "read_at": None, "metadata": metadata or {}, "created_at": datetime.now(timezone.utc).isoformat()})

    def count_unread_notifications(self, user_id: str) -> int:
        return sum(1 for n in self.notifications.get(user_id, []) if not n["is_read"])

    def list_owner_notifications(self, user_id: str) -> list[dict[str, Any]]:
        return self.notifications.get(user_id, [])

    def mark_notification_read(self, *, user_id: str, notification_id: str) -> bool:
        for n in self.notifications.get(user_id, []):
            if n["id"] == notification_id:
                n["is_read"] = True
                return True
        return False

    def list_admin_businesses(self, *, status_filter: str | None = None, q: str | None = None, **_kwargs: Any) -> dict[str, Any]:
        rows = list(self.businesses.values())
        counts: dict[str, int] = {}
        for r in rows:
            counts[r["application_status"]] = counts.get(r["application_status"], 0) + 1
        items = []
        for r in rows:
            if status_filter == "active_queue":
                if r["application_status"] not in ("submitted", "under_review"):
                    continue
            elif status_filter and r["application_status"] != status_filter:
                continue
            if q and q.lower() not in (r["business_name"] + r["registration_ref"]).lower():
                continue
            owner = self.users.get(r["owner_user_id"], {})
            docs = self.documents.get(r["id"], [])
            items.append({
                "id": r["id"],
                "registration_ref": r["registration_ref"],
                "slug": r["slug"],
                "business_name": r["business_name"],
                "owner_user_id": r["owner_user_id"],
                "owner_name": owner.get("full_name"),
                "owner_email": owner.get("email"),
                "district_name": self.districts.get(str(r.get("district_id") or "")),
                "locality": r.get("locality"),
                "verification_status": r["verification_status"],
                "application_status": r["application_status"],
                "publication_status": r["publication_status"],
                "current_version": r["current_version"],
                "category_names": [next(c["name"] for c in self.categories if c["id"] == m["category_id"]) for m in self.mappings[r["id"]]],
                "document_count": len(docs),
                "pending_document_count": sum(1 for d in docs if d["verification_status"] == "pending"),
                "submitted_at": r.get("submitted_at"),
                "registered_at": r.get("registered_at"),
                "last_decision_reason": r.get("last_decision_reason"),
            })
        return {"items": items, "total": len(items), "status_counts": counts}

    def update_document_decision(self, *, business_id: str, document_id: str, admin_user_id: str, decision: str, rejection_reason: str | None, internal_note: str | None, current_ver_status: str, current_app_status: str) -> dict[str, Any]:
        for d in self.documents.get(business_id, []):
            if d["id"] == document_id:
                d["verification_status"] = decision
                d["rejection_reason"] = rejection_reason if decision == "rejected" else None
                now = datetime.now(timezone.utc).isoformat()
                self.history[business_id].insert(0, {"id": f"hist-{len(self.history[business_id])+1}", "previous_status": current_ver_status, "new_status": current_ver_status, "previous_app_status": current_app_status, "new_app_status": current_app_status, "decision_action": "document_decision", "document_id": document_id, "reviewed_by": admin_user_id, "review_notes": internal_note, "rejection_reason": rejection_reason, "reviewed_at": now})
                if internal_note:
                    self.admin_notes[business_id].insert(0, {"id": f"note-{len(self.admin_notes[business_id])+1}", "author_admin_id": admin_user_id, "author_name": "Admin", "note": internal_note, "created_at": now})
                return d
        raise RuntimeError("Not found")

    def update_category_decision(self, *, business_id: str, category_id: str, admin_user_id: str, decision: str, reason: str | None, internal_note: str | None, current_ver_status: str, current_app_status: str) -> dict[str, Any]:
        for m in self.mappings.get(business_id, []):
            if m["category_id"] == category_id:
                m["verification_status"] = decision
                m["decision_reason"] = reason
                now = datetime.now(timezone.utc).isoformat()
                self.history[business_id].insert(0, {"id": f"hist-{len(self.history[business_id])+1}", "previous_status": current_ver_status, "new_status": current_ver_status, "previous_app_status": current_app_status, "new_app_status": current_app_status, "decision_action": "category_decision", "category_id": category_id, "reviewed_by": admin_user_id, "review_notes": internal_note, "rejection_reason": reason, "reviewed_at": now})
                return m
        raise RuntimeError("Not found")

    def apply_admin_business_transition(self, *, business_id: str, admin_user_id: str, action: str, prev_ver_status: str, new_ver_status: str, prev_app_status: str, new_app_status: str, new_pub_status: str, reason: str | None, internal_note: str | None, current_version: int, approved_category_ids: list[str] | None = None) -> None:
        now = datetime.now(timezone.utc).isoformat()
        biz = self.businesses[business_id]
        if biz["application_status"] != prev_app_status:
            raise RuntimeError("STATUS_CONFLICT")
        biz.update({"verification_status": new_ver_status, "application_status": new_app_status, "publication_status": new_pub_status, "last_decision_reason": reason})
        if new_app_status == "approved":
            biz["approved_at"] = now
            biz["onboarding_completed"] = True
            for m in self.mappings[business_id]:
                if approved_category_ids is None or m["category_id"] in approved_category_ids:
                    if m["verification_status"] in ("submitted", "under_review", "correction_required", "suspended"):
                        m["verification_status"] = "approved"
        elif new_app_status == "under_review":
            for m in self.mappings[business_id]:
                if m["verification_status"] in ("submitted", "draft"):
                    m["verification_status"] = "under_review"
        elif new_app_status == "correction_required":
            for m in self.mappings[business_id]:
                if m["verification_status"] in ("submitted", "under_review"):
                    m["verification_status"] = "correction_required"
        elif new_app_status == "suspended":
            for m in self.mappings[business_id]:
                if m["verification_status"] == "approved":
                    m["verification_status"] = "suspended"
        elif new_app_status == "rejected":
            for m in self.mappings[business_id]:
                m["verification_status"] = "rejected"
        self.history[business_id].insert(0, {"id": f"hist-{len(self.history[business_id])+1}", "previous_status": prev_ver_status, "new_status": new_ver_status, "previous_app_status": prev_app_status, "new_app_status": new_app_status, "decision_action": action, "application_version": current_version, "reviewed_by": admin_user_id, "review_notes": internal_note, "rejection_reason": reason, "reviewed_at": now})
        if internal_note:
            self.admin_notes[business_id].insert(0, {"id": f"note-{len(self.admin_notes[business_id])+1}", "author_admin_id": admin_user_id, "author_name": "Admin", "note": internal_note, "created_at": now})


def test_all_eight_dynamic_category_schemas_validate_independently() -> None:
    samples = {
        "accommodation": {"property_type": "Heritage Homestay", "room_count": 5, "guest_capacity": 14, "facilities": ["Wi-Fi", "Parking"]},
        "tourist-guides": {"years_experience": 6, "languages": ["English", "Kannada"], "specialization": "Hampi Vijayanagara", "operating_locations": ["Hampi", "Badami"]},
        "cultural-activities": {"activity_type": "Yakshagana", "organization_name": "Karavali Kala Sangha", "years_experience": 12, "participant_capacity": 60},
        "local-food": {"cuisines": ["Udupi", "Malnad"], "business_type": "Traditional Kitchen", "dining_capacity": 40},
        "adventure-tourism": {"activities": ["Trekking", "Kayaking"], "years_experience": 4, "safety_arrangements": "Certified guides, lifejackets, and first-aid kit"},
        "transportation": {"vehicle_types": ["Innova", "Tempo Traveller"], "fleet_size": 4, "service_areas": ["Mysuru", "Kodagu"]},
        "handicrafts": {"craft_type": "Channapatna Woodcraft", "years_experience": 20, "product_categories": ["Wooden Toys"], "workshop_details": "Live lathe demonstrations for visitors"},
        "rural-tourism": {"experience_type": "Coffee Estate Walk", "property_details": "25-acre shade-grown Arabica farm in Madikeri", "visitor_capacity": 20, "facilities": ["Parking", "Restrooms"]},
    }
    for slug, payload in samples.items():
        cleaned = validate_category_details_for_slug(slug, payload, strict=True)
        assert cleaned

    with pytest.raises(ValueError):
        validate_category_details_for_slug("accommodation", {"property_type": "Stay"}, strict=True)


def test_cloudinary_phase4_folder_hierarchy() -> None:
    assert build_cloudinary_folder(scope="business_profile", user_id="u1", business_id="b-123") == "oorunodi/businesses/b-123/profile/logo"
    assert build_cloudinary_folder(scope="business_cover", user_id="u1", business_id="b-123") == "oorunodi/businesses/b-123/profile/cover"
    assert build_cloudinary_folder(scope="business_gallery", user_id="u1", business_id="b-123") == "oorunodi/businesses/b-123/gallery"
    assert build_cloudinary_folder(scope="business_document", user_id="u1", business_id="b-123", document_type="permit") == "oorunodi/businesses/b-123/documents/permits"


def test_phase4_end_to_end_business_registration_verification_and_security(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("SUPABASE_URL", TEST_SUPABASE_URL)
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "sb_pub_test")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "sb_srv_test")
    monkeypatch.setenv("SUPABASE_JWT_SECRET", TEST_JWT_SECRET)
    get_settings.cache_clear()
    admin_rate_limiter.reset()
    auth_rate_limiter.reset()

    users = {
        "owner-a": {"id": "owner-a", "full_name": "Kavya Shetty", "email": "kavya@example.com", "phone": "+919876543210", "avatar_url": None, "preferred_language": "en", "account_status": "active", "roles": ["business_owner"]},
        "owner-b": {"id": "owner-b", "full_name": "Ravi Naik", "email": "ravi@example.com", "phone": None, "avatar_url": None, "preferred_language": "en", "account_status": "active", "roles": ["business_owner"]},
        "admin-1": {"id": "admin-1", "full_name": "Admin Reviewer", "email": "admin@example.com", "phone": None, "avatar_url": None, "preferred_language": "en", "account_status": "active", "roles": ["admin"]},
    }

    repo = _InMemoryPhase4BusinessRepo(users)
    stub_resend = _StubResendClient()
    email_svc = EmailService(
        settings=Settings(APP_ENV="test", RESEND_API_KEY=SecretStr("re_test_key_123"), EMAIL_ENABLED=True),
        resend_client=stub_resend,  # type: ignore[arg-type]
        email_repo=_InMemoryEmailRepo(),  # type: ignore[arg-type]
    )
    svc = BusinessService(business_repo=repo, audit_repo=_InMemoryAuditRepo(), email_service=email_svc)  # type: ignore[arg-type]

    app = create_application()
    app.dependency_overrides[get_user_repository] = lambda: _InMemoryUserRepo(users)
    app.dependency_overrides[biz_router.get_business_repository] = lambda: repo
    app.dependency_overrides[biz_router.get_business_service] = lambda: svc
    app.dependency_overrides[admin_router.get_business_service] = lambda: svc

    owner_a_tok = _make_token("owner-a")
    owner_b_tok = _make_token("owner-b")
    admin_aal1 = _make_token("admin-1", aal="aal1")
    admin_aal2 = _make_token("admin-1", aal="aal2")

    with TestClient(app) as client:
        # 1. Owner A creates two businesses -> sequential unique ON-KA-2026 references
        draft1 = client.post(
            "/api/v1/businesses",
            headers={"Authorization": f"Bearer {owner_a_tok}"},
            json={
                "business_name": "Malnad Misty Homestay",
                "ownership_type": "sole_proprietorship",
                "description": "Authentic family-run estate homestay nestled near Madikeri coffee hills.",
                "contact_email": "kavya@example.com",
                "contact_phone": "+919876543210",
                "location": {"district_id": "dist-kodagu", "taluk_id": "taluk-madikeri", "locality": "Madikeri", "address_line_1": "Estate Road 4", "postal_code": "571201"},
                "categories": [
                    {"category_slug": "accommodation", "is_primary": True, "details": {"property_type": "Homestay", "room_count": 4, "guest_capacity": 12, "facilities": ["Parking", "Wi-Fi"]}},
                    {"category_slug": "rural-tourism", "is_primary": False, "details": {"experience_type": "Coffee Walk", "property_details": "Guided Arabica plantation walk", "visitor_capacity": 15, "facilities": ["Drinking Water"]}},
                ],
            },
        )
        assert draft1.status_code == 201
        b1 = draft1.json()["data"]
        assert b1["registration_ref"] == "ON-KA-2026-000001"

        draft2 = client.post(
            "/api/v1/businesses",
            headers={"Authorization": f"Bearer {owner_a_tok}"},
            json={"business_name": "Kodagu Transport Services"},
        )
        assert draft2.status_code == 201
        assert draft2.json()["data"]["registration_ref"] == "ON-KA-2026-000002"

        # 2. Cross-account access & non-MFA admin access blocked
        assert client.get(f"/api/v1/businesses/{b1['id']}", headers={"Authorization": f"Bearer {owner_b_tok}"}).status_code == 404
        assert client.get("/api/v1/admin/businesses", headers={"Authorization": f"Bearer {owner_a_tok}"}).status_code == 403
        assert client.get("/api/v1/admin/businesses", headers={"Authorization": f"Bearer {admin_aal1}"}).status_code == 403

        # 3. Submission without mandatory documents fails closed (400), then succeeds after uploading docs
        missing_docs_submit = client.post(f"/api/v1/businesses/{b1['id']}/submit", headers={"Authorization": f"Bearer {owner_a_tok}"})
        assert missing_docs_submit.status_code == 400
        assert missing_docs_submit.json()["error"]["code"] == "MISSING_REQUIRED_DOCUMENTS"

        doc_id_obj = repo.attach_test_document(b1["id"], "identity")
        repo.attach_test_document(b1["id"], "registration")

        sub_res = client.post(
            f"/api/v1/businesses/{b1['id']}/submit",
            headers={"Authorization": f"Bearer {owner_a_tok}"},
            json={"submission_notes": "Initial complete submission"},
        )
        assert sub_res.status_code == 200
        assert sub_res.json()["data"]["application_status"] == "submitted"
        assert len(sub_res.json()["data"]["versions"]) == 1
        assert stub_resend.calls[-1]["to_emails"] == ["kavya@example.com"]
        assert stub_resend.calls[-1]["from_address"] == "OoruNodi <business@oorunodi.online>"

        # Duplicate submission prevented
        dup_sub = client.post(f"/api/v1/businesses/{b1['id']}/submit", headers={"Authorization": f"Bearer {owner_a_tok}"})
        assert dup_sub.status_code == 409

        # 4. Admin starts review, rejects 1 doc (reason mandatory), requests correction (reason mandatory)
        rev_res = client.post(
            f"/api/v1/admin/businesses/{b1['id']}/decision",
            headers={"Authorization": f"Bearer {admin_aal2}"},
            json={"action": "start_review", "internal_note": "Confidential check started"},
        )
        assert rev_res.status_code == 200
        assert rev_res.json()["data"]["application_status"] == "under_review"

        # Owner cannot see internal admin notes!
        owner_view = client.get(f"/api/v1/businesses/{b1['id']}", headers={"Authorization": f"Bearer {owner_a_tok}"}).json()["data"]
        assert "admin_notes" not in owner_view
        assert all(h["review_notes"] is None for h in owner_view["verification_history"])

        assert client.post(
            f"/api/v1/admin/businesses/{b1['id']}/documents/{doc_id_obj['id']}/decision",
            headers={"Authorization": f"Bearer {admin_aal2}"},
            json={"decision": "rejected"},
        ).status_code == 400

        doc_rej = client.post(
            f"/api/v1/admin/businesses/{b1['id']}/documents/{doc_id_obj['id']}/decision",
            headers={"Authorization": f"Bearer {admin_aal2}"},
            json={"decision": "rejected", "rejection_reason": "ID image blurred"},
        )
        assert doc_rej.status_code == 200

        corr_res = client.post(
            f"/api/v1/admin/businesses/{b1['id']}/decision",
            headers={"Authorization": f"Bearer {admin_aal2}"},
            json={"action": "request_correction", "reason": "Upload a clear ID document"},
        )
        assert corr_res.status_code == 200
        assert corr_res.json()["data"]["application_status"] == "correction_required"

        # 5. Owner uploads new doc version, edits & resubmits -> preserves same UUID & ON-KA-2026-000001
        new_id_doc = repo.attach_test_document(b1["id"], "identity")
        assert new_id_doc["version_number"] == 2
        resub = client.post(
            f"/api/v1/businesses/{b1['id']}/submit",
            headers={"Authorization": f"Bearer {owner_a_tok}"},
            json={"submission_notes": "Uploaded sharper ID copy"},
        )
        assert resub.status_code == 200
        resub_data = resub.json()["data"]
        assert resub_data["id"] == b1["id"]
        assert resub_data["registration_ref"] == "ON-KA-2026-000001"
        assert resub_data["current_version"] == 2
        assert len(resub_data["versions"]) == 2

        # 6. Admin reviews, approves one category independently, approves business, suspends, and reinstates
        assert client.post(
            f"/api/v1/admin/businesses/{b1['id']}/decision",
            headers={"Authorization": f"Bearer {admin_aal2}"},
            json={"action": "start_review"},
        ).status_code == 200

        cat_approve = client.post(
            f"/api/v1/admin/businesses/{b1['id']}/categories/cat-1/decision",
            headers={"Authorization": f"Bearer {admin_aal2}"},
            json={"decision": "approved"},
        )
        assert cat_approve.status_code == 200
        cat_statuses = {c["category_id"]: c["verification_status"] for c in cat_approve.json()["data"]["categories"]}
        assert cat_statuses["cat-1"] == "approved"
        assert cat_statuses["cat-8"] == "under_review"

        doc2_approve = client.post(
            f"/api/v1/admin/businesses/{b1['id']}/documents/{new_id_doc['id']}/decision",
            headers={"Authorization": f"Bearer {admin_aal2}"},
            json={"decision": "approved"},
        )
        assert doc2_approve.status_code == 200

        app_approve = client.post(
            f"/api/v1/admin/businesses/{b1['id']}/decision",
            headers={"Authorization": f"Bearer {admin_aal2}"},
            json={"action": "approve", "approved_category_ids": ["cat-1"]},
        )
        assert app_approve.status_code == 200
        assert app_approve.json()["data"]["publication_status"] == "published"
        assert app_approve.json()["data"]["application_status"] == "approved"
        assert app_approve.json()["data"]["approved_at"] is not None

        # Repeated approval, category approval, and document approval must all be blocked (409) with zero duplicates
        hist_count_after_approve = len(repo.history[b1["id"]])
        email_count_after_approve = len(stub_resend.calls)
        dup_approve = client.post(
            f"/api/v1/admin/businesses/{b1['id']}/decision",
            headers={"Authorization": f"Bearer {admin_aal2}"},
            json={"action": "approve"},
        )
        assert dup_approve.status_code == 409
        assert dup_approve.json()["error"]["code"] == "INVALID_STATUS_TRANSITION"

        dup_cat_approve = client.post(
            f"/api/v1/admin/businesses/{b1['id']}/categories/cat-1/decision",
            headers={"Authorization": f"Bearer {admin_aal2}"},
            json={"decision": "approved"},
        )
        assert dup_cat_approve.status_code == 409

        dup_doc_approve = client.post(
            f"/api/v1/admin/businesses/{b1['id']}/documents/{new_id_doc['id']}/decision",
            headers={"Authorization": f"Bearer {admin_aal2}"},
            json={"decision": "approved"},
        )
        assert dup_doc_approve.status_code == 409

        assert len(repo.history[b1["id"]]) == hist_count_after_approve
        assert len(stub_resend.calls) == email_count_after_approve

        # Approved business must leave active_queue & show approved count + owner persistent status
        queue_after = client.get(
            "/api/v1/admin/businesses?status=active_queue",
            headers={"Authorization": f"Bearer {admin_aal2}"},
        )
        assert queue_after.status_code == 200
        q_data = queue_after.json()["data"]
        assert all(it["id"] != b1["id"] for it in q_data["items"])
        assert q_data["status_counts"].get("approved") == 1

        owner_detail_after = client.get(
            f"/api/v1/businesses/{b1['id']}",
            headers={"Authorization": f"Bearer {owner_a_tok}"},
        )
        assert owner_detail_after.status_code == 200
        assert owner_detail_after.json()["data"]["application_status"] == "approved"
        owner_cat_map = {c["category_id"]: c["verification_status"] for c in owner_detail_after.json()["data"]["categories"]}
        assert owner_cat_map["cat-1"] == "approved"
        assert owner_cat_map["cat-8"] == "under_review"

        suspend_res = client.post(
            f"/api/v1/admin/businesses/{b1['id']}/decision",
            headers={"Authorization": f"Bearer {admin_aal2}"},
            json={"action": "suspend", "reason": "Temporary compliance check"},
        )
        assert suspend_res.status_code == 200
        assert suspend_res.json()["data"]["publication_status"] == "unpublished"

        reinstate_res = client.post(
            f"/api/v1/admin/businesses/{b1['id']}/decision",
            headers={"Authorization": f"Bearer {admin_aal2}"},
            json={"action": "reinstate", "reason": "Compliance confirmed"},
        )
        assert reinstate_res.status_code == 200
        assert reinstate_res.json()["data"]["publication_status"] == "published"

        # 7. Real notifications & read marking work
        notifs = client.get("/api/v1/businesses/notifications/me", headers={"Authorization": f"Bearer {owner_a_tok}"}).json()["data"]
        assert len(notifs) >= 6
        assert client.post(f"/api/v1/businesses/notifications/{notifs[0]['id']}/read", headers={"Authorization": f"Bearer {owner_a_tok}"}).status_code == 200

        # Ensure every email went dynamically to Kavya, never hardcoded
        assert all(call["to_emails"] == ["kavya@example.com"] for call in stub_resend.calls)

    admin_rate_limiter.reset()
    auth_rate_limiter.reset()
    app.dependency_overrides.clear()
    get_settings.cache_clear()


def test_public_business_hydration_exposes_only_approved_categories() -> None:
    from app.repositories.public_repository import PublicRepository

    class _FakeTable:
        def __init__(self, rows: list[dict[str, Any]]) -> None:
            self._rows = rows

        def select(self, *_args: Any) -> "_FakeTable":
            return self

        def eq(self, *_args: Any) -> "_FakeTable":
            return self

        def in_(self, *_args: Any) -> "_FakeTable":
            return self

        def order(self, *_args: Any, **_kwargs: Any) -> "_FakeTable":
            return self

        def execute(self) -> Any:
            return type("Res", (), {"data": self._rows})()

    class _FakeAnonClient:
        def table(self, name: str) -> _FakeTable:
            if name == "districts":
                return _FakeTable([{"id": "d1", "name": "Kodagu", "slug": "kodagu", "region": "Malnad", "code": "KA-KDG"}])
            if name == "business_categories":
                return _FakeTable([
                    {"id": "c1", "slug": "accommodation", "name": "Accommodation", "name_kn": "ವಸತಿ", "description": "Stays", "icon_name": "Bed", "display_order": 1},
                    {"id": "c2", "slug": "rural-tourism", "name": "Rural Tourism", "name_kn": "ಗ್ರಾಮೀಣ", "description": "Rural", "icon_name": "Trees", "display_order": 8},
                ])
            if name == "business_category_mappings":
                return _FakeTable([
                    {"business_id": "b1", "category_id": "c1", "verification_status": "approved"},
                    {"business_id": "b1", "category_id": "c2", "verification_status": "under_review"},
                ])
            return _FakeTable([])

    pub_repo = PublicRepository(anon_client=_FakeAnonClient())  # type: ignore[arg-type]
    hydrated = pub_repo._hydrate_businesses([
        {
            "id": "b1",
            "registration_ref": "ON-KA-2026-000001",
            "slug": "malnad-homestay",
            "business_name": "Malnad Homestay",
            "description": "Verified stay",
            "district_id": "d1",
            "locality": "Madikeri",
            "verification_status": "approved",
            "publication_status": "published",
        }
    ])
    assert len(hydrated) == 1
    assert hydrated[0].categories == ["accommodation"]
    assert "rural-tourism" not in hydrated[0].categories


def test_postgrest_schema_cache_error_returns_cors_503(monkeypatch: pytest.MonkeyPatch) -> None:
    from postgrest.exceptions import APIError as PostgrestAPIError

    monkeypatch.setenv("SUPABASE_URL", TEST_SUPABASE_URL)
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "sb_pub_test")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "sb_srv_test")
    monkeypatch.setenv("SUPABASE_JWT_SECRET", TEST_JWT_SECRET)
    get_settings.cache_clear()
    auth_rate_limiter.reset()

    users = {
        "owner-a": {
            "id": "owner-a",
            "full_name": "Kavya Shetty",
            "email": "kavya@example.com",
            "phone": "+919876543210",
            "avatar_url": None,
            "preferred_language": "en",
            "account_status": "active",
            "roles": ["business_owner"],
        }
    }

    class _MissingMigrationRepo(_InMemoryPhase4BusinessRepo):
        def create_business_draft(self, **_kwargs: Any) -> str:
            raise PostgrestAPIError(
                {
                    "code": "PGRST202",
                    "message": "Could not find the function public.next_business_registration_ref without parameters in the schema cache",
                }
            )

    repo = _MissingMigrationRepo(users)
    svc = BusinessService(
        business_repo=repo,
        audit_repo=_InMemoryAuditRepo(),  # type: ignore[arg-type]
        email_service=EmailService(settings=Settings(APP_ENV="test", EMAIL_ENABLED=False)),
    )

    app = create_application()
    app.dependency_overrides[get_user_repository] = lambda: _InMemoryUserRepo(users)
    app.dependency_overrides[biz_router.get_business_repository] = lambda: repo
    app.dependency_overrides[biz_router.get_business_service] = lambda: svc
    owner_a_tok = _make_token("owner-a")

    with TestClient(app) as client:
        res = client.post(
            "/api/v1/businesses",
            headers={
                "Authorization": f"Bearer {owner_a_tok}",
                "Origin": "http://localhost:3000",
            },
            json={
                "business_name": "Malnad Misty Homestay",
                "ownership_type": "sole_proprietorship",
                "description": "Authentic family-run estate homestay nestled near Madikeri coffee hills.",
                "contact_email": "kavya@example.com",
                "contact_phone": "+919876543210",
                "location": {
                    "district_id": "dist-kodagu",
                    "taluk_id": "taluk-madikeri",
                    "locality": "Madikeri",
                    "address_line_1": "Estate Road 4",
                    "postal_code": "571201",
                },
                "categories": [
                    {
                        "category_slug": "accommodation",
                        "is_primary": True,
                        "details": {
                            "property_type": "Homestay",
                            "room_count": 4,
                            "guest_capacity": 12,
                            "facilities": ["Parking", "Wi-Fi"],
                        },
                    }
                ],
            },
        )
        assert res.status_code == 503
        assert res.headers.get("access-control-allow-origin") == "http://localhost:3000"
        body = res.json()
        assert body["success"] is False
        assert body["error"]["code"] == "DATABASE_MIGRATION_PENDING"

    auth_rate_limiter.reset()
    app.dependency_overrides.clear()
    get_settings.cache_clear()
