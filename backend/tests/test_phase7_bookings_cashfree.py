"""Phase 7 comprehensive tests: 8-category bookings, Cashfree Sandbox, commission, settlements, refunds & QR."""

import base64
from datetime import date, datetime, timedelta, timezone
import hashlib
import hmac
import json
from typing import Any

from fastapi.testclient import TestClient
import jwt
import pytest

from app.api.v1 import bookings as booking_router
from app.core.config import get_settings
from app.core.permissions import get_user_repository
from app.core.rate_limit import admin_rate_limiter, auth_rate_limiter
from app.integrations.cashfree_client import CashfreeClient
from app.main import create_application
from app.schemas.booking import validate_category_booking_payload
from app.services.booking_service import BookingService

TEST_JWT_SECRET = "phase7-test-only-hs256-secret-with-32-plus-bytes"
TEST_SUPABASE_URL = "https://phase7-test.supabase.co"
TEST_CF_APP_ID = "TEST_CF_APP_ID"
TEST_CF_SECRET = "TEST_CF_SECRET_KEY_123456"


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


class _MockEmailService:
    def __init__(self) -> None:
        self.sent: list[dict[str, Any]] = []

    def send_email(self, **kwargs: Any) -> dict[str, Any]:
        self.sent.append(kwargs)
        return {"status": "sent"}


class _MockCashfreeClient(CashfreeClient):
    def __init__(self, settings: Any) -> None:
        super().__init__(settings)
        self.orders: dict[str, dict[str, Any]] = {}
        self.payments_by_order: dict[str, list[dict[str, Any]]] = {}
        self.refunds_by_id: dict[str, dict[str, Any]] = {}

    def create_order(self, **kwargs: Any) -> dict[str, Any]:
        oid = kwargs["order_id"]
        amt = round(kwargs["amount_paise"] / 100, 2)
        order = {
            "order_id": oid,
            "order_amount": amt,
            "order_currency": "INR",
            "order_status": "ACTIVE",
            "payment_session_id": f"session_{oid}",
        }
        self.orders[oid] = order
        return order

    def get_order(self, order_id: str) -> dict[str, Any]:
        return self.orders.get(order_id, {"order_id": order_id, "order_status": "ACTIVE"})

    def get_order_payments(self, order_id: str) -> list[dict[str, Any]]:
        return self.payments_by_order.get(order_id, [])

    def create_refund(self, **kwargs: Any) -> dict[str, Any]:
        rid = kwargs["refund_id"]
        ref = {
            "refund_id": rid,
            "order_id": kwargs["order_id"],
            "refund_amount": round(kwargs["refund_amount_paise"] / 100, 2),
            "refund_status": "SUCCESS",
        }
        self.refunds_by_id[rid] = ref
        return ref


class _InMemoryUserRepo:
    def __init__(self, users: dict[str, dict[str, Any]]) -> None:
        self.users = users

    def get_user_security_context(self, user_id: str) -> dict[str, Any] | None:
        return self.users.get(user_id)


class _InMemoryDashboardRepo:
    def __init__(self) -> None:
        self.notifications: list[dict[str, Any]] = []

    def create_notification(self, **kwargs: Any) -> dict[str, Any]:
        row = {"id": f"notif-{len(self.notifications) + 1}", **kwargs}
        self.notifications.append(row)
        return row


