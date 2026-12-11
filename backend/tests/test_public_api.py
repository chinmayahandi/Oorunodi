"""Automated tests for Phase 3 public tourism APIs, visibility rules, search & contact."""

from typing import Any

from fastapi.testclient import TestClient
import pytest

from app.api.v1.public import get_public_repository, public_rate_limiter
from app.main import create_application
from app.repositories.public_repository import PublicRepository


class FakeQuery:
    def __init__(self, rows: list[dict[str, Any]]) -> None:
        self._rows = [dict(r) for r in rows]

    def select(self, *_args: Any, **_kwargs: Any) -> "FakeQuery":
        return self

    def eq(self, col: str, val: Any) -> "FakeQuery":
        self._rows = [r for r in self._rows if r.get(col) == val]
        return self

    def neq(self, col: str, val: Any) -> "FakeQuery":
        self._rows = [r for r in self._rows if r.get(col) != val]
        return self

    def is_(self, col: str, val: Any) -> "FakeQuery":
        if val == "null":
            self._rows = [r for r in self._rows if r.get(col) is None]
        return self

    def in_(self, col: str, vals: list[Any]) -> "FakeQuery":
        val_set = set(vals)
        self._rows = [r for r in self._rows if r.get(col) in val_set]
        return self

    def contains(self, col: str, vals: list[Any]) -> "FakeQuery":
        target = set(vals)
        self._rows = [r for r in self._rows if target.issubset(set(r.get(col) or []))]
        return self

    def ilike(self, col: str, pattern: str) -> "FakeQuery":
        needle = pattern.strip("%").lower()
        self._rows = [r for r in self._rows if needle in str(r.get(col) or "").lower()]
        return self

    def or_(self, expr: str) -> "FakeQuery":
        # Parse comma-separated col.ilike.%term% expressions
        clauses = expr.split(",")
        matched: list[dict[str, Any]] = []
        for row in self._rows:
            hit = False
            for c in clauses:
                parts = c.split(".ilike.")
                if len(parts) == 2:
                    col, pat = parts[0], parts[1].strip("%").lower()
                    if pat in str(row.get(col) or "").lower():
                        hit = True
                        break
            if hit:
                matched.append(row)
        self._rows = matched
        return self

    def order(self, col: str, desc: bool = False) -> "FakeQuery":
        self._rows.sort(key=lambda r: (r.get(col) is None, r.get(col)), reverse=desc)
        return self

    def limit(self, count: int) -> "FakeQuery":
        self._rows = self._rows[:count]
        return self

    def insert(self, payload: dict[str, Any]) -> "FakeQuery":
        self._rows = [payload]
        return self

    def execute(self) -> Any:
        return type("Resp", (), {"data": self._rows})()


