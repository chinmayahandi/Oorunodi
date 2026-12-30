"""Data access layer for Phase 7 Bookings, Cashfree Payments, Commission, Settlements & QR Verification."""

from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timezone
import logging
from typing import Any, Callable
import uuid

from supabase import Client

from app.integrations.supabase import get_service_supabase_client

logger = logging.getLogger("oorunodi.repositories.booking")

_CATEGORY_DETAIL_TABLE_MAP: dict[str, str] = {
    "accommodation": "accommodation_details",
    "tourist-guides": "tourist_guide_details",
    "cultural-activities": "cultural_activity_details",
    "local-food": "food_service_details",
    "adventure-tourism": "adventure_service_details",
    "transportation": "transportation_details",
    "handicrafts": "handicraft_details",
    "rural-tourism": "rural_tourism_details",
}


def _run_parallel(tasks: dict[str, Callable[[], Any]]) -> dict[str, Any]:
    if len(tasks) <= 1:
        return {k: fn() for k, fn in tasks.items()}
    results: dict[str, Any] = {}
    with ThreadPoolExecutor(max_workers=min(6, len(tasks))) as pool:
        futures = {name: pool.submit(fn) for name, fn in tasks.items()}
        for name, future in futures.items():
            results[name] = future.result()
    return results


class BookingRepository:
    """Supabase PostgreSQL persistence for bookings, inventory holds, payments, ledger & QR."""

    def __init__(self, service_client: Client | None = None) -> None:
        self._service_client = service_client

    def _service(self) -> Client:
        return self._service_client or get_service_supabase_client()

    # -----------------------------------------------------------------------
    # Service / Pricing / Availability / Commission Lookups
    # -----------------------------------------------------------------------

    def get_bookable_service_context(self, service_id: str) -> dict[str, Any] | None:
        """Load service + business + category + pricing + seasonal + availability + category details."""
        client = self._service()
        svc_rows = (
            client.table("services")
            .select("*")
            .eq("id", service_id)
            .is_("deleted_at", "null")
            .limit(1)
            .execute()
            .data
            or []
        )
        if not svc_rows:
            return None
        svc = dict(svc_rows[0])
        biz_id = str(svc["business_id"])
        cat_id = str(svc["category_id"])
        cat_table = _CATEGORY_DETAIL_TABLE_MAP.get(str(svc.get("category_slug") or ""))

        fetched = _run_parallel(
            {
                "business": lambda: (
                    client.table("businesses")
                    .select(
                        "id, owner_user_id, business_name, slug, contact_email, verification_status, "
                        "application_status, publication_status, district_id, locality"
                    )
                    .eq("id", biz_id)
                    .is_("deleted_at", "null")
                    .limit(1)
                    .execute()
                    .data
                    or []
                ),
                "cat_mapping": lambda: (
                    client.table("business_category_mappings")
                    .select("category_id, verification_status")
                    .eq("business_id", biz_id)
                    .eq("category_id", cat_id)
                    .limit(1)
                    .execute()
                    .data
                    or []
                ),
                "cat_details": lambda: (
                    (
                        client.table(cat_table)
                        .select("*")
                        .eq("service_id", service_id)
                        .limit(1)
                        .execute()
                        .data
                        or []
                    )
                    if cat_table
                    else []
                ),
                "pricing": lambda: (
                    client.table("service_pricing")
                    .select("*")
                    .eq("service_id", service_id)
                    .eq("is_active", True)
                    .order("base_amount_paise")
                    .execute()
                    .data
                    or []
                ),
                "seasonal": lambda: (
                    client.table("service_seasonal_pricing")
                    .select("*")
                    .eq("service_id", service_id)
                    .eq("is_active", True)
                    .order("priority")
                    .execute()
                    .data
                    or []
                ),
                "schedule": lambda: (
                    client.table("service_availability_schedules")
                    .select("*")
                    .eq("service_id", service_id)
                    .limit(1)
                    .execute()
                    .data
                    or []
                ),
            }
        )
        if not fetched["business"]:
            return None

        return {
            "service": svc,
            "business": dict(fetched["business"][0]),
            "category_mapping": dict(fetched["cat_mapping"][0]) if fetched["cat_mapping"] else None,
            "category_details": dict(fetched["cat_details"][0]) if fetched["cat_details"] else {},
            "pricing": [dict(r) for r in fetched["pricing"]],
            "seasonal_pricing": [dict(r) for r in fetched["seasonal"]],
            "schedule": dict(fetched["schedule"][0]) if fetched["schedule"] else None,
        }

    def get_held_slot_counts(self, service_id: str, dates: list[date]) -> dict[tuple[str, str], int]:
        if not dates:
            return {}
        iso_dates = sorted({d.isoformat() for d in dates})
        rows = (
            self._service()
            .table("availability_reservations")
            .select("reservation_date, time_slot, quantity")
            .eq("service_id", service_id)
            .in_("reservation_date", iso_dates)
            .in_("hold_status", ["held", "confirmed"])
            .execute()
            .data
            or []
        )
        counts: dict[tuple[str, str], int] = {}
        for r in rows:
            d_str = str(r.get("reservation_date") or "")
            slot = str(r.get("time_slot") or "")
            if d_str and slot:
                counts[(d_str, slot)] = counts.get((d_str, slot), 0) + int(r.get("quantity") or 0)
        return counts

    def has_active_booking_hold(self, booking_id: str) -> bool:
        rows = (
            self._service()
            .table("availability_reservations")
            .select("id")
            .eq("booking_id", booking_id)
            .eq("hold_status", "held")
            .limit(1)
            .execute()
            .data
            or []
        )
        return bool(rows)

    def get_profile_basic(self, user_id: str) -> dict[str, Any] | None:
        rows = (
            self._service()
            .table("profiles")
            .select("id, full_name, email")
            .eq("id", user_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        return dict(rows[0]) if rows else None

    def get_owner_published_services_calendar_source(self, business_ids: list[str]) -> dict[str, Any]:
        if not business_ids:
            return {"businesses": {}, "services": [], "schedules": {}, "availability": [], "confirmed_bookings": []}
        client = self._service()
        fetched = _run_parallel(
            {
                "businesses": lambda: (
                    client.table("businesses")
                    .select("id, business_name")
                    .in_("id", business_ids)
                    .execute()
                    .data
                    or []
                ),
                "services": lambda: (
                    client.table("services")
                    .select("id, business_id, title, category_slug, publication_status, is_active")
                    .in_("business_id", business_ids)
                    .is_("deleted_at", "null")
                    .eq("publication_status", "published")
                    .eq("is_active", True)
                    .execute()
                    .data
                    or []
                ),
                "confirmed_bookings": lambda: (
                    client.table("bookings")
                    .select("service_id, service_start_date, service_end_date, status")
                    .in_("business_id", business_ids)
                    .in_("status", ["confirmed", "in_progress"])
                    .execute()
                    .data
                    or []
                ),
            }
        )
        svc_ids = [str(s["id"]) for s in fetched["services"]]
        schedules: dict[str, dict[str, Any]] = {}
        avail_rows: list[dict[str, Any]] = []
        if svc_ids:
            extra = _run_parallel(
                {
                    "schedules": lambda: (
                        client.table("service_availability_schedules")
                        .select("*")
                        .in_("service_id", svc_ids)
                        .execute()
                        .data
                        or []
                    ),
                    "avail": lambda: (
                        client.table("service_availability")
                        .select("*")
                        .in_("service_id", svc_ids)
                        .execute()
                        .data
                        or []
                    ),
                }
            )
            schedules = {str(r["service_id"]): dict(r) for r in extra["schedules"]}
            avail_rows = [dict(r) for r in extra["avail"]]
        return {
            "businesses": {str(b["id"]): str(b["business_name"]) for b in fetched["businesses"]},
            "services": [dict(s) for s in fetched["services"]],
            "schedules": schedules,
            "availability": avail_rows,
            "confirmed_bookings": [dict(b) for b in fetched["confirmed_bookings"]],
        }

    def get_date_availability_rows(self, service_id: str, dates: list[date]) -> dict[str, dict[str, Any]]:
        if not dates:
            return {}
        iso_dates = sorted({d.isoformat() for d in dates})
        rows = (
            self._service()
            .table("service_availability")
            .select("id, available_date, total_capacity, reserved_capacity, is_blocked")
            .eq("service_id", service_id)
            .in_("available_date", iso_dates)
            .execute()
            .data
            or []
        )
        return {str(r["available_date"]): dict(r) for r in rows}

    def resolve_effective_commission_bps(
        self, *, business_id: str, category_id: str, default_percent: int
    ) -> tuple[str, int]:
        """Priority: business-specific > category-specific > global > env default."""
        rows = (
            self._service()
            .table("commission_settings")
            .select("scope_type, category_id, business_id, commission_bps")
            .eq("is_active", True)
            .execute()
            .data
            or []
        )
        for r in rows:
            if r.get("scope_type") == "business" and str(r.get("business_id") or "") == business_id:
                return "business", int(r["commission_bps"])
        for r in rows:
            if r.get("scope_type") == "category" and str(r.get("category_id") or "") == category_id:
                return "category", int(r["commission_bps"])
        for r in rows:
            if r.get("scope_type") == "global":
                return "global", int(r["commission_bps"])
        return "global", int(default_percent) * 100

    # -----------------------------------------------------------------------
    # Atomic Reference Generators & Inventory Locks
    # -----------------------------------------------------------------------

    def next_booking_ref(self) -> str:
        year = datetime.now(timezone.utc).year
        try:
            res = self._service().rpc("next_booking_ref", {"target_year": year}).execute()
            if res.data:
                return str(res.data)
        except Exception as exc:
            logger.warning("RPC next_booking_ref fallback (%s).", type(exc).__name__)
        return f"ON-BK-{year}-{uuid.uuid4().hex[:6].upper()}"

    def next_settlement_ref(self) -> str:
        year = datetime.now(timezone.utc).year
        try:
            res = self._service().rpc("next_settlement_ref", {"target_year": year}).execute()
            if res.data:
                return str(res.data)
        except Exception as exc:
            logger.warning("RPC next_settlement_ref fallback (%s).", type(exc).__name__)
        return f"ON-ST-{year}-{uuid.uuid4().hex[:6].upper()}"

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
        self._service().rpc(
            "reserve_booking_dates",
            {
                "p_booking_id": booking_id,
                "p_service_id": service_id,
                "p_dates": [d.isoformat() for d in dates],
                "p_quantity": quantity,
                "p_expires_at": expires_at.isoformat(),
                "p_time_slot": time_slot,
            },
        ).execute()

    def release_booking_reservations(
        self,
        *,
        booking_id: str,
        target_status: str,
        reason: str,
    ) -> int:
        res = self._service().rpc(
            "release_booking_reservations",
            {
                "p_booking_id": booking_id,
                "p_target_status": target_status,
                "p_reason": reason,
            },
        ).execute()
        return int(res.data or 0)

    def confirm_booking_reservations(self, booking_id: str) -> None:
        (
            self._service()
            .table("availability_reservations")
            .update({"hold_status": "confirmed"})
            .eq("booking_id", booking_id)
            .eq("hold_status", "held")
            .execute()
        )

    # -----------------------------------------------------------------------
    # Booking CRUD & Hydration
    # -----------------------------------------------------------------------

    def find_booking_by_idempotency(
        self, *, tourist_user_id: str, idempotency_key: str
    ) -> dict[str, Any] | None:
        rows = (
            self._service()
            .table("bookings")
            .select("*")
            .eq("tourist_user_id", tourist_user_id)
            .eq("idempotency_key", idempotency_key)
            .limit(1)
            .execute()
            .data
            or []
        )
        return dict(rows[0]) if rows else None

    def insert_booking(
        self,
        *,
        booking_row: dict[str, Any],
        item_row: dict[str, Any],
        actor_user_id: str,
    ) -> dict[str, Any]:
        client = self._service()
        res = client.table("bookings").insert(booking_row).execute()
        rows = res.data or []
        if not rows:
            raise RuntimeError("Booking insertion failed.")
        created = dict(rows[0])
        item_row["booking_id"] = created["id"]
        client.table("booking_items").insert(item_row).execute()
        self.insert_status_history(
            booking_id=str(created["id"]),
            from_status=None,
            to_status=str(created["status"]),
            changed_by=actor_user_id,
            reason="Booking request submitted by tourist.",
        )
        return created

    def insert_status_history(
        self,
        *,
        booking_id: str,
        from_status: str | None,
        to_status: str,
        changed_by: str | None,
        reason: str | None,
    ) -> None:
        self._service().table("booking_status_history").insert(
            {
                "booking_id": booking_id,
                "from_status": from_status,
                "to_status": to_status,
                "changed_by": changed_by,
                "reason": reason,
            }
        ).execute()

    def get_booking_raw(self, booking_id: str) -> dict[str, Any] | None:
        rows = (
            self._service()
            .table("bookings")
            .select("*")
            .eq("id", booking_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        return dict(rows[0]) if rows else None

    def get_booking_by_ref_raw(self, booking_ref: str) -> dict[str, Any] | None:
        rows = (
            self._service()
            .table("bookings")
            .select("*")
            .eq("booking_ref", booking_ref.strip().upper())
            .limit(1)
            .execute()
            .data
            or []
        )
        return dict(rows[0]) if rows else None

    def update_booking_fields(self, booking_id: str, updates: dict[str, Any]) -> dict[str, Any]:
        res = (
            self._service()
            .table("bookings")
            .update(updates)
            .eq("id", booking_id)
            .execute()
        )
        rows = res.data or []
        if not rows:
            raise RuntimeError("Booking update failed.")
        return dict(rows[0])

    def list_bookings_raw(
        self,
        *,
        tourist_user_id: str | None = None,
        business_ids: list[str] | None = None,
    ) -> list[dict[str, Any]]:
        q = self._service().table("bookings").select("*").order("created_at", desc=True)
        if tourist_user_id:
            q = q.eq("tourist_user_id", tourist_user_id)
        if business_ids is not None:
            if not business_ids:
                return []
            q = q.in_("business_id", business_ids)
        return [dict(r) for r in (q.execute().data or [])]

    def list_owned_business_ids(self, owner_user_id: str) -> list[str]:
        rows = (
            self._service()
            .table("businesses")
            .select("id")
            .eq("owner_user_id", owner_user_id)
            .is_("deleted_at", "null")
            .execute()
            .data
            or []
        )
        return [str(r["id"]) for r in rows]

    def find_overdue_unpaid_booking_ids(self, now_iso: str) -> list[str]:
        rows = (
            self._service()
            .table("bookings")
            .select("id")
            .eq("status", "awaiting_payment")
            .lt("payment_expires_at", now_iso)
            .limit(50)
            .execute()
            .data
            or []
        )
        return [str(r["id"]) for r in rows]

    def hydrate_bookings(self, bookings: list[dict[str, Any]]) -> list[dict[str, Any]]:
        if not bookings:
            return []
        client = self._service()
        booking_ids = [str(b["id"]) for b in bookings]
        tourist_ids = sorted({str(b["tourist_user_id"]) for b in bookings})
        business_ids = sorted({str(b["business_id"]) for b in bookings})
        service_ids = sorted({str(b["service_id"]) for b in bookings})

        fetched = _run_parallel(
            {
                "profiles": lambda: (
                    client.table("profiles")
                    .select("id, full_name, email, phone")
                    .in_("id", tourist_ids)
                    .execute()
                    .data
                    or []
                ),
                "businesses": lambda: (
                    client.table("businesses")
                    .select("id, business_name")
                    .in_("id", business_ids)
                    .execute()
                    .data
                    or []
                ),
                "services": lambda: (
                    client.table("services")
                    .select("id, title, slug, district_id, locality")
                    .in_("id", service_ids)
                    .execute()
                    .data
                    or []
                ),
                "payments": lambda: (
                    client.table("payments")
                    .select("*")
                    .in_("booking_id", booking_ids)
                    .order("created_at", desc=True)
                    .execute()
                    .data
                    or []
                ),
                "refunds": lambda: (
                    client.table("refunds")
                    .select("*")
                    .in_("booking_id", booking_ids)
                    .order("created_at", desc=True)
                    .execute()
                    .data
                    or []
                ),
                "tickets": lambda: (
                    client.table("booking_tickets")
                    .select("*")
                    .in_("booking_id", booking_ids)
                    .execute()
                    .data
                    or []
                ),
                "history": lambda: (
                    client.table("booking_status_history")
                    .select("*")
                    .in_("booking_id", booking_ids)
                    .order("created_at", desc=True)
                    .execute()
                    .data
                    or []
                ),
            }
        )

        prof_map = {str(p["id"]): dict(p) for p in fetched["profiles"]}
        biz_map = {str(b["id"]): dict(b) for b in fetched["businesses"]}
        svc_map = {str(s["id"]): dict(s) for s in fetched["services"]}

        svc_img_map: dict[str, str] = {}
        dist_map: dict[str, str] = {}
        email_sent_bookings: set[str] = set()
        try:
            img_rows = (
                client.table("service_images")
                .select("service_id, secure_url, is_primary, sort_order")
                .in_("service_id", service_ids)
                .eq("is_active", True)
                .order("is_primary", desc=True)
                .order("sort_order")
                .execute()
                .data
                or []
            )
            for im in img_rows:
                sid = str(im.get("service_id") or "")
                if sid and sid not in svc_img_map and im.get("secure_url"):
                    svc_img_map[sid] = str(im["secure_url"])

            dist_ids = sorted(
                {str(s["district_id"]) for s in fetched["services"] if s.get("district_id")}
            )
            if dist_ids:
                d_rows = (
                    client.table("districts")
                    .select("id, name")
                    .in_("id", dist_ids)
                    .execute()
                    .data
                    or []
                )
                dist_map = {str(d["id"]): str(d["name"]) for d in d_rows if d.get("name")}

            idem_keys = [f"bk_confirmed_{bid}" for bid in booking_ids]
            el_rows = (
                client.table("email_logs")
                .select("idempotency_key, status")
                .in_("idempotency_key", idem_keys)
                .execute()
                .data
                or []
            )
            for el in el_rows:
                if str(el.get("status") or "").lower() in ("sent", "delivered"):
                    key = str(el.get("idempotency_key") or "")
                    if key.startswith("bk_confirmed_"):
                        email_sent_bookings.add(key.removeprefix("bk_confirmed_"))
        except Exception:
            pass

        pay_map: dict[str, list[dict[str, Any]]] = {}
        for p in fetched["payments"]:
            pay_map.setdefault(str(p["booking_id"]), []).append(dict(p))

        ref_map: dict[str, list[dict[str, Any]]] = {}
        for r in fetched["refunds"]:
            ref_map.setdefault(str(r["booking_id"]), []).append(dict(r))

        ticket_map = {str(t["booking_id"]): dict(t) for t in fetched["tickets"]}

        hist_map: dict[str, list[dict[str, Any]]] = {}
        for h in fetched["history"]:
            hist_map.setdefault(str(h["booking_id"]), []).append(dict(h))

        out: list[dict[str, Any]] = []
        for b in bookings:
            bid = str(b["id"])
            prof = prof_map.get(str(b["tourist_user_id"]), {})
            biz = biz_map.get(str(b["business_id"]), {})
            svc = svc_map.get(str(b["service_id"]), {})
            loc_parts = [
                str(svc["locality"]).strip() if svc.get("locality") else "",
                dist_map.get(str(svc.get("district_id") or ""), ""),
            ]
            dest_label = ", ".join([p for p in loc_parts if p]) or None
            out.append(
                {
                    **b,
                    "tourist_name": prof.get("full_name"),
                    "tourist_email": prof.get("email"),
                    "tourist_phone": prof.get("phone"),
                    "business_name": biz.get("business_name"),
                    "service_title": svc.get("title"),
                    "service_slug": svc.get("slug"),
                    "service_image_url": svc_img_map.get(str(b["service_id"])),
                    "destination_label": dest_label,
                    "confirmation_email_sent": bid in email_sent_bookings,
                    "payments": pay_map.get(bid, []),
                    "refunds": ref_map.get(bid, []),
                    "ticket": ticket_map.get(bid),
                    "history": hist_map.get(bid, []),
                }
            )
        return out

    # -----------------------------------------------------------------------
    # Payments, Attempts, Webhook Events, Refunds
    # -----------------------------------------------------------------------

    def get_payments_for_booking(self, booking_id: str) -> list[dict[str, Any]]:
        rows = (
            self._service()
            .table("payments")
            .select("*")
            .eq("booking_id", booking_id)
            .order("created_at", desc=True)
            .execute()
            .data
            or []
        )
        return [dict(r) for r in rows]

    def get_payment_by_order_id(self, order_id: str) -> dict[str, Any] | None:
        rows = (
            self._service()
            .table("payments")
            .select("*")
            .eq("provider_order_id", order_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        return dict(rows[0]) if rows else None

    def count_payment_attempts(self, booking_id: str) -> int:
        res = (
            self._service()
            .table("payment_attempts")
            .select("id", count="exact")
            .eq("booking_id", booking_id)
            .execute()
        )
        return int(res.count or len(res.data or []))

    def create_payment_and_attempt(
        self,
        *,
        payment_row: dict[str, Any],
        attempt_row: dict[str, Any],
    ) -> dict[str, Any]:
        client = self._service()
        res = client.table("payments").insert(payment_row).execute()
        rows = res.data or []
        if not rows:
            raise RuntimeError("Payment creation failed.")
        payment = dict(rows[0])
        attempt_row["payment_id"] = payment["id"]
        client.table("payment_attempts").insert(attempt_row).execute()
        return payment

    def update_payment_and_attempt(
        self,
        *,
        payment_id: str,
        order_id: str,
        payment_updates: dict[str, Any],
        attempt_updates: dict[str, Any],
    ) -> dict[str, Any]:
        client = self._service()
        res = client.table("payments").update(payment_updates).eq("id", payment_id).execute()
        client.table("payment_attempts").update(attempt_updates).eq(
            "provider_order_id", order_id
        ).execute()
        rows = res.data or []
        return dict(rows[0]) if rows else {}

    def list_pending_payments(self, limit: int = 30) -> list[dict[str, Any]]:
        rows = (
            self._service()
            .table("payments")
            .select("*")
            .in_("status", ["created", "pending", "authorized"])
            .order("created_at", desc=True)
            .limit(limit)
            .execute()
            .data
            or []
        )
        return [dict(r) for r in rows]

    def record_payment_event_if_new(self, event_row: dict[str, Any]) -> bool:
        client = self._service()
        existing = (
            client.table("payment_events")
            .select("id")
            .eq("event_id", event_row["event_id"])
            .limit(1)
            .execute()
            .data
            or []
        )
        if existing:
            return False
        client.table("payment_events").insert(event_row).execute()
        return True

    def mark_payment_event_processed(
        self, *, event_id: str, status_val: str, error_message: str | None = None
    ) -> None:
        (
            self._service()
            .table("payment_events")
            .update(
                {
                    "processing_status": status_val,
                    "processed_at": datetime.now(timezone.utc).isoformat(),
                    "error_message": error_message,
                }
            )
            .eq("event_id", event_id)
            .execute()
        )

    def get_refunds_for_booking(self, booking_id: str) -> list[dict[str, Any]]:
        rows = (
            self._service()
            .table("refunds")
            .select("*")
            .eq("booking_id", booking_id)
            .order("created_at", desc=True)
            .execute()
            .data
            or []
        )
        return [dict(r) for r in rows]

    def insert_refund(self, row: dict[str, Any]) -> dict[str, Any]:
        res = self._service().table("refunds").insert(row).execute()
        rows = res.data or []
        return dict(rows[0]) if rows else {}

    def update_refund(self, refund_id: str, updates: dict[str, Any]) -> dict[str, Any]:
        res = self._service().table("refunds").update(updates).eq("id", refund_id).execute()
        rows = res.data or []
        return dict(rows[0]) if rows else {}

    # -----------------------------------------------------------------------
    # QR Tickets, Commission Records, Ledger & Simulated Settlements
    # -----------------------------------------------------------------------

    def get_ticket_by_booking(self, booking_id: str) -> dict[str, Any] | None:
        rows = (
            self._service()
            .table("booking_tickets")
            .select("*")
            .eq("booking_id", booking_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        return dict(rows[0]) if rows else None

    def get_ticket_by_token(self, token: str) -> dict[str, Any] | None:
        rows = (
            self._service()
            .table("booking_tickets")
            .select("*")
            .eq("verification_token", token.strip())
            .limit(1)
            .execute()
            .data
            or []
        )
        return dict(rows[0]) if rows else None

    def upsert_ticket(self, ticket_row: dict[str, Any]) -> dict[str, Any]:
        res = (
            self._service()
            .table("booking_tickets")
            .upsert(ticket_row, on_conflict="booking_id")
            .execute()
        )
        rows = res.data or []
        return dict(rows[0]) if rows else {}

    def update_ticket(self, ticket_id: str, updates: dict[str, Any]) -> dict[str, Any]:
        res = self._service().table("booking_tickets").update(updates).eq("id", ticket_id).execute()
        rows = res.data or []
        return dict(rows[0]) if rows else {}

    def upsert_commission_record(self, row: dict[str, Any]) -> dict[str, Any]:
        res = (
            self._service()
            .table("commission_records")
            .upsert(row, on_conflict="booking_id")
            .execute()
        )
        rows = res.data or []
        return dict(rows[0]) if rows else {}

    def update_commission_record(self, booking_id: str, updates: dict[str, Any]) -> None:
        self._service().table("commission_records").update(updates).eq("booking_id", booking_id).execute()

    def append_ledger_entries(self, entries: list[dict[str, Any]]) -> None:
        if not entries:
            return
        self._service().table("financial_ledger").insert(entries).execute()

    def upsert_simulated_settlement(self, row: dict[str, Any]) -> dict[str, Any]:
        res = (
            self._service()
            .table("simulated_settlements")
            .upsert(row, on_conflict="booking_id")
            .execute()
        )
        rows = res.data or []
        return dict(rows[0]) if rows else {}

    def get_settlement_by_id(self, settlement_id: str) -> dict[str, Any] | None:
        rows = (
            self._service()
            .table("simulated_settlements")
            .select("*")
            .eq("id", settlement_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        return dict(rows[0]) if rows else None

    def get_settlement_by_booking(self, booking_id: str) -> dict[str, Any] | None:
        rows = (
            self._service()
            .table("simulated_settlements")
            .select("*")
            .eq("booking_id", booking_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        return dict(rows[0]) if rows else None

    def update_settlement(self, settlement_id: str, updates: dict[str, Any]) -> dict[str, Any]:
        res = (
            self._service()
            .table("simulated_settlements")
            .update(updates)
            .eq("id", settlement_id)
            .execute()
        )
        rows = res.data or []
        return dict(rows[0]) if rows else {}

    def record_financial_audit(
        self,
        *,
        actor_user_id: str | None,
        actor_role: str | None,
        action: str,
        resource_type: str,
        resource_id: str | None = None,
        booking_id: str | None = None,
        amount_paise: int | None = None,
        metadata: dict[str, Any] | None = None,
        request_id: str | None = None,
    ) -> None:
        try:
            self._service().table("financial_audit_logs").insert(
                {
                    "actor_user_id": actor_user_id,
                    "actor_role": actor_role,
                    "action": action,
                    "resource_type": resource_type,
                    "resource_id": resource_id,
                    "booking_id": booking_id,
                    "amount_paise": amount_paise,
                    "metadata": metadata or {},
                    "request_id": request_id,
                }
            ).execute()
        except Exception:
            logger.warning("Financial audit log insert skipped for action=%s", action)

    # -----------------------------------------------------------------------
    # Owner Earnings & Admin Finance Queries
    # -----------------------------------------------------------------------

    def get_owner_finance_data(self, business_ids: list[str]) -> dict[str, Any]:
        if not business_ids:
            return {"settlements": [], "ledger": [], "bookings": [], "businesses": {}}
        client = self._service()
        fetched = _run_parallel(
            {
                "settlements": lambda: (
                    client.table("simulated_settlements")
                    .select("*")
                    .in_("business_id", business_ids)
                    .order("created_at", desc=True)
                    .execute()
                    .data
                    or []
                ),
                "ledger": lambda: (
                    client.table("financial_ledger")
                    .select("*")
                    .in_("business_id", business_ids)
                    .order("created_at", desc=True)
                    .limit(120)
                    .execute()
                    .data
                    or []
                ),
                "bookings": lambda: (
                    client.table("bookings")
                    .select("id, booking_ref")
                    .in_("business_id", business_ids)
                    .execute()
                    .data
                    or []
                ),
                "businesses": lambda: (
                    client.table("businesses")
                    .select("id, business_name")
                    .in_("id", business_ids)
                    .execute()
                    .data
                    or []
                ),
            }
        )
        return {
            "settlements": [dict(r) for r in fetched["settlements"]],
            "ledger": [dict(r) for r in fetched["ledger"]],
            "bookings": {str(b["id"]): str(b["booking_ref"]) for b in fetched["bookings"]},
            "businesses": {str(b["id"]): str(b["business_name"]) for b in fetched["businesses"]},
        }

    def list_commission_settings(self) -> list[dict[str, Any]]:
        client = self._service()
        fetched = _run_parallel(
            {
                "settings": lambda: (
                    client.table("commission_settings")
                    .select("*")
                    .eq("is_active", True)
                    .order("scope_type")
                    .execute()
                    .data
                    or []
                ),
                "categories": lambda: (
                    client.table("business_categories").select("id, name").execute().data or []
                ),
                "businesses": lambda: (
                    client.table("businesses").select("id, business_name").execute().data or []
                ),
            }
        )
        cat_map = {str(c["id"]): str(c["name"]) for c in fetched["categories"]}
        biz_map = {str(b["id"]): str(b["business_name"]) for b in fetched["businesses"]}
        return [
            {
                **r,
                "category_name": cat_map.get(str(r.get("category_id") or "")),
                "business_name": biz_map.get(str(r.get("business_id") or "")),
            }
            for r in fetched["settings"]
        ]

    def upsert_commission_setting(
        self,
        *,
        scope_type: str,
        category_id: str | None,
        business_id: str | None,
        commission_bps: int,
        updated_by: str,
        notes: str | None,
    ) -> dict[str, Any]:
        client = self._service()
        deactivate = (
            client.table("commission_settings")
            .update({"is_active": False})
            .eq("scope_type", scope_type)
            .eq("is_active", True)
        )
        if scope_type == "category" and category_id:
            deactivate = deactivate.eq("category_id", category_id)
        elif scope_type == "business" and business_id:
            deactivate = deactivate.eq("business_id", business_id)
        deactivate.execute()

        res = (
            client.table("commission_settings")
            .insert(
                {
                    "scope_type": scope_type,
                    "category_id": category_id if scope_type == "category" else None,
                    "business_id": business_id if scope_type == "business" else None,
                    "commission_bps": commission_bps,
                    "updated_by": updated_by,
                    "notes": notes,
                    "is_active": True,
                }
            )
            .execute()
        )
        rows = res.data or []
        return dict(rows[0]) if rows else {}

    def get_admin_finance_snapshot(self) -> dict[str, Any]:
        client = self._service()
        return _run_parallel(
            {
                "bookings": lambda: (
                    client.table("bookings")
                    .select(
                        "id, booking_ref, business_id, status, total_paise, platform_commission_paise, "
                        "business_earnings_paise, payment_status_snapshot, refund_status_snapshot, created_at"
                    )
                    .order("created_at", desc=True)
                    .limit(500)
                    .execute()
                    .data
                    or []
                ),
                "payments": lambda: (
                    client.table("payments")
                    .select("*")
                    .order("created_at", desc=True)
                    .limit(200)
                    .execute()
                    .data
                    or []
                ),
                "refunds": lambda: (
                    client.table("refunds")
                    .select("*")
                    .order("created_at", desc=True)
                    .limit(200)
                    .execute()
                    .data
                    or []
                ),
                "settlements": lambda: (
                    client.table("simulated_settlements")
                    .select("*")
                    .order("created_at", desc=True)
                    .limit(200)
                    .execute()
                    .data
                    or []
                ),
                "businesses": lambda: (
                    client.table("businesses").select("id, business_name").execute().data or []
                ),
                "audit_logs": lambda: (
                    client.table("financial_audit_logs")
                    .select("*")
                    .order("created_at", desc=True)
                    .limit(100)
                    .execute()
                    .data
                    or []
                ),
            }
        )