class _InMemoryBookingRepo:
    def __init__(self, users: dict[str, dict[str, Any]]) -> None:
        self.users = users
        self._bk_seq = 0
        self._st_seq = 0
        self.businesses = {
            "biz-1": {
                "id": "biz-1",
                "owner_user_id": "owner-1",
                "business_name": "Kodagu Mist Homestay",
                "slug": "kodagu-mist-homestay",
                "verification_status": "approved",
                "application_status": "approved",
                "publication_status": "published",
                "contact_email": "host@example.com",
            },
            "biz-2": {
                "id": "biz-2",
                "owner_user_id": "owner-2",
                "business_name": "Hampi Heritage Guides",
                "slug": "hampi-heritage-guides",
                "verification_status": "approved",
                "application_status": "approved",
                "publication_status": "published",
                "contact_email": "otherhost@example.com",
            },
        }
        self.services = {
            "svc-1": {
                "id": "svc-1",
                "business_id": "biz-1",
                "category_id": "cat-1",
                "category_slug": "accommodation",
                "title": "Coffee Estate Cottage",
                "slug": "coffee-estate-cottage",
                "publication_status": "published",
                "is_active": True,
            }
        }
        self.pricing = [
            {
                "id": "price-1",
                "service_id": "svc-1",
                "pricing_label": "Standard Night",
                "unit_type": "per_night",
                "base_amount_paise": 100000,  # Rs. 1,000
                "discounted_amount_paise": None,
                "tax_rate_bps": 0,
                "is_active": True,
            }
        ]
        self.schedules = {
            "svc-1": {
                "service_id": "svc-1",
                "default_capacity": 2,
                "available_weekdays": [1, 2, 3, 4, 5, 6, 7],
                "is_temporarily_unavailable": False,
            }
        }
        self.date_avail: dict[str, dict[str, Any]] = {}
        self.reservations: list[dict[str, Any]] = []
        self.bookings: dict[str, dict[str, Any]] = {}
        self.history: list[dict[str, Any]] = []
        self.payments: dict[str, dict[str, Any]] = {}
        self.attempts: list[dict[str, Any]] = []
        self.events: set[str] = set()
        self.refunds: list[dict[str, Any]] = []
        self.tickets: dict[str, dict[str, Any]] = {}
        self.commission_settings: list[dict[str, Any]] = [
            {
                "id": "cs-1",
                "scope_type": "global",
                "category_id": None,
                "business_id": None,
                "commission_bps": 1000,  # 10%
                "notes": "Default 10%",
                "is_active": True,
                "updated_at": datetime.now(timezone.utc),
            }
        ]
        self.commission_records: dict[str, dict[str, Any]] = {}
        self.settlements: dict[str, dict[str, Any]] = {}
        self.ledger: list[dict[str, Any]] = []
        self.audits: list[dict[str, Any]] = []

    def get_bookable_service_context(self, service_id: str) -> dict[str, Any] | None:
        svc = self.services.get(service_id)
        if not svc:
            return None
        return {
            "service": svc,
            "business": self.businesses[svc["business_id"]],
            "category_mapping": {"category_id": svc["category_id"], "verification_status": "approved"},
            "category_details": {"max_guests": 4},
            "pricing": [p for p in self.pricing if p["service_id"] == service_id],
            "seasonal_pricing": [],
            "schedule": self.schedules.get(service_id),
        }

    def get_held_slot_counts(self, service_id: str, dates: list[date]) -> dict[tuple[str, str], int]:
        iso_dates = {d.isoformat() for d in dates}
        counts: dict[tuple[str, str], int] = {}
        for r in self.reservations:
            if r.get("service_id") == service_id and r["hold_status"] in ("held", "confirmed"):
                d_str = str(r.get("reservation_date") or "")
                slot = str(r.get("time_slot") or "")
                if d_str in iso_dates and slot:
                    counts[(d_str, slot)] = counts.get((d_str, slot), 0) + int(r.get("quantity") or 0)
        return counts

    def has_active_booking_hold(self, booking_id: str) -> bool:
        return any(r["booking_id"] == booking_id and r["hold_status"] == "held" for r in self.reservations)

    def get_profile_basic(self, user_id: str) -> dict[str, Any] | None:
        return self.users.get(user_id)

    def get_owner_published_services_calendar_source(self, business_ids: list[str]) -> dict[str, Any]:
        svcs = [s for s in self.services.values() if s["business_id"] in business_ids and s["publication_status"] == "published" and s["is_active"]]
        svc_ids = {s["id"] for s in svcs}
        return {
            "businesses": {bid: b["business_name"] for bid, b in self.businesses.items() if bid in business_ids},
            "services": svcs,
            "schedules": {sid: s for sid, s in self.schedules.items() if sid in svc_ids},
            "availability": [v for v in self.date_avail.values() if v["service_id"] in svc_ids],
            "confirmed_bookings": [
                b for b in self.bookings.values() if b["business_id"] in business_ids and b["status"] in ("confirmed", "in_progress")
            ],
        }

    def get_date_availability_rows(self, service_id: str, dates: list[date]) -> dict[str, dict[str, Any]]:
        return {
            d.isoformat(): self.date_avail[f"{service_id}:{d.isoformat()}"]
            for d in dates
            if f"{service_id}:{d.isoformat()}" in self.date_avail
        }

    def resolve_effective_commission_bps(
        self, *, business_id: str, category_id: str, default_percent: int
    ) -> tuple[str, int]:
        active = [c for c in self.commission_settings if c["is_active"]]
        for c in active:
            if c["scope_type"] == "business" and c["business_id"] == business_id:
                return "business", c["commission_bps"]
        for c in active:
            if c["scope_type"] == "category" and c["category_id"] == category_id:
                return "category", c["commission_bps"]
        for c in active:
            if c["scope_type"] == "global":
                return "global", c["commission_bps"]
        return "global", default_percent * 100

    def next_booking_ref(self) -> str:
        self._bk_seq += 1
        return f"ON-BK-2026-{self._bk_seq:06d}"

    def next_settlement_ref(self) -> str:
        self._st_seq += 1
        return f"ON-ST-2026-{self._st_seq:06d}"

    def reserve_booking_dates(
        self,
        *,
        booking_id: str,
        service_id: str,
        dates: list[date],
        quantity: int,
        expires_at: datetime,
        time_slot: str | None = None,
    ) -> None:
        cap = self.schedules[service_id]["default_capacity"]
        for d in dates:
            key = f"{service_id}:{d.isoformat()}"
            row = self.date_avail.setdefault(
                key,
                {
                    "id": key,
                    "service_id": service_id,
                    "available_date": d.isoformat(),
                    "total_capacity": cap,
                    "reserved_capacity": 0,
                    "is_blocked": False,
                },
            )
            if row["is_blocked"] or (row["reserved_capacity"] + quantity) > row["total_capacity"]:
                raise RuntimeError(f"Insufficient capacity on {d.isoformat()}")
        for d in dates:
            key = f"{service_id}:{d.isoformat()}"
            self.date_avail[key]["reserved_capacity"] += quantity
            self.reservations.append(
                {
                    "id": f"res-{len(self.reservations) + 1}",
                    "booking_id": booking_id,
                    "service_id": service_id,
                    "availability_id": key,
                    "reservation_date": d.isoformat(),
                    "time_slot": time_slot,
                    "quantity": quantity,
                    "hold_status": "held",
                }
            )

    def release_booking_reservations(self, *, booking_id: str, target_status: str, reason: str) -> int:
        cnt = 0
        for r in self.reservations:
            if r["booking_id"] == booking_id and r["hold_status"] in ("held", "confirmed"):
                self.date_avail[r["availability_id"]]["reserved_capacity"] = max(
                    0, self.date_avail[r["availability_id"]]["reserved_capacity"] - r["quantity"]
                )
                r["hold_status"] = target_status
                cnt += 1
        return cnt

    def confirm_booking_reservations(self, booking_id: str) -> None:
        for r in self.reservations:
            if r["booking_id"] == booking_id and r["hold_status"] == "held":
                r["hold_status"] = "confirmed"

    def find_booking_by_idempotency(self, *, tourist_user_id: str, idempotency_key: str) -> dict[str, Any] | None:
        return next(
            (
                b
                for b in self.bookings.values()
                if b["tourist_user_id"] == tourist_user_id and b.get("idempotency_key") == idempotency_key
            ),
            None,
        )

    def insert_booking(self, *, booking_row: dict[str, Any], item_row: dict[str, Any], actor_user_id: str) -> dict[str, Any]:
        bid = f"bk-{len(self.bookings) + 1}"
        now = datetime.now(timezone.utc)
        row = {"id": bid, **booking_row, "created_at": now, "updated_at": now}
        self.bookings[bid] = row
        self.insert_status_history(
            booking_id=bid, from_status=None, to_status=row["status"], changed_by=actor_user_id, reason="Created"
        )
        return row

    def insert_status_history(self, **kwargs: Any) -> None:
        self.history.insert(0, {"id": f"hist-{len(self.history) + 1}", **kwargs, "created_at": datetime.now(timezone.utc)})

    def get_booking_raw(self, booking_id: str) -> dict[str, Any] | None:
        return self.bookings.get(booking_id)

    def get_booking_by_ref_raw(self, booking_ref: str) -> dict[str, Any] | None:
        return next((b for b in self.bookings.values() if b["booking_ref"] == booking_ref.upper()), None)

    def update_booking_fields(self, booking_id: str, updates: dict[str, Any]) -> dict[str, Any]:
        self.bookings[booking_id].update(updates)
        self.bookings[booking_id]["updated_at"] = datetime.now(timezone.utc)
        return self.bookings[booking_id]

    def list_bookings_raw(self, *, tourist_user_id: str | None = None, business_ids: list[str] | None = None) -> list[dict[str, Any]]:
        rows = list(self.bookings.values())
        if tourist_user_id:
            rows = [r for r in rows if r["tourist_user_id"] == tourist_user_id]
        if business_ids is not None:
            rows = [r for r in rows if r["business_id"] in business_ids]
        return list(reversed(rows))

    def list_owned_business_ids(self, owner_user_id: str) -> list[str]:
        return [bid for bid, b in self.businesses.items() if b["owner_user_id"] == owner_user_id]

    def find_overdue_unpaid_booking_ids(self, now_iso: str) -> list[str]:
        now_dt = datetime.fromisoformat(now_iso.replace("Z", "+00:00"))
        out = []
        for bid, b in self.bookings.items():
            if b["status"] == "awaiting_payment" and b.get("payment_expires_at"):
                exp = b["payment_expires_at"]
                exp_dt = exp if isinstance(exp, datetime) else datetime.fromisoformat(str(exp))
                if exp_dt < now_dt:
                    out.append(bid)
        return out

    def hydrate_bookings(self, bookings: list[dict[str, Any]]) -> list[dict[str, Any]]:
        out = []
        for b in bookings:
            bid = b["id"]
            u = self.users.get(b["tourist_user_id"], {})
            biz = self.businesses.get(b["business_id"], {})
            svc = self.services.get(b["service_id"], {})
            out.append(
                {
                    **b,
                    "tourist_name": u.get("full_name"),
                    "tourist_email": u.get("email"),
                    "tourist_phone": u.get("phone"),
                    "business_name": biz.get("business_name"),
                    "service_title": svc.get("title"),
                    "service_slug": svc.get("slug"),
                    "payments": [p for p in self.payments.values() if p["booking_id"] == bid],
                    "refunds": [r for r in self.refunds if r["booking_id"] == bid],
                    "ticket": self.tickets.get(bid),
                    "history": [h for h in self.history if h["booking_id"] == bid],
                }
            )
        return out

    def get_payments_for_booking(self, booking_id: str) -> list[dict[str, Any]]:
        return [p for p in self.payments.values() if p["booking_id"] == booking_id]

    def get_payment_by_order_id(self, order_id: str) -> dict[str, Any] | None:
        return next((p for p in self.payments.values() if p["provider_order_id"] == order_id), None)

    def count_payment_attempts(self, booking_id: str) -> int:
        return sum(1 for a in self.attempts if a["booking_id"] == booking_id)

    def create_payment_and_attempt(self, *, payment_row: dict[str, Any], attempt_row: dict[str, Any]) -> dict[str, Any]:
        pid = f"pay-{len(self.payments) + 1}"
        now = datetime.now(timezone.utc)
        p = {"id": pid, **payment_row, "created_at": now, "updated_at": now}
        self.payments[pid] = p
        self.attempts.append({"id": f"att-{len(self.attempts) + 1}", "payment_id": pid, **attempt_row})
        return p

    def update_payment_and_attempt(self, *, payment_id: str, order_id: str, payment_updates: dict[str, Any], attempt_updates: dict[str, Any]) -> dict[str, Any]:
        self.payments[payment_id].update(payment_updates)
        return self.payments[payment_id]

    def list_pending_payments(self, limit: int = 30) -> list[dict[str, Any]]:
        return [p for p in self.payments.values() if p["status"] in ("created", "pending")]

    def record_payment_event_if_new(self, event_row: dict[str, Any]) -> bool:
        if event_row["event_id"] in self.events:
            return False
        self.events.add(event_row["event_id"])
        return True

    def mark_payment_event_processed(self, **kwargs: Any) -> None:
        pass

    def get_refunds_for_booking(self, booking_id: str) -> list[dict[str, Any]]:
        return [r for r in self.refunds if r["booking_id"] == booking_id]

    def insert_refund(self, row: dict[str, Any]) -> dict[str, Any]:
        r = {"id": f"rf-{len(self.refunds) + 1}", **row, "created_at": datetime.now(timezone.utc)}
        self.refunds.append(r)
        return r

    def update_refund(self, refund_id: str, updates: dict[str, Any]) -> dict[str, Any]:
        for r in self.refunds:
            if r["id"] == refund_id:
                r.update(updates)
                return r
        return {}

    def get_ticket_by_booking(self, booking_id: str) -> dict[str, Any] | None:
        return self.tickets.get(booking_id)

    def get_ticket_by_token(self, token: str) -> dict[str, Any] | None:
        return next((t for t in self.tickets.values() if t.get("verification_token") == token), None)

    def upsert_ticket(self, ticket_row: dict[str, Any]) -> dict[str, Any]:
        bid = ticket_row["booking_id"]
        row = {"id": f"tkt-{bid}", **ticket_row, "issued_at": datetime.now(timezone.utc)}
        self.tickets[bid] = row
        return row

    def update_ticket(self, ticket_id: str, updates: dict[str, Any]) -> dict[str, Any]:
        for t in self.tickets.values():
            if t["id"] == ticket_id:
                t.update(updates)
                return t
        return {}

    def upsert_commission_record(self, row: dict[str, Any]) -> dict[str, Any]:
        self.commission_records[row["booking_id"]] = row
        return row

    def update_commission_record(self, booking_id: str, updates: dict[str, Any]) -> None:
        if booking_id in self.commission_records:
            self.commission_records[booking_id].update(updates)

    def append_ledger_entries(self, entries: list[dict[str, Any]]) -> None:
        for e in entries:
            self.ledger.append({"id": f"led-{len(self.ledger) + 1}", **e, "created_at": datetime.now(timezone.utc)})

    def upsert_simulated_settlement(self, row: dict[str, Any]) -> dict[str, Any]:
        bid = row["booking_id"]
        s = {"id": f"set-{bid}", **row, "created_at": datetime.now(timezone.utc)}
        self.settlements[bid] = s
        return s

    def get_settlement_by_id(self, settlement_id: str) -> dict[str, Any] | None:
        return next((s for s in self.settlements.values() if s["id"] == settlement_id), None)

    def get_settlement_by_booking(self, booking_id: str) -> dict[str, Any] | None:
        return self.settlements.get(booking_id)

    def update_settlement(self, settlement_id: str, updates: dict[str, Any]) -> dict[str, Any]:
        for s in self.settlements.values():
            if s["id"] == settlement_id:
                s.update(updates)
                return s
        return {}

    def record_financial_audit(self, **kwargs: Any) -> None:
        self.audits.insert(0, {"id": f"fa-{len(self.audits) + 1}", **kwargs, "created_at": datetime.now(timezone.utc)})

    def get_owner_finance_data(self, business_ids: list[str]) -> dict[str, Any]:
        return {
            "settlements": [s for s in self.settlements.values() if s["business_id"] in business_ids],
            "ledger": [l for l in self.ledger if l["business_id"] in business_ids],
            "bookings": {bid: b["booking_ref"] for bid, b in self.bookings.items() if b["business_id"] in business_ids},
            "businesses": {bid: b["business_name"] for bid, b in self.businesses.items() if bid in business_ids},
        }

    def list_commission_settings(self) -> list[dict[str, Any]]:
        return [c for c in self.commission_settings if c["is_active"]]

    def upsert_commission_setting(self, **kwargs: Any) -> dict[str, Any]:
        for c in self.commission_settings:
            if c["scope_type"] == kwargs["scope_type"] and c.get("business_id") == kwargs.get("business_id") and c.get("category_id") == kwargs.get("category_id"):
                c["is_active"] = False
        new_c = {
            "id": f"cs-{len(self.commission_settings) + 1}",
            **kwargs,
            "is_active": True,
            "updated_at": datetime.now(timezone.utc),
        }
        self.commission_settings.append(new_c)
        return new_c

    def get_admin_finance_snapshot(self) -> dict[str, Any]:
        return {
            "bookings": list(self.bookings.values()),
            "payments": list(self.payments.values()),
            "refunds": self.refunds,
            "settlements": list(self.settlements.values()),
            "businesses": list(self.businesses.values()),
            "audit_logs": self.audits,
        }