class FakePublicSupabase:
    def __init__(self) -> None:
        self.inquiries: list[dict[str, Any]] = []
        self.tables: dict[str, list[dict[str, Any]]] = {
            "states": [
                {"id": "st-ka", "code": "KA", "name": "Karnataka", "name_kn": "ಕರ್ನಾಟಕ", "country": "India", "is_active": True}
            ],
            "districts": [
                {
                    "id": "d-mys",
                    "state_id": "st-ka",
                    "code": "KA-MYS",
                    "slug": "mysuru",
                    "name": "Mysuru",
                    "name_kn": "ಮೈಸೂರು",
                    "region": "Old Mysuru",
                    "overview": "Cultural capital of Karnataka.",
                    "tourism_types": ["heritage", "cultural"],
                    "latitude": 12.2958,
                    "longitude": 76.6394,
                    "is_featured": True,
                    "is_active": True,
                },
                {
                    "id": "d-vjn",
                    "state_id": "st-ka",
                    "code": "KA-VJN",
                    "slug": "vijayanagara",
                    "name": "Vijayanagara",
                    "name_kn": "ವಿಜಯನಗರ",
                    "region": "Kalyana Karnataka",
                    "overview": "Home to Hampi UNESCO World Heritage Site.",
                    "tourism_types": ["heritage", "cultural"],
                    "latitude": 15.2689,
                    "longitude": 76.3909,
                    "is_featured": True,
                    "is_active": True,
                },
            ],
            "taluks": [
                {"id": "t-hospet", "district_id": "d-vjn", "name": "Hosapete", "name_kn": "ಹೊಸಪೇಟೆ", "is_active": True}
            ],
            "destinations": [
                {
                    "id": "dest-hampi",
                    "state_id": "st-ka",
                    "district_id": "d-vjn",
                    "taluk_id": "t-hospet",
                    "slug": "hampi",
                    "name": "Hampi",
                    "name_kn": "ಹಂಪಿ",
                    "locality": "Hampi, Hosapete",
                    "description": "UNESCO World Heritage monument complex on the Tungabhadra.",
                    "tourism_types": ["heritage", "cultural"],
                    "latitude": 15.3350,
                    "longitude": 76.4600,
                    "publication_status": "published",
                    "is_featured": True,
                    "deleted_at": None,
                },
                {
                    "id": "dest-secret",
                    "state_id": "st-ka",
                    "district_id": "d-mys",
                    "slug": "unpublished-draft-place",
                    "name": "Secret Draft Place",
                    "description": "Must never be returned publicly.",
                    "publication_status": "draft",
                    "is_featured": False,
                    "deleted_at": None,
                },
            ],
            "destination_images": [
                {
                    "id": "di-1",
                    "destination_id": "dest-hampi",
                    "secure_url": "https://res.cloudinary.com/demo/image/upload/hampi.jpg",
                    "alt_text": "Hampi Stone Chariot",
                    "is_primary": True,
                    "sort_order": 0,
                }
            ],
            "business_categories": [
                {
                    "id": "cat-acc",
                    "slug": "accommodation",
                    "name": "Accommodation",
                    "name_kn": "ವಸತಿ ಸೌಲಭ್ಯಗಳು",
                    "description": "Homestays and eco-lodges.",
                    "icon_name": "BedDouble",
                    "display_order": 1,
                    "is_active": True,
                }
            ],
            "businesses": [
                {
                    "id": "biz-approved",
                    "registration_ref": "ON-KA-001",
                    "slug": "heritage-stay-hampi",
                    "business_name": "Tungabhadra Heritage Stay",
                    "description": "Verified homestay near Hampi.",
                    "district_id": "d-vjn",
                    "locality": "Anegundi",
                    "verification_status": "approved",
                    "publication_status": "published",
                    "deleted_at": None,
                    "contact_email": "stay@example.com",
                    "contact_phone": None,
                },
                {
                    "id": "biz-pending",
                    "registration_ref": "ON-KA-002",
                    "slug": "unverified-pending-stay",
                    "business_name": "Pending Unverified Stay",
                    "description": "Must never leak publicly.",
                    "district_id": "d-vjn",
                    "verification_status": "pending",
                    "publication_status": "draft",
                    "deleted_at": None,
                },
            ],
            "business_images": [],
            "business_category_mappings": [
                {"business_id": "biz-approved", "category_id": "cat-acc"}
            ],
            "business_addresses": [
                {"business_id": "biz-approved", "is_primary": True, "latitude": 15.35, "longitude": 76.49}
            ],
            "services": [
                {
                    "id": "svc-1",
                    "business_id": "biz-approved",
                    "category_id": "cat-acc",
                    "category_slug": "accommodation",
                    "title": "Riverfront Heritage Cottage",
                    "slug": "riverfront-heritage-cottage",
                    "summary": "Peaceful stay near Anegundi.",
                    "publication_status": "published",
                    "is_active": True,
                    "deleted_at": None,
                    "created_at": "2026-12-11T00:00:00Z",
                },
                {
                    "id": "svc-hidden",
                    "business_id": "biz-pending",
                    "category_id": "cat-acc",
                    "category_slug": "accommodation",
                    "title": "Hidden Unapproved Cottage",
                    "slug": "hidden-unapproved-cottage",
                    "publication_status": "published",
                    "is_active": True,
                    "deleted_at": None,
                    "created_at": "2026-12-11T00:00:00Z",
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
                    "base_amount_paise": 250000,
                    "tax_rate_bps": 1200,
                    "is_active": True,
                }
            ],
            "service_amenities": [],
            "accommodation_details": [
                {
                    "service_id": "svc-1",
                    "category_slug": "accommodation",
                    "stay_type": "Homestay",
                    "max_guests": 4,
                    "bedrooms": 2,
                    "breakfast_included": True,
                }
            ],
            "reviews": [],
            "cultural_highlights": [
                {
                    "id": "cul-1",
                    "slug": "mysuru-dasara-tradition",
                    "title": "Mysuru Dasara",
                    "title_kn": "ಮೈಸೂರು ದಸರಾ",
                    "category": "festivals",
                    "region": "Old Mysuru",
                    "district_id": "d-mys",
                    "summary": "Nada Habba of Karnataka.",
                    "content": "Historic ten-day royal festival in Mysuru.",
                    "publication_status": "published",
                    "is_featured": True,
                    "deleted_at": None,
                }
            ],
            "cultural_events": [
                {
                    "id": "ev-1",
                    "slug": "hampi-utsav",
                    "title": "Hampi Utsav",
                    "title_kn": "ಹಂಪಿ ಉತ್ಸವ",
                    "event_type": "heritage_festival",
                    "description": "Annual cultural festival of Vijayanagara.",
                    "district_id": "d-vjn",
                    "venue": "Hampi Heritage Grounds",
                    "start_date": None,
                    "end_date": None,
                    "dates_confirmed": False,
                    "date_note": "Dates to be announced by district administration",
                    "publication_status": "published",
                    "is_featured": True,
                    "deleted_at": None,
                }
            ],
            "contact_inquiries": self.inquiries,
        }

    def table(self, name: str) -> FakeQuery:
        if name == "contact_inquiries":
            class InquiryRecorder(FakeQuery):
                def insert(inner_self, payload: dict[str, Any]) -> FakeQuery:
                    self.inquiries.append(payload)
                    return super().insert(payload)
            return InquiryRecorder(self.inquiries)
        return FakeQuery(self.tables.get(name, []))