def test_all_eight_category_booking_validators() -> None:
    today = date.today() + timedelta(days=2)
    samples: list[tuple[str, dict[str, Any]]] = [
        (
            "accommodation",
            {
                "check_in_date": today.isoformat(),
                "check_out_date": (today + timedelta(days=2)).isoformat(),
                "rooms_count": 2,
                "adults": 4,
                "children": 1,
                "guest_name": "Aarav Rao",
                "guest_phone": "9876543210",
            },
        ),
        (
            "tourist-guides",
            {
                "tour_date": today.isoformat(),
                "time_slot": "09:00 AM",
                "duration_hours": 4,
                "tourists_count": 3,
                "meeting_location": "Virupaksha Temple Gate",
            },
        ),
        ("cultural-activities", {"activity_date": today.isoformat(), "session_name": "Evening Show", "participants_count": 2}),
        ("local-food", {"meal_date": today.isoformat(), "meal_time": "13:00", "guests_count": 4, "selected_meal_options": ["Coorg Thali"]}),
        ("adventure-tourism", {"activity_date": today.isoformat(), "session_name": "Morning Trek", "participants_count": 2, "safety_acknowledged": True}),
        ("transportation", {"travel_date": today.isoformat(), "pickup_location": "Mysuru Junction", "dropoff_location": "Coorg", "vehicle_type": "SUV", "passenger_count": 4}),
        ("handicrafts", {"product_name": "Channapatna Chess", "quantity": 2, "fulfillment_method": "pickup"}),
        ("rural-tourism", {"experience_date": today.isoformat(), "session_name": "Farm Morning", "visitors_count": 3, "selected_experience": "Coffee Harvest Walk"}),
    ]
    for slug, payload in samples:
        dumped, _, _, qty, guests, _ = validate_category_booking_payload(slug, payload)
        assert dumped
        assert qty >= 1
        assert guests >= 1

    with pytest.raises(ValueError):
        validate_category_booking_payload(
            "adventure-tourism",
            {"activity_date": today.isoformat(), "session_name": "Trek", "participants_count": 2, "safety_acknowledged": False},
        )


@pytest.fixture
def phase7_env(monkeypatch: pytest.MonkeyPatch) -> tuple[TestClient, _InMemoryBookingRepo, _MockCashfreeClient, _MockEmailService]:
    monkeypatch.setenv("APP_ENV", "development")
    monkeypatch.setenv("SUPABASE_URL", TEST_SUPABASE_URL)
    monkeypatch.setenv("SUPABASE_JWT_SECRET", TEST_JWT_SECRET)
    monkeypatch.setenv("CASHFREE_APP_ID", TEST_CF_APP_ID)
    monkeypatch.setenv("CASHFREE_SECRET_KEY", TEST_CF_SECRET)
    monkeypatch.setenv("PLATFORM_COMMISSION_PERCENT", "10")
    monkeypatch.setenv("RESEND_API_KEY", "re_test_mock_only")
    monkeypatch.setenv("EMAIL_ENABLED", "true")
    get_settings.cache_clear()
    settings = get_settings()

    users: dict[str, dict[str, Any]] = {
        "admin-1": {"id": "admin-1", "full_name": "Admin Reviewer", "email": "admin@oorunodi.online", "phone": None, "account_status": "active", "roles": ["admin"]},
        "owner-1": {"id": "owner-1", "full_name": "Kodagu Host", "email": "host@example.com", "phone": "+919876543210", "account_status": "active", "roles": ["business_owner"]},
        "owner-2": {"id": "owner-2", "full_name": "Other Host", "email": "otherhost@example.com", "phone": "+919876543211", "account_status": "active", "roles": ["business_owner"]},
        "tourist-1": {"id": "tourist-1", "full_name": "Aarav Traveler", "email": "aarav@example.com", "phone": "9888777666", "account_status": "active", "roles": ["tourist"]},
        "tourist-2": {"id": "tourist-2", "full_name": "Meera Explorer", "email": "meera@example.com", "phone": "9777666555", "account_status": "active", "roles": ["tourist"]},
    }

    repo = _InMemoryBookingRepo(users)
    cf = _MockCashfreeClient(settings)
    emails = _MockEmailService()
    dash_repo = _InMemoryDashboardRepo()
    repo.notifications = dash_repo.notifications  # type: ignore[attr-defined]
    service = BookingService(
        booking_repo=repo,  # type: ignore[arg-type]
        cashfree_client=cf,
        dashboard_repo=dash_repo,  # type: ignore[arg-type]
        email_service=emails,  # type: ignore[arg-type]
        settings=settings,
    )

    app = create_application()
    app.dependency_overrides[get_user_repository] = lambda: _InMemoryUserRepo(users)
    app.dependency_overrides[booking_router.get_booking_service] = lambda: service
    app.dependency_overrides[admin_rate_limiter.check] = lambda: None
    app.dependency_overrides[auth_rate_limiter.check] = lambda: None
    return TestClient(app), repo, cf, emails