@pytest.fixture
def public_client():
    public_rate_limiter.reset()
    fake_db = FakePublicSupabase()
    repo = PublicRepository(anon_client=fake_db, service_client=fake_db)
    app = create_application()
    app.dependency_overrides[get_public_repository] = lambda: repo

    with TestClient(app) as client:
        yield client, fake_db

    app.dependency_overrides.clear()


def test_public_districts_destinations_and_hampi_under_vijayanagara(public_client) -> None:
    client, _ = public_client

    # Hampi must be a destination under Vijayanagara district, never a district
    d_res = client.get("/api/v1/public/districts")
    assert d_res.status_code == 200
    slugs = [d["slug"] for d in d_res.json()["data"]["items"]]
    assert "vijayanagara" in slugs
    assert "hampi" not in slugs

    hampi_res = client.get("/api/v1/public/destinations/hampi")
    assert hampi_res.status_code == 200
    assert hampi_res.json()["data"]["district_slug"] == "vijayanagara"

    # Draft destination must return 404 and never leak in listings
    assert client.get("/api/v1/public/destinations/unpublished-draft-place").status_code == 404
    dest_list = client.get("/api/v1/public/destinations").json()["data"]["items"]
    assert all(d["slug"] != "unpublished-draft-place" for d in dest_list)


def test_unapproved_businesses_and_services_blocked_from_public_and_search(public_client) -> None:
    client, _ = public_client

    biz_list = client.get("/api/v1/public/businesses").json()["data"]["items"]
    assert [b["slug"] for b in biz_list] == ["heritage-stay-hampi"]
    assert client.get("/api/v1/public/businesses/unverified-pending-stay").status_code == 404

    svc_list = client.get("/api/v1/public/services").json()["data"]["items"]
    assert [s["slug"] for s in svc_list] == ["riverfront-heritage-cottage"]
    assert client.get("/api/v1/public/services/hidden-unapproved-cottage").status_code == 404

    # Search and suggestions exclude unpublished/unverified records
    search_res = client.get("/api/v1/public/search", params={"q": "Pending"}).json()["data"]["items"]
    assert search_res == []
    sug_res = client.get("/api/v1/public/search/suggestions", params={"q": "Secret"}).json()["data"]
    assert sug_res == []


def test_category_counts_map_markers_culture_events_and_contact(public_client) -> None:
    client, fake_db = public_client

    cats = client.get("/api/v1/public/categories").json()["data"]
    assert cats[0]["published_service_count"] == 1

    markers = client.get("/api/v1/public/map/locations").json()["data"]
    assert any(m["slug"] == "hampi" and m["marker_type"] == "destination" for m in markers)
    assert any(m["slug"] == "heritage-stay-hampi" and m["marker_type"] == "business" for m in markers)

    # Kannada search works
    kn_search = client.get("/api/v1/public/search", params={"q": "ಮೈಸೂರು"}).json()["data"]["items"]
    assert len(kn_search) >= 1

    # Contact inquiry persists cleanly, honeypot skips persistence
    ok_contact = client.post(
        "/api/v1/public/contact",
        json={
            "sender_name": "Asha K",
            "sender_email": "asha@example.com",
            "subject": "District information inquiry",
            "message": "Sharing verified heritage details for Kodagu district.",
        },
    )
    assert ok_contact.status_code == 200
    assert len(fake_db.inquiries) == 1

    bot_contact = client.post(
        "/api/v1/public/contact",
        json={
            "sender_name": "Spam Bot",
            "sender_email": "bot@example.com",
            "subject": "Buy links",
            "message": "Automated spam payload test message.",
            "website": "https://spam.example.com",
        },
    )
    assert bot_contact.status_code == 200
    assert len(fake_db.inquiries) == 1


def test_public_cache_headers_and_private_route_isolation(public_client) -> None:
    client, _ = public_client

    home_res = client.get("/api/v1/public/home")
    assert home_res.status_code == 200
    assert "public" in home_res.headers.get("cache-control", "").lower()
    assert "X-Response-Time-Ms" in home_res.headers

    cats_res = client.get("/api/v1/public/categories")
    assert cats_res.status_code == 200
    assert "s-maxage=86400" in cats_res.headers.get("cache-control", "")

    # Unauthenticated private/admin endpoints must never return cached public data
    priv_res = client.get("/api/v1/auth/me")
    assert priv_res.status_code == 401
    assert "s-maxage" not in priv_res.headers.get("cache-control", "")

    cache_inv = client.post("/api/v1/admin/cache/invalidate")
    assert cache_inv.status_code == 401