def test_end_to_end_booking_cashfree_commission_qr_settlement_and_refund(
    phase7_env: tuple[TestClient, _InMemoryBookingRepo, _MockCashfreeClient, _MockEmailService],
) -> None:
    client, repo, cf, emails = phase7_env
    t1_hdr = {"Authorization": f"Bearer {_make_token('tourist-1')}"}
    t2_hdr = {"Authorization": f"Bearer {_make_token('tourist-2')}"}
    o1_hdr = {"Authorization": f"Bearer {_make_token('owner-1')}"}
    o2_hdr = {"Authorization": f"Bearer {_make_token('owner-2')}"}
    adm_aal2 = {"Authorization": f"Bearer {_make_token('admin-1', 'aal2')}"}
    adm_aal1 = {"Authorization": f"Bearer {_make_token('admin-1', 'aal1')}"}

    today = date.today()
    tomorrow = today + timedelta(days=1)

    # 1. Public Availability Calendar (shows remaining capacity) + Quote calculation
    cal_res = client.get(f"/api/v1/bookings/availability/svc-1?start_date={today.isoformat()}&days=5")
    assert cal_res.status_code == 200
    assert cal_res.json()["data"]["days"][0]["remaining_capacity"] == 2

    # Enforce category capacity (accommodation max_guests_per_room=4 * 1 room = 4 max)
    bad_guests = client.post(
        "/api/v1/bookings/quote",
        json={
            "service_id": "svc-1",
            "category_payload": {
                "check_in_date": today.isoformat(),
                "check_out_date": tomorrow.isoformat(),
                "rooms_count": 1,
                "adults": 5,
                "children": 0,
                "guest_name": "Aarav Traveler",
                "guest_phone": "9888777666",
            },
        },
    )
    assert bad_guests.status_code == 200
    assert bad_guests.json()["data"]["is_available"] is False

    # Quote calculation (1 room * 1 night @ Rs. 1,000 => 10% commission Rs. 100, partner Rs. 900)
    q_res = client.post(
        "/api/v1/bookings/quote",
        json={
            "service_id": "svc-1",
            "category_payload": {
                "check_in_date": today.isoformat(),
                "check_out_date": tomorrow.isoformat(),
                "rooms_count": 1,
                "adults": 2,
                "children": 0,
                "guest_name": "Aarav Traveler",
                "guest_phone": "9888777666",
            },
        },
    )
    assert q_res.status_code == 200
    qd = q_res.json()["data"]
    assert qd["total_paise"] == 100000
    assert qd["platform_commission_paise"] == 10000
    assert qd["business_earnings_paise"] == 90000

    # 2. Instant Booking Checkout Hold (no manual business approval, reserves 1 room immediately)
    bk_payload = {
        "service_id": "svc-1",
        "idempotency_key": "idem-t1-001",
        "category_payload": {
            "check_in_date": today.isoformat(),
            "check_out_date": tomorrow.isoformat(),
            "rooms_count": 1,
            "adults": 2,
            "children": 0,
            "guest_name": "Aarav Traveler",
            "guest_phone": "9888777666",
        },
    }
    b1 = client.post("/api/v1/bookings", headers=t1_hdr, json=bk_payload)
    assert b1.status_code == 201
    b1_data = b1.json()["data"]
    bk_id = b1_data["id"]
    bk_ref = b1_data["booking_ref"]
    assert bk_ref == "ON-BK-2026-000001"
    assert b1_data["status"] == "awaiting_payment"
    assert b1_data["payment_expires_at"] is not None
    assert repo.date_avail[f"svc-1:{today.isoformat()}"]["reserved_capacity"] == 1
    # Zero approval emails or notifications sent to business owner during checkout hold
    assert len(emails.sent) == 0
    assert not any(n["user_id"] == "owner-1" for n in repo.notifications)  # type: ignore[attr-defined]

    # Duplicate submit returns same booking without double-creating or double-reserving
    b1_dup = client.post("/api/v1/bookings", headers=t1_hdr, json=bk_payload)
    assert b1_dup.status_code == 201
    assert b1_dup.json()["data"]["id"] == bk_id
    assert repo.date_avail[f"svc-1:{today.isoformat()}"]["reserved_capacity"] == 1

    # Cross-account isolation & removed manual Accept/Reject endpoints
    assert client.get(f"/api/v1/bookings/{bk_id}", headers=t2_hdr).status_code == 404
    assert client.post(f"/api/v1/businesses/bookings/{bk_id}/accept", headers=o1_hdr).status_code in (404, 405)
    assert client.post(f"/api/v1/businesses/bookings/{bk_id}/reject", headers=o1_hdr).status_code in (404, 405)

    # Competing booking for 2 rooms fails atomic capacity hold immediately!
    b2 = client.post(
        "/api/v1/bookings",
        headers=t2_hdr,
        json={
            "service_id": "svc-1",
            "category_payload": {**bk_payload["category_payload"], "rooms_count": 2},
        },
    )
    assert b2.status_code == 409

    # 3. Cashfree Order Creation & Server-Side Verification
    cf_ord = client.post(f"/api/v1/payments/cashfree/orders/{bk_id}", headers=t1_hdr)
    assert cf_ord.status_code == 200
    order_id = cf_ord.json()["data"]["order_id"]
    assert cf_ord.json()["data"]["payment_session_id"] == f"session_{order_id}"

    # Wrong amount rejected
    cf.payments_by_order[order_id] = [
        {"cf_payment_id": "999", "payment_status": "SUCCESS", "payment_amount": 500.0, "payment_currency": "INR"}
    ]
    assert client.post("/api/v1/payments/cashfree/verify", headers=t1_hdr, json={"order_id": order_id}).status_code == 400

    # Failed Cashfree payment records failure safely without confirming booking
    cf.payments_by_order[order_id] = [
        {"cf_payment_id": "1000", "payment_status": "FAILED", "payment_amount": 1000.0, "payment_currency": "INR", "payment_group": "upi"}
    ]
    failed_verify = client.post("/api/v1/payments/cashfree/verify", headers=t1_hdr, json={"order_id": order_id})
    assert failed_verify.status_code == 200
    assert failed_verify.json()["data"]["status"] == "awaiting_payment"
    assert failed_verify.json()["data"]["payment_status_snapshot"] == "failed"

    # Re-initiate Cashfree order & verify valid payment -> auto-confirms booking, issues QR, notifies BOTH tourist & owner
    cf_ord2 = client.post(f"/api/v1/payments/cashfree/orders/{bk_id}", headers=t1_hdr)
    assert cf_ord2.status_code == 200
    order_id = cf_ord2.json()["data"]["order_id"]
    cf.payments_by_order[order_id] = [
        {"cf_payment_id": "1001", "payment_status": "SUCCESS", "payment_amount": 1000.0, "payment_currency": "INR", "payment_group": "upi"}
    ]
    verified = client.post("/api/v1/payments/cashfree/verify", headers=t1_hdr, json={"order_id": order_id})
    assert verified.status_code == 200
    vdata = verified.json()["data"]
    assert vdata["status"] == "confirmed"
    assert vdata["payment_status_snapshot"] == "captured"
    qr_token = vdata["ticket"]["verification_token"]
    assert qr_token.startswith("ONQR1.")
    assert "<svg" in vdata["ticket"]["qr_svg"]
    assert any(n["user_id"] == "tourist-1" for n in repo.notifications)  # type: ignore[attr-defined]
    assert any(n["user_id"] == "owner-1" for n in repo.notifications)  # type: ignore[attr-defined]
    assert any(m["recipient_email"] == "aarav@example.com" for m in emails.sent)
    assert any(m["recipient_email"] == "host@example.com" for m in emails.sent)

    # Owner Booking Calendar & Availability endpoint shows remaining capacity = 1 and confirmed count = 1
    owner_cal = client.get(f"/api/v1/businesses/bookings/availability?start_date={today.isoformat()}&days=5", headers=o1_hdr)
    assert owner_cal.status_code == 200
    assert owner_cal.json()["data"]["services"][0]["upcoming_days"][0]["remaining_capacity"] == 1
    assert owner_cal.json()["data"]["services"][0]["upcoming_days"][0]["confirmed_bookings_count"] == 1

    # Idempotent duplicate verification doesn't duplicate ledger rows
    ledger_count_before = len(repo.ledger)
    verified_again = client.post("/api/v1/payments/cashfree/verify", headers=t1_hdr, json={"order_id": order_id})
    assert verified_again.status_code == 200
    assert len(repo.ledger) == ledger_count_before

    # PDF Voucher & Receipt download
    voucher_pdf = client.get(f"/api/v1/bookings/{bk_id}/voucher.pdf", headers=t1_hdr)
    assert voucher_pdf.status_code == 200
    assert voucher_pdf.content.startswith(b"%PDF")

    receipt_pdf = client.get(f"/api/v1/bookings/{bk_id}/receipt.pdf", headers=t1_hdr)
    assert receipt_pdf.status_code == 200
    assert receipt_pdf.content.startswith(b"%PDF")

    # 5. Cashfree Webhook signature check
    raw_wh = json.dumps({"type": "PAYMENT_SUCCESS_WEBHOOK", "data": {"order": {"order_id": order_id}}}).encode("utf-8")
    ts = "1700000000"
    sig = base64.b64encode(hmac.new(TEST_CF_SECRET.encode("utf-8"), ts.encode("utf-8") + raw_wh, hashlib.sha256).digest()).decode("ascii")
    assert client.post("/api/v1/payments/cashfree/webhook", content=raw_wh, headers={"x-webhook-signature": "bad", "x-webhook-timestamp": ts}).status_code == 401
    wh_ok = client.post("/api/v1/payments/cashfree/webhook", content=raw_wh, headers={"x-webhook-signature": sig, "x-webhook-timestamp": ts})
    assert wh_ok.status_code == 200
    assert wh_ok.json()["status"] == "processed"

    # 6. QR Verification (other owner forbidden, valid owner -> in_progress, duplicate scan blocked!)
    assert client.post("/api/v1/businesses/qr/verify", headers=o2_hdr, json={"verification_token": qr_token}).status_code == 403
    qr_ok = client.post("/api/v1/businesses/qr/verify", headers=o1_hdr, json={"verification_token": qr_token})
    assert qr_ok.status_code == 200
    assert qr_ok.json()["data"]["status"] == "in_progress"
    assert client.post("/api/v1/businesses/qr/verify", headers=o1_hdr, json={"verification_token": qr_token}).status_code == 409

    # 7. Complete Service -> Settlement Eligible -> Admin Simulated Payout + Exports
    comp = client.post(f"/api/v1/businesses/bookings/{bk_id}/complete", headers=o1_hdr)
    assert comp.status_code == 200
    assert comp.json()["data"]["status"] == "completed"
    assert comp.json()["data"]["settlement_status_snapshot"] == "eligible"

    earn = client.get("/api/v1/businesses/earnings", headers=o1_hdr)
    assert earn.status_code == 200
    assert earn.json()["data"]["eligible_settlement_paise"] == 90000

    # Admin MFA enforced
    assert client.get("/api/v1/admin/finance/overview", headers=adm_aal1).status_code == 403
    fin_ov = client.get("/api/v1/admin/finance/overview", headers=adm_aal2)
    assert fin_ov.status_code == 200
    set_id = fin_ov.json()["data"]["settlements"][0]["id"]

    settled = client.post(f"/api/v1/admin/finance/settlements/{set_id}/complete", headers=adm_aal2, json={"notes": "Test settlement"})
    assert settled.status_code == 200
    assert settled.json()["data"]["status"] == "simulated_completed"

    # Commission priority: Business-specific overrides Global on new quote
    client.post(
        "/api/v1/admin/finance/commissions",
        headers=adm_aal2,
        json={"scope_type": "business", "business_id": "biz-1", "commission_percent": 15.0},
    )
    q2 = client.post(
        "/api/v1/bookings/quote",
        json={"service_id": "svc-1", "category_payload": bk_payload["category_payload"]},
    )
    assert q2.json()["data"]["commission_source"] == "business"
    assert q2.json()["data"]["platform_commission_paise"] == 15000

    # Existing completed booking keeps its original 10% commission snapshot!
    assert repo.bookings[bk_id]["platform_commission_paise"] == 10000

    # Exports
    assert client.get("/api/v1/admin/finance/export.csv", headers=adm_aal2).status_code == 200
    pdf_rep = client.get("/api/v1/admin/finance/export.pdf", headers=adm_aal2)
    assert pdf_rep.status_code == 200
    assert pdf_rep.content.startswith(b"%PDF")
    assert len(emails.sent) >= 3
    assert all("[Test Mode]" in m["subject"] for m in emails.sent)


def test_booking_expiry_and_cashfree_refund_flow(
    phase7_env: tuple[TestClient, _InMemoryBookingRepo, _MockCashfreeClient, _MockEmailService],
) -> None:
    client, repo, cf, _ = phase7_env
    t1_hdr = {"Authorization": f"Bearer {_make_token('tourist-1')}"}
    o1_hdr = {"Authorization": f"Bearer {_make_token('owner-1')}"}
    adm_aal2 = {"Authorization": f"Bearer {_make_token('admin-1', 'aal2')}"}

    start_d = (date.today() + timedelta(days=5)).isoformat()
    end_d = (date.today() + timedelta(days=6)).isoformat()
    payload = {
        "service_id": "svc-1",
        "category_payload": {
            "check_in_date": start_d,
            "check_out_date": end_d,
            "rooms_count": 1,
            "adults": 1,
            "children": 0,
            "guest_name": "Aarav",
            "guest_phone": "9888777666",
        },
    }
    b_exp = client.post("/api/v1/bookings", headers=t1_hdr, json=payload).json()["data"]["id"]
    assert repo.date_avail[f"svc-1:{start_d}"]["reserved_capacity"] == 1

    # Simulate payment window passed -> lazy expiry releases reserved room
    repo.bookings[b_exp]["payment_expires_at"] = datetime.now(timezone.utc) - timedelta(minutes=5)
    chk = client.get(f"/api/v1/bookings/{b_exp}", headers=t1_hdr)
    assert chk.json()["data"]["status"] == "payment_expired"
    assert repo.date_avail[f"svc-1:{start_d}"]["reserved_capacity"] == 0

    # Create another booking, pay via Cashfree, then cancel (48h+ ahead -> full sandbox refund)
    b_ref = client.post("/api/v1/bookings", headers=t1_hdr, json=payload).json()["data"]["id"]
    oid = client.post(f"/api/v1/payments/cashfree/orders/{b_ref}", headers=t1_hdr).json()["data"]["order_id"]
    cf.payments_by_order[oid] = [{"cf_payment_id": "cfp-2", "payment_status": "SUCCESS", "payment_amount": 1000.0, "payment_currency": "INR"}]
    client.post("/api/v1/payments/cashfree/verify", headers=t1_hdr, json={"order_id": oid})

    cancelled = client.post(f"/api/v1/bookings/{b_ref}/cancel", headers=t1_hdr, json={"reason": "Travel plan changed"})
    assert cancelled.status_code == 200
    cdata = cancelled.json()["data"]
    assert cdata["status"] == "cancelled"
    assert cdata["refund_status_snapshot"] == "refunded"
    assert repo.date_avail[f"svc-1:{start_d}"]["reserved_capacity"] == 0

    # Duplicate refund blocked!
    dup_ref = client.post(f"/api/v1/admin/finance/bookings/{b_ref}/refund", headers=adm_aal2, json={"reason": "Second attempt"})
    assert dup_ref.status_code == 409
