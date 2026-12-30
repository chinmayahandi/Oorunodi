"""Application service for Phase 7 Bookings, Cashfree Sandbox Payments, Commission, Settlements & QR."""

import csv
from datetime import date, datetime, timedelta, timezone
import hashlib
import io
import logging
import math
from typing import Any

from fastapi import BackgroundTasks, status

from app.core.config import Settings, get_settings
from app.core.exceptions import AppException
from app.core.permissions import AuthenticatedUser
from app.integrations.cashfree_client import (
    CashfreeClient,
    SimulatedSettlementProvider,
    rupees_to_paise,
)
from app.repositories.audit_repository import AuditRepository
from app.repositories.booking_repository import BookingRepository
from app.repositories.dashboard_repository import DashboardRepository
from app.schemas.booking import (
    AdminFinanceOverviewResponse,
    AdminRefundRequest,
    BookingCreateRequest,
    BookingDetailOut,
    BookingPaymentSummaryOut,
    BookingQuoteRequest,
    BookingQuoteResponse,
    BookingRefundOut,
    BookingStatusHistoryOut,
    BookingTicketOut,
    CancelBookingRequest,
    CashfreeOrderCreateResponse,
    CommissionSettingOut,
    CommissionSettingUpsertRequest,
    FinancialLedgerEntryOut,
    OwnerAvailabilityOverviewResponse,
    OwnerEarningsSummaryResponse,
    OwnerServiceCalendarItemOut,
    PaginatedBookingListResponse,
    QrVerifyRequest,
    ServiceAvailabilityCalendarResponse,
    ServiceDateAvailabilityOut,
    ServiceSlotAvailabilityOut,
    SimulatedSettlementActionRequest,
    SimulatedSettlementOut,
    validate_category_booking_payload,
)
from app.services.email_service import EmailService
from app.services.email_templates import render_notification_email
from app.utils.voucher_qr import (
    format_inr,
    generate_qr_token_pair,
    render_booking_voucher_pdf,
    render_financial_report_pdf,
    render_payment_receipt_pdf,
    render_qr_svg,
    verify_qr_token_signature,
)

logger = logging.getLogger("oorunodi.services.booking")
IST = timezone(timedelta(hours=5, minutes=30), name="Asia/Kolkata")


def _csv_safe(value: Any) -> str:
    text = "" if value is None else str(value)
    if text and text[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{text}"
    return text


def _parse_dt(raw: Any) -> datetime | None:
    if isinstance(raw, datetime):
        return raw if raw.tzinfo else raw.replace(tzinfo=timezone.utc)
    if not raw:
        return None
    try:
        dt = datetime.fromisoformat(str(raw).replace("Z", "+00:00"))
        return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def _parse_date(raw: Any) -> date | None:
    if isinstance(raw, date) and not isinstance(raw, datetime):
        return raw
    if not raw:
        return None
    try:
        return date.fromisoformat(str(raw)[:10])
    except ValueError:
        return None


def _enumerate_service_dates(category_slug: str, start_date: date, end_date: date) -> list[date]:
    """Enumerate inventory dates (for accommodation, nights exclude check-out date)."""
    if category_slug == "accommodation":
        nights = max(1, (end_date - start_date).days)
        return [start_date + timedelta(days=i) for i in range(nights)]
    return [start_date]


def _default_cancellation_policy() -> dict[str, Any]:
    return {
        "policy_code": "STANDARD_48H",
        "hours_before_full_refund": 48,
        "partial_refund_percent": 50,
        "description": (
            "100% refund when cancelled at least 48 hours before service start or when "
            "rejected/cancelled by the partner. 50% refund within 48 hours prior to start."
        ),
    }


class BookingService:
    """Orchestrates end-to-end bookings, Cashfree payments, ledger, settlements, refunds & QR."""

    def __init__(
        self,
        *,
        booking_repo: BookingRepository | None = None,
        cashfree_client: CashfreeClient | None = None,
        settlement_provider: SimulatedSettlementProvider | None = None,
        dashboard_repo: DashboardRepository | None = None,
        email_service: EmailService | None = None,
        audit_repo: AuditRepository | None = None,
        settings: Settings | None = None,
    ) -> None:
        self._settings = settings or get_settings()
        self.repo = booking_repo or BookingRepository()
        self.cashfree = cashfree_client or CashfreeClient(self._settings)
        self.settlement_provider = settlement_provider or SimulatedSettlementProvider()
        self.dash_repo = dashboard_repo or DashboardRepository()
        self.email_service = email_service or EmailService(settings=self._settings)
        self.audit_repo = audit_repo or AuditRepository()

    def _qr_signing_secret(self) -> str:
        if self._settings.CASHFREE_SECRET_KEY:
            return self._settings.CASHFREE_SECRET_KEY.get_secret_value()
        if self._settings.SUPABASE_JWT_SECRET:
            return self._settings.SUPABASE_JWT_SECRET.get_secret_value()
        if self._settings.SUPABASE_SERVICE_ROLE_KEY:
            return self._settings.SUPABASE_SERVICE_ROLE_KEY.get_secret_value()
        return "oorunodi-sandbox-qr-signing-fallback"

    def _dispatch_email_bg(
        self,
        *,
        background_tasks: BackgroundTasks | None,
        category: str,
        template_identifier: str,
        recipient_email: str | None,
        recipient_name: str | None,
        title: str,
        body: str,
        cta_label: str,
        cta_path: str,
        idempotency_key: str,
    ) -> None:
        if not recipient_email or not self._settings.resend_configured:
            return
        app_base = self._settings.APP_PUBLIC_URL.rstrip("/")
        rendered = render_notification_email(
            settings=self._settings,
            subject=f"[Test Mode] {title}",
            category_badge="TEST MODE · BOOKINGS",
            heading=title,
            recipient_name=recipient_name or "Traveler",
            lead_message=body,
            cta_label=cta_label,
            cta_url=f"{app_base}{cta_path}",
            security_note="Issued in Cashfree Sandbox TEST MODE on oorunodi.online.",
        )

        def _send() -> None:
            try:
                self.email_service.send_email(
                    category=category,  # type: ignore[arg-type]
                    template_identifier=template_identifier,
                    recipient_email=recipient_email,
                    subject=rendered.subject,
                    html_body=rendered.html,
                    text_body=rendered.text,
                    idempotency_key=idempotency_key,
                )
            except Exception as exc:
                logger.warning("Booking email delivery failed cleanly (%s).", type(exc).__name__)

        if background_tasks is not None:
            background_tasks.add_task(_send)
        else:
            _send()

    def _notify_user(
        self,
        *,
        user_id: str,
        notification_type: str,
        title: str,
        body: str,
        metadata: dict[str, Any] | None = None,
    ) -> None:
        try:
            self.dash_repo.create_notification(
                user_id=user_id,
                notification_type=notification_type,
                title=title,
                body=body,
                metadata=metadata,
            )
        except Exception:
            logger.warning("Notification persistence skipped for type=%s", notification_type)

    def _to_booking_out(self, row: dict[str, Any]) -> BookingDetailOut:
        ticket_raw = row.get("ticket")
        ticket_out: BookingTicketOut | None = None
        if isinstance(ticket_raw, dict):
            token = ticket_raw.get("verification_token")
            qr_svg = render_qr_svg(str(token)) if token and ticket_raw.get("status") in ("issued", "checked_in") else None
            ticket_out = BookingTicketOut(
                id=str(ticket_raw["id"]),
                ticket_code=str(ticket_raw["ticket_code"]),
                verification_token=token,
                status=str(ticket_raw["status"]),
                issued_at=ticket_raw["issued_at"],
                used_at=ticket_raw.get("used_at"),
                verification_mode=ticket_raw.get("verification_mode"),
                qr_svg=qr_svg,
                is_test_mode=bool(ticket_raw.get("is_test_mode", True)),
            )

        return BookingDetailOut(
            id=str(row["id"]),
            booking_ref=str(row["booking_ref"]),
            tourist_user_id=str(row["tourist_user_id"]),
            tourist_name=row.get("tourist_name"),
            tourist_email=row.get("tourist_email"),
            tourist_phone=row.get("tourist_phone"),
            business_id=str(row["business_id"]),
            business_name=row.get("business_name"),
            service_id=str(row["service_id"]),
            service_title=row.get("service_title"),
            service_slug=row.get("service_slug"),
            service_image_url=row.get("service_image_url"),
            destination_label=row.get("destination_label"),
            category_slug=row.get("category_slug"),
            confirmation_email_sent=bool(row.get("confirmation_email_sent", False)),
            status=str(row["status"]),
            currency=str(row.get("currency") or "INR"),
            quantity=int(row.get("quantity") or 1),
            guest_count=int(row.get("guest_count") or 1),
            service_start_date=row.get("service_start_date"),
            service_end_date=row.get("service_end_date"),
            service_time_slot=row.get("service_time_slot"),
            category_payload=dict(row.get("category_payload") or {}),
            subtotal_paise=int(row["subtotal_paise"]),
            discount_paise=int(row.get("discount_paise") or 0),
            tax_paise=int(row.get("tax_paise") or 0),
            gateway_fee_paise=int(row.get("gateway_fee_paise") or 0),
            total_paise=int(row["total_paise"]),
            platform_commission_bps=int(row.get("platform_commission_bps") or 1000),
            platform_commission_paise=int(row.get("platform_commission_paise") or 0),
            business_earnings_paise=int(row.get("business_earnings_paise") or 0),
            commission_source=str(row.get("commission_source") or "global"),
            payment_status_snapshot=str(row.get("payment_status_snapshot") or "unpaid"),
            refund_status_snapshot=str(row.get("refund_status_snapshot") or "none"),
            settlement_status_snapshot=str(row.get("settlement_status_snapshot") or "not_eligible"),
            cancellation_policy_snapshot=dict(row.get("cancellation_policy_snapshot") or {}),
            rejection_reason=row.get("rejection_reason"),
            cancellation_reason=row.get("cancellation_reason"),
            payment_expires_at=row.get("payment_expires_at"),
            approved_at=row.get("approved_at"),
            started_at=row.get("started_at"),
            completed_at=row.get("completed_at"),
            cancelled_at=row.get("cancelled_at"),
            expired_at=row.get("expired_at"),
            is_test_mode=bool(row.get("is_test_mode", True)),
            created_at=row["created_at"],
            updated_at=row["updated_at"],
            payments=[BookingPaymentSummaryOut(**p) for p in (row.get("payments") or [])],
            refunds=[BookingRefundOut(**r) for r in (row.get("refunds") or [])],
            ticket=ticket_out,
            history=[BookingStatusHistoryOut(**h) for h in (row.get("history") or [])],
        )

    def _hydrate_one(self, booking_row: dict[str, Any]) -> BookingDetailOut:
        hydrated = self.repo.hydrate_bookings([booking_row])
        return self._to_booking_out(hydrated[0])

    # -----------------------------------------------------------------------
    # Quote & Availability Calculator
    # -----------------------------------------------------------------------

    def _effective_default_capacity(self, ctx: dict[str, Any]) -> int:
        svc = ctx["service"]
        slug = str(svc["category_slug"])
        schedule = ctx.get("schedule") or {}
        cat_details = ctx.get("category_details") or {}
        base_cap = int(schedule.get("default_capacity") if schedule.get("default_capacity") is not None else 10)
        cap = max(0, base_cap)
        if slug == "accommodation" and cat_details.get("available_rooms") is not None:
            cap = min(cap, max(0, int(cat_details["available_rooms"])))
        elif slug == "handicrafts" and cat_details.get("available_quantity") is not None:
            cap = min(cap, max(0, int(cat_details["available_quantity"])))
        elif slug == "transportation" and cat_details.get("available_vehicles") is not None:
            cap = min(cap, max(0, int(cat_details["available_vehicles"])))
        elif slug == "local-food" and cat_details.get("seating_capacity") is not None:
            cap = min(cap, max(0, int(cat_details["seating_capacity"])))
        elif slug in ("cultural-activities", "adventure-tourism") and cat_details.get("participant_capacity") is not None:
            cap = min(cap, max(0, int(cat_details["participant_capacity"])))
        elif slug == "rural-tourism" and cat_details.get("visitor_capacity") is not None:
            cap = min(cap, max(0, int(cat_details["visitor_capacity"])))
        elif slug == "tourist-guides" and cat_details.get("max_group_size") is not None:
            cap = min(cap, max(0, int(cat_details["max_group_size"])))
        return cap

    def _resolve_date_pricing(
        self,
        chosen_pricing: dict[str, Any] | None,
        seasonal_pricing: list[dict[str, Any]],
        target_date: date,
    ) -> tuple[int | None, int | None, int, str | None]:
        if not chosen_pricing:
            return None, None, 0, None
        base_amount = int(chosen_pricing["base_amount_paise"])
        disc_raw = chosen_pricing.get("discounted_amount_paise")
        effective_unit = (
            int(disc_raw) if disc_raw is not None and int(disc_raw) < base_amount else base_amount
        )
        season_name: str | None = None
        for sp in sorted(seasonal_pricing, key=lambda r: int(r.get("priority") or 1)):
            if not sp.get("is_active", True):
                continue
            s_start = _parse_date(sp.get("start_date"))
            s_end = _parse_date(sp.get("end_date"))
            if s_start and s_end and s_start <= target_date <= s_end:
                sp_base = int(sp["price_paise"])
                sp_disc = sp.get("discounted_amount_paise")
                base_amount = sp_base
                effective_unit = (
                    int(sp_disc) if sp_disc is not None and int(sp_disc) < sp_base else sp_base
                )
                season_name = str(sp.get("season_name") or "") or None
                break
        discount_pct = (
            int(((base_amount - effective_unit) * 100) // base_amount)
            if base_amount > 0 and effective_unit < base_amount
            else 0
        )
        return base_amount, effective_unit, discount_pct, season_name

    def get_service_availability_calendar(
        self,
        service_id: str,
        *,
        days: int = 14,
        start_date: date | None = None,
        pricing_id: str | None = None,
    ) -> ServiceAvailabilityCalendarResponse:
        self.expire_overdue_bookings()
        ctx = self.repo.get_bookable_service_context(service_id)
        if not ctx:
            raise AppException(
                message="Service not found.",
                code="SERVICE_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        svc = ctx["service"]
        slug = str(svc["category_slug"])
        schedule = ctx.get("schedule") or {}
        default_cap = self._effective_default_capacity(ctx)
        temp_unavail = bool(schedule.get("is_temporarily_unavailable", False))
        allowed_weekdays = {
            int(d) for d in (schedule.get("available_weekdays") or [1, 2, 3, 4, 5, 6, 7])
        }
        raw_slots = list(schedule.get("time_slots") or [])
        pricing_rows = ctx.get("pricing") or []
        chosen_pricing = (
            next((p for p in pricing_rows if str(p["id"]) == pricing_id), None)
            if pricing_id
            else (pricing_rows[0] if pricing_rows else None)
        )
        seasonal_rows = ctx.get("seasonal_pricing") or []

        today_ist = datetime.now(IST).date()
        booking_window_days = 180
        window_end = today_ist + timedelta(days=booking_window_days)
        effective_start = start_date if (start_date and start_date >= today_ist) else today_ist
        date_list = [
            effective_start + timedelta(days=i)
            for i in range(days)
            if (effective_start + timedelta(days=i)) <= window_end
        ]

        date_rows = self.repo.get_date_availability_rows(service_id, date_list)
        slot_counts = (
            self.repo.get_held_slot_counts(service_id, date_list)
            if hasattr(self.repo, "get_held_slot_counts")
            else {}
        )

        out_days: list[ServiceDateAvailabilityOut] = []
        for d in date_list:
            d_iso = d.isoformat()
            row = date_rows.get(d_iso)
            is_blocked = bool(row.get("is_blocked")) if row else False
            weekday_ok = d.isoweekday() in allowed_weekdays
            total_cap = (
                min(int(row["total_capacity"]), default_cap)
                if row and default_cap > 0
                else (int(row["total_capacity"]) if row else default_cap)
            )
            reserved = int(row["reserved_capacity"]) if row else 0
            rem = 0 if (temp_unavail or is_blocked or not weekday_ok) else max(0, total_cap - reserved)
            base_p, eff_p, disc_pct, season_name = self._resolve_date_pricing(
                chosen_pricing, seasonal_rows, d
            )

            slots_out: list[ServiceSlotAvailabilityOut] = []
            for sl in raw_slots:
                label = str(sl.get("slot_label") or "")
                s_cap = int(sl.get("capacity") or total_cap)
                s_res = int(slot_counts.get((d_iso, label), 0))
                s_rem = 0 if rem == 0 else max(0, min(rem, s_cap - s_res))
                slots_out.append(
                    ServiceSlotAvailabilityOut(
                        slot_label=label,
                        start_time=str(sl.get("start_time") or ""),
                        end_time=str(sl.get("end_time") or ""),
                        capacity=s_cap,
                        reserved_count=s_res,
                        remaining_capacity=s_rem,
                    )
                )

            out_days.append(
                ServiceDateAvailabilityOut(
                    date=d,
                    weekday=d.strftime("%a"),
                    is_available=rem > 0 and (not slots_out or any(s.remaining_capacity > 0 for s in slots_out)),
                    is_blocked=is_blocked,
                    total_capacity=total_cap,
                    reserved_capacity=reserved,
                    remaining_capacity=rem,
                    unit_price_paise=eff_p,
                    base_price_paise=base_p,
                    discount_percent=disc_pct,
                    season_name=season_name,
                    slots=slots_out,
                )
            )

        return ServiceAvailabilityCalendarResponse(
            service_id=service_id,
            category_slug=slug,
            is_temporarily_unavailable=temp_unavail,
            unavailability_reason=schedule.get("unavailability_reason"),
            max_bookable_quantity=max(0, default_cap),
            start_date=date_list[0] if date_list else effective_start,
            end_date=date_list[-1] if date_list else effective_start,
            booking_window_days=booking_window_days,
            currency="INR",
            days=out_days,
        )

    def calculate_quote(
        self,
        payload: BookingQuoteRequest,
        *,
        require_available: bool = False,
    ) -> tuple[BookingQuoteResponse, dict[str, Any], date, date, str | None]:
        self.expire_overdue_bookings()
        ctx = self.repo.get_bookable_service_context(payload.service_id)
        if not ctx:
            raise AppException(
                message="Selected service was not found.",
                code="SERVICE_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )

        svc = ctx["service"]
        biz = ctx["business"]
        mapping = ctx["category_mapping"]

        if (
            svc.get("publication_status") != "published"
            or not svc.get("is_active", True)
            or biz.get("verification_status") != "approved"
            or biz.get("publication_status") != "published"
            or not mapping
            or mapping.get("verification_status") != "approved"
        ):
            raise AppException(
                message="This service is not currently eligible for bookings.",
                code="SERVICE_NOT_BOOKABLE",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        category_slug = str(svc["category_slug"])
        try:
            normalized_payload, start_date, end_date, units_qty, guest_count, time_slot = (
                validate_category_booking_payload(category_slug, payload.category_payload)
            )
        except Exception as exc:
            raise AppException(
                message=str(exc),
                code="INVALID_BOOKING_DETAILS",
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            ) from exc

        pricing_rows = ctx["pricing"]
        if not pricing_rows:
            raise AppException(
                message="This service does not have active pricing configured yet.",
                code="PRICING_UNAVAILABLE",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        chosen_pricing: dict[str, Any] | None = None
        if payload.pricing_id:
            chosen_pricing = next(
                (p for p in pricing_rows if str(p["id"]) == payload.pricing_id), None
            )
            if not chosen_pricing:
                raise AppException(
                    message="Selected pricing option is not active for this service.",
                    code="INVALID_PRICING_OPTION",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
        else:
            chosen_pricing = pricing_rows[0]

        unit_type = str(chosen_pricing["unit_type"])
        service_dates = _enumerate_service_dates(category_slug, start_date, end_date)
        multiplier = len(service_dates) if category_slug == "accommodation" else 1
        seasonal_rows = ctx.get("seasonal_pricing") or []
        nightly_breakdown: list[dict[str, Any]] = []

        if category_slug == "accommodation":
            gross_paise = 0
            subtotal_paise = 0
            for d in service_dates:
                d_base, d_eff, _, d_season = self._resolve_date_pricing(
                    chosen_pricing, seasonal_rows, d
                )
                assert d_base is not None and d_eff is not None
                gross_paise += d_base * units_qty
                subtotal_paise += d_eff * units_qty
                nightly_breakdown.append(
                    {
                        "date": d.isoformat(),
                        "unit_price_paise": d_eff,
                        "rooms_count": units_qty,
                        "line_total_paise": d_eff * units_qty,
                        "season_name": d_season,
                    }
                )
            effective_unit = (
                subtotal_paise // (units_qty * multiplier)
                if units_qty > 0 and multiplier > 0
                else int(chosen_pricing["base_amount_paise"])
            )
        else:
            d_base, d_eff, _, _ = self._resolve_date_pricing(
                chosen_pricing, seasonal_rows, start_date
            )
            assert d_base is not None and d_eff is not None
            base_amount = d_base
            effective_unit = d_eff
            chargeable_units = 1 if unit_type in ("per_group", "per_trip") else units_qty
            gross_paise = base_amount * chargeable_units
            subtotal_paise = effective_unit * chargeable_units

        discount_paise = max(0, gross_paise - subtotal_paise)
        tax_rate_bps = int(chosen_pricing.get("tax_rate_bps") or 0)
        tax_paise = (subtotal_paise * tax_rate_bps + 5000) // 10000
        total_paise = subtotal_paise + tax_paise

        # Availability & 8-Category Capacity Validation
        schedule = ctx["schedule"]
        cat_details = ctx.get("category_details") or {}
        default_cap = self._effective_default_capacity(ctx)
        is_available = True
        avail_msg = "Instant booking available. Inventory reserves on checkout."
        min_remaining = default_cap

        today_ist = datetime.now(IST).date()
        if category_slug != "handicrafts" and start_date < today_ist:
            is_available = False
            avail_msg = "Selected booking date is in the past."
        elif schedule and schedule.get("is_temporarily_unavailable"):
            is_available = False
            avail_msg = str(schedule.get("unavailability_reason") or "Temporarily paused by partner.")
        elif category_slug == "accommodation" and cat_details.get("max_guests") is not None:
            max_allowed = int(cat_details["max_guests"]) * units_qty
            if guest_count > max_allowed:
                is_available = False
                avail_msg = f"Selected rooms accommodate up to {max_allowed} guests total."
        elif category_slug == "transportation" and cat_details.get("passenger_capacity") is not None:
            max_pax = int(cat_details["passenger_capacity"])
            if guest_count > max_pax:
                is_available = False
                avail_msg = f"Selected vehicle accommodates up to {max_pax} passengers."

        if is_available:
            allowed_weekdays = set(
                int(d) for d in ((schedule or {}).get("available_weekdays") or [1, 2, 3, 4, 5, 6, 7])
            )
            date_rows = self.repo.get_date_availability_rows(payload.service_id, service_dates)
            raw_slots = list((schedule or {}).get("time_slots") or [])
            slot_counts = (
                self.repo.get_held_slot_counts(payload.service_id, service_dates)
                if raw_slots and time_slot and hasattr(self.repo, "get_held_slot_counts")
                else {}
            )

            matched_slot = (
                next((s for s in raw_slots if str(s.get("slot_label") or "") == time_slot), None)
                if raw_slots and time_slot
                else None
            )
            if (
                raw_slots
                and category_slug in ("tourist-guides", "cultural-activities", "adventure-tourism", "rural-tourism")
                and time_slot
                and not matched_slot
            ):
                is_available = False
                avail_msg = f"Selected session '{time_slot}' is not available in partner's schedule."
                min_remaining = 0

            if is_available:
                for d in service_dates:
                    if category_slug != "handicrafts" and d.isoweekday() not in allowed_weekdays:
                        is_available = False
                        avail_msg = f"Partner does not operate on {d.strftime('%A')} ({d.isoformat()})."
                        min_remaining = 0
                        break
                    row = date_rows.get(d.isoformat())
                    if row:
                        if row.get("is_blocked"):
                            is_available = False
                            avail_msg = f"Date {d.isoformat()} is blocked by the partner."
                            min_remaining = 0
                            break
                        cap_limit = (
                            min(int(row["total_capacity"]), default_cap)
                            if default_cap > 0
                            else int(row["total_capacity"])
                        )
                        rem = max(0, cap_limit - int(row["reserved_capacity"]))
                    else:
                        rem = max(0, default_cap)

                    if matched_slot and time_slot:
                        slot_cap = int(matched_slot.get("capacity") or rem)
                        slot_res = int(slot_counts.get((d.isoformat(), time_slot), 0))
                        rem = min(rem, max(0, slot_cap - slot_res))

                    min_remaining = min(min_remaining, rem)
                    if rem < units_qty:
                        is_available = False
                        avail_msg = (
                            f"Only {rem} unit(s) remaining on {d.isoformat()}"
                            f"{f' for {time_slot}' if matched_slot and time_slot else ''}."
                        )
                        break

        if require_available and not is_available:
            raise AppException(
                message=avail_msg,
                code="INSUFFICIENT_AVAILABILITY",
                status_code=status.HTTP_409_CONFLICT,
            )

        comm_source, comm_bps = self.repo.resolve_effective_commission_bps(
            business_id=str(biz["id"]),
            category_id=str(svc["category_id"]),
            default_percent=self._settings.PLATFORM_COMMISSION_PERCENT,
        )
        # Apply commission on subtotal (before separate taxes; fees/taxes kept separate)
        commission_paise = (subtotal_paise * comm_bps + 5000) // 10000
        business_earnings_paise = max(0, subtotal_paise - commission_paise)

        quote = BookingQuoteResponse(
            service_id=str(svc["id"]),
            business_id=str(biz["id"]),
            category_slug=category_slug,
            pricing_id=str(chosen_pricing["id"]),
            pricing_label=str(chosen_pricing["pricing_label"]),
            unit_type=unit_type,
            is_available=is_available,
            availability_message=avail_msg,
            remaining_capacity=max(0, min_remaining),
            nights_or_units=multiplier,
            quantity=units_qty,
            guest_count=guest_count,
            unit_amount_paise=effective_unit,
            subtotal_paise=subtotal_paise,
            discount_paise=discount_paise,
            tax_paise=tax_paise,
            total_paise=total_paise,
            platform_commission_bps=comm_bps,
            platform_commission_paise=commission_paise,
            business_earnings_paise=business_earnings_paise,
            commission_source=comm_source,  # type: ignore[arg-type]
            nightly_breakdown=nightly_breakdown,
            cancellation_policy=_default_cancellation_policy(),
            is_test_mode=True,
        )
        return quote, normalized_payload, start_date, end_date, time_slot

    # -----------------------------------------------------------------------
    # Tourist Create Booking Request
    # -----------------------------------------------------------------------

    def create_booking(
        self,
        *,
        tourist: AuthenticatedUser,
        payload: BookingCreateRequest,
        background_tasks: BackgroundTasks | None = None,
        request_id: str | None = None,
    ) -> BookingDetailOut:
        if payload.idempotency_key:
            existing = self.repo.find_booking_by_idempotency(
                tourist_user_id=tourist.user_id,
                idempotency_key=payload.idempotency_key,
            )
            if existing:
                return self._hydrate_one(existing)

        quote, normalized_payload, start_date, end_date, time_slot = self.calculate_quote(
            BookingQuoteRequest(
                service_id=payload.service_id,
                pricing_id=payload.pricing_id,
                category_payload=payload.category_payload,
            ),
            require_available=True,
        )

        ctx = self.repo.get_bookable_service_context(payload.service_id)
        assert ctx is not None
        svc = ctx["service"]
        biz = ctx["business"]

        booking_ref = self.repo.next_booking_ref()
        expires_at = datetime.now(timezone.utc) + timedelta(
            minutes=self._settings.BOOKING_PAYMENT_HOLD_MINUTES
        )
        booking_row = {
            "booking_ref": booking_ref,
            "tourist_user_id": tourist.user_id,
            "business_id": quote.business_id,
            "service_id": quote.service_id,
            "category_slug": quote.category_slug,
            "pricing_id": quote.pricing_id,
            "status": "awaiting_payment",
            "payment_expires_at": expires_at.isoformat(),
            "currency": "INR",
            "subtotal_paise": quote.subtotal_paise,
            "discount_paise": quote.discount_paise,
            "tax_paise": quote.tax_paise,
            "gateway_fee_paise": 0,
            "total_paise": quote.total_paise,
            "platform_commission_bps": quote.platform_commission_bps,
            "platform_commission_paise": quote.platform_commission_paise,
            "business_earnings_paise": quote.business_earnings_paise,
            "commission_source": quote.commission_source,
            "category_payload": normalized_payload,
            "service_start_date": start_date.isoformat(),
            "service_end_date": end_date.isoformat(),
            "service_time_slot": time_slot,
            "quantity": quote.quantity,
            "guest_count": quote.guest_count,
            "cancellation_policy_snapshot": quote.cancellation_policy,
            "payment_status_snapshot": "unpaid",
            "refund_status_snapshot": "none",
            "settlement_status_snapshot": "not_eligible",
            "is_test_mode": True,
            "idempotency_key": payload.idempotency_key,
        }
        item_qty = quote.quantity * quote.nights_or_units if quote.unit_type not in ("per_group", "per_trip") else 1
        item_row = {
            "pricing_id": quote.pricing_id,
            "item_label": f"{svc['title']} — {quote.pricing_label}",
            "quantity": item_qty,
            "unit_amount_paise": quote.unit_amount_paise,
            "line_total_paise": quote.subtotal_paise,
        }
        created = self.repo.insert_booking(
            booking_row=booking_row,
            item_row=item_row,
            actor_user_id=tourist.user_id,
        )

        # Atomically reserve inventory during checkout hold (no manual partner approval required)
        dates = _enumerate_service_dates(quote.category_slug, start_date, end_date)
        try:
            self.repo.reserve_booking_dates(
                booking_id=str(created["id"]),
                service_id=quote.service_id,
                dates=dates,
                quantity=quote.quantity,
                expires_at=expires_at,
                time_slot=time_slot,
            )
        except Exception as exc:
            self.repo.update_booking_fields(
                str(created["id"]),
                {
                    "status": "cancelled",
                    "cancelled_at": datetime.now(timezone.utc).isoformat(),
                    "cancellation_reason": "Inventory exhausted during concurrent checkout.",
                },
            )
            raise AppException(
                message=f"Selected availability is no longer sufficient: {exc}",
                code="INSUFFICIENT_AVAILABILITY",
                status_code=status.HTTP_409_CONFLICT,
            ) from exc

        self.repo.record_financial_audit(
            actor_user_id=tourist.user_id,
            actor_role="tourist",
            action="instant_booking_inventory_reserved",
            resource_type="booking",
            resource_id=str(created["id"]),
            booking_id=str(created["id"]),
            amount_paise=quote.total_paise,
            metadata={
                "booking_ref": booking_ref,
                "category": quote.category_slug,
                "payment_expires_at": expires_at.isoformat(),
            },
            request_id=request_id,
        )
        return self._hydrate_one(created)

    # -----------------------------------------------------------------------
    # Expiry Sweep (Safe: Never expires a booking that already paid)
    # -----------------------------------------------------------------------

    def _expire_booking_if_needed(self, booking: dict[str, Any]) -> dict[str, Any]:
        if str(booking.get("status")) != "awaiting_payment":
            return booking
        exp = _parse_dt(booking.get("payment_expires_at"))
        if not exp or exp > datetime.now(timezone.utc):
            return booking

        bid = str(booking["id"])
        # Confirm no captured or verified successful payment exists
        payments = self.repo.get_payments_for_booking(bid)
        for p in payments:
            if p.get("status") == "captured":
                return booking
            if p.get("provider_order_id") and self.cashfree.is_configured:
                try:
                    cf_payments = self.cashfree.get_order_payments(str(p["provider_order_id"]))
                    if any(str(cp.get("payment_status", "")).upper() == "SUCCESS" for cp in cf_payments):
                        return booking
                except Exception:
                    pass

        now_iso = datetime.now(timezone.utc).isoformat()
        self.repo.release_booking_reservations(
            booking_id=bid,
            target_status="expired",
            reason="Payment window expired cleanly.",
        )
        updated = self.repo.update_booking_fields(
            bid,
            {
                "status": "payment_expired",
                "payment_status_snapshot": "expired",
                "expired_at": now_iso,
            },
        )
        self.repo.insert_status_history(
            booking_id=bid,
            from_status="awaiting_payment",
            to_status="payment_expired",
            changed_by=None,
            reason="Payment deadline expired; held inventory released.",
        )
        self._notify_user(
            user_id=str(booking["tourist_user_id"]),
            notification_type="booking_payment_expired",
            title=f"Payment Deadline Expired ({booking['booking_ref']})",
            body="Your payment hold expired and reserved slots were released. Submit a new booking request anytime.",
            metadata={"booking_id": bid},
        )
        return updated

    def expire_overdue_bookings(self) -> int:
        now_iso = datetime.now(timezone.utc).isoformat()
        ids = self.repo.find_overdue_unpaid_booking_ids(now_iso)
        expired_cnt = 0
        for bid in ids:
            row = self.repo.get_booking_raw(bid)
            if row:
                after = self._expire_booking_if_needed(row)
                if after.get("status") == "payment_expired":
                    expired_cnt += 1
        return expired_cnt

    # -----------------------------------------------------------------------
    # Queries for Tourist, Business Owner, Admin
    # -----------------------------------------------------------------------

    def list_tourist_bookings(
        self,
        *,
        tourist_user_id: str,
        status_filter: str | None = None,
        page: int = 1,
        page_size: int = 15,
    ) -> PaginatedBookingListResponse:
        rows = self.repo.list_bookings_raw(tourist_user_id=tourist_user_id)
        rows = [self._expire_booking_if_needed(r) for r in rows]
        return self._paginate_and_hydrate(rows=rows, status_filter=status_filter, page=page, page_size=page_size)

    def get_tourist_booking_detail(self, *, tourist_user_id: str, booking_id: str) -> BookingDetailOut:
        row = self.repo.get_booking_raw(booking_id)
        if not row or str(row["tourist_user_id"]) != tourist_user_id:
            raise AppException(
                message="Booking not found.",
                code="BOOKING_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        row = self._expire_booking_if_needed(row)
        return self._hydrate_one(row)

    def list_owner_bookings(
        self,
        *,
        owner_user_id: str,
        business_id: str | None = None,
        status_filter: str | None = None,
        page: int = 1,
        page_size: int = 15,
    ) -> PaginatedBookingListResponse:
        owned_ids = self.repo.list_owned_business_ids(owner_user_id)
        if business_id:
            if business_id not in owned_ids:
                raise AppException(
                    message="You do not own the requested business.",
                    code="FORBIDDEN_BUSINESS_ACCESS",
                    status_code=status.HTTP_403_FORBIDDEN,
                )
            target_ids = [business_id]
        else:
            target_ids = owned_ids
        rows = self.repo.list_bookings_raw(business_ids=target_ids)
        rows = [self._expire_booking_if_needed(r) for r in rows]
        return self._paginate_and_hydrate(rows=rows, status_filter=status_filter, page=page, page_size=page_size)

    def _paginate_and_hydrate(
        self,
        *,
        rows: list[dict[str, Any]],
        status_filter: str | None,
        page: int,
        page_size: int,
    ) -> PaginatedBookingListResponse:
        status_counts: dict[str, int] = {}
        for r in rows:
            st = str(r["status"])
            status_counts[st] = status_counts.get(st, 0) + 1

        filtered = rows
        if status_filter and status_filter != "all":
            filtered = [r for r in rows if str(r["status"]) == status_filter]

        total = len(filtered)
        total_pages = max(1, math.ceil(total / page_size))
        start = (page - 1) * page_size
        hydrated = self.repo.hydrate_bookings(filtered[start : start + page_size])
        return PaginatedBookingListResponse(
            items=[self._to_booking_out(r) for r in hydrated],
            total=total,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
            status_counts=status_counts,
        )

    # -----------------------------------------------------------------------
    # Business Owner Booking Calendar & Remaining Availability
    # -----------------------------------------------------------------------

    def get_owner_availability_overview(
        self, *, owner_user_id: str, business_id: str | None = None
    ) -> OwnerAvailabilityOverviewResponse:
        self.expire_overdue_bookings()
        owned_ids = self.repo.list_owned_business_ids(owner_user_id)
        if business_id:
            if business_id not in owned_ids:
                raise AppException(
                    message="You do not own this business.",
                    code="FORBIDDEN_BUSINESS_ACCESS",
                    status_code=status.HTTP_403_FORBIDDEN,
                )
            target_ids = [business_id]
        else:
            target_ids = owned_ids

        raw = self.repo.get_owner_published_services_calendar_source(target_ids)
        today_ist = datetime.now(IST).date()
        days_range = [today_ist + timedelta(days=i) for i in range(10)]
        out_services: list[OwnerServiceCalendarItemOut] = []

        avail_by_svc_date: dict[tuple[str, str], dict[str, Any]] = {
            (str(a["service_id"]), str(a["available_date"])): a for a in raw["availability"]
        }
        conf_counts: dict[tuple[str, str], int] = {}
        for bk in raw["confirmed_bookings"]:
            sid = str(bk["service_id"])
            sd = _parse_date(bk.get("service_start_date"))
            ed = _parse_date(bk.get("service_end_date")) or sd
            if sd and ed:
                cur = sd
                while cur <= ed and (cur - sd).days <= 30:
                    conf_counts[(sid, cur.isoformat())] = conf_counts.get((sid, cur.isoformat()), 0) + 1
                    cur += timedelta(days=1)

        for svc in raw["services"]:
            sid = str(svc["id"])
            bid = str(svc["business_id"])
            sched = raw["schedules"].get(sid, {})
            default_cap = int(sched.get("default_capacity") if sched.get("default_capacity") is not None else 10)
            allowed_wd = {int(w) for w in (sched.get("available_weekdays") or [1, 2, 3, 4, 5, 6, 7])}
            temp_unavail = bool(sched.get("is_temporarily_unavailable", False))

            days_out: list[ServiceDateAvailabilityOut] = []
            for d in days_range:
                d_iso = d.isoformat()
                row = avail_by_svc_date.get((sid, d_iso))
                is_blocked = bool(row.get("is_blocked")) if row else False
                wd_ok = d.isoweekday() in allowed_wd
                t_cap = int(row["total_capacity"]) if row else default_cap
                res_cap = int(row["reserved_capacity"]) if row else 0
                rem = 0 if (temp_unavail or is_blocked or not wd_ok) else max(0, t_cap - res_cap)
                days_out.append(
                    ServiceDateAvailabilityOut(
                        date=d,
                        weekday=d.strftime("%a"),
                        is_available=rem > 0,
                        is_blocked=is_blocked,
                        total_capacity=t_cap,
                        reserved_capacity=res_cap,
                        remaining_capacity=rem,
                        confirmed_bookings_count=conf_counts.get((sid, d_iso), 0),
                    )
                )

            out_services.append(
                OwnerServiceCalendarItemOut(
                    service_id=sid,
                    service_title=str(svc["title"]),
                    business_id=bid,
                    business_name=raw["businesses"].get(bid, "Business"),
                    category_slug=str(svc["category_slug"]),
                    is_temporarily_unavailable=temp_unavail,
                    default_capacity=default_cap,
                    upcoming_days=days_out,
                )
            )
        return OwnerAvailabilityOverviewResponse(services=out_services)

    # -----------------------------------------------------------------------
    # Cashfree Sandbox Payment Creation, Verification & Webhook
    # -----------------------------------------------------------------------

    def create_cashfree_order_for_booking(
        self,
        *,
        tourist: AuthenticatedUser,
        booking_id: str,
        request_id: str | None = None,
    ) -> CashfreeOrderCreateResponse:
        row = self.repo.get_booking_raw(booking_id)
        if not row or str(row["tourist_user_id"]) != tourist.user_id:
            raise AppException(
                message="Booking not found.",
                code="BOOKING_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        row = self._expire_booking_if_needed(row)
        if str(row["status"]) != "awaiting_payment":
            raise AppException(
                message=f"Payment cannot be initiated while booking is '{row['status']}'.",
                code="BOOKING_NOT_PAYABLE",
                status_code=status.HTTP_409_CONFLICT,
            )

        # Atomic pre-payment safety recheck: service still active, dates unblocked, active hold exists
        ctx = self.repo.get_bookable_service_context(str(row["service_id"]))
        if not ctx or ctx["service"].get("publication_status") != "published":
            raise AppException(
                message="Service is no longer active for payment.",
                code="SERVICE_NOT_BOOKABLE",
                status_code=status.HTTP_409_CONFLICT,
            )
        schedule = ctx.get("schedule") or {}
        if schedule.get("is_temporarily_unavailable"):
            raise AppException(
                message="Service is temporarily paused by partner.",
                code="SERVICE_PAUSED",
                status_code=status.HTTP_409_CONFLICT,
            )
        start_d = _parse_date(row.get("service_start_date"))
        end_d = _parse_date(row.get("service_end_date")) or start_d
        if start_d and end_d:
            svc_dates = _enumerate_service_dates(str(row.get("category_slug") or ""), start_d, end_d)
            d_rows = self.repo.get_date_availability_rows(str(row["service_id"]), svc_dates)
            if any(d_rows.get(d.isoformat(), {}).get("is_blocked") for d in svc_dates):
                raise AppException(
                    message="Selected date is no longer available for payment.",
                    code="DATE_BLOCKED",
                    status_code=status.HTTP_409_CONFLICT,
                )
        if hasattr(self.repo, "has_active_booking_hold") and not self.repo.has_active_booking_hold(booking_id):
            raise AppException(
                message="Your checkout inventory hold is no longer active. Please start a fresh booking.",
                code="HOLD_MISSING",
                status_code=status.HTTP_409_CONFLICT,
            )

        existing_payments = self.repo.get_payments_for_booking(booking_id)
        if any(p.get("status") == "captured" for p in existing_payments):
            raise AppException(
                message="Payment has already been captured for this booking.",
                code="ALREADY_PAID",
                status_code=status.HTTP_409_CONFLICT,
            )

        # Reuse active Cashfree order if created recently and session_id exists
        for p in existing_payments:
            if p.get("status") in ("created", "pending") and p.get("payment_session_id"):
                # Check if Cashfree already paid on that order before creating another!
                if self.cashfree.is_configured and p.get("provider_order_id"):
                    try:
                        cf_order = self.cashfree.get_order(str(p["provider_order_id"]))
                        if str(cf_order.get("order_status", "")).upper() == "PAID":
                            raise AppException(
                                message="Payment already completed on existing order. Please verify status.",
                                code="PAYMENT_PENDING_VERIFICATION",
                                status_code=status.HTTP_409_CONFLICT,
                            )
                        if str(cf_order.get("order_status", "")).upper() == "ACTIVE":
                            return CashfreeOrderCreateResponse(
                                booking_id=booking_id,
                                booking_ref=str(row["booking_ref"]),
                                payment_id=str(p["id"]),
                                payment_mode=self._settings.PAYMENT_MODE,
                                order_id=str(p["provider_order_id"]),
                                payment_session_id=str(p["payment_session_id"]),
                                amount_paise=int(row["total_paise"]),
                                payment_expires_at=_parse_dt(row.get("payment_expires_at")),
                                is_test_mode=True,
                            )
                    except AppException:
                        raise
                    except Exception:
                        pass

        attempt_num = self.repo.count_payment_attempts(booking_id) + 1
        order_id = f"CF-{row['booking_ref']}-{attempt_num}"
        app_base = self._settings.APP_PUBLIC_URL.rstrip("/")
        return_url = f"{app_base}/tourist/bookings?booking={booking_id}&order_id={order_id}"

        cf_res = self.cashfree.create_order(
            order_id=order_id,
            amount_paise=int(row["total_paise"]),
            customer_id=tourist.user_id,
            customer_name=tourist.full_name,
            customer_email=tourist.email,
            customer_phone=tourist.phone or "9999999999",
            return_url=return_url,
            order_note=f"OoruNodi Booking {row['booking_ref']} (Test Mode)",
        )
        session_id = str(cf_res["payment_session_id"])

        payment = self.repo.create_payment_and_attempt(
            payment_row={
                "booking_id": booking_id,
                "tourist_user_id": tourist.user_id,
                "provider": "cashfree",
                "provider_order_id": order_id,
                "payment_session_id": session_id,
                "amount_paise": int(row["total_paise"]),
                "currency": "INR",
                "status": "created",
                "gateway_response": cf_res,
                "is_test_mode": True,
            },
            attempt_row={
                "booking_id": booking_id,
                "attempt_number": attempt_num,
                "provider": "cashfree",
                "provider_order_id": order_id,
                "payment_session_id": session_id,
                "amount_paise": int(row["total_paise"]),
                "currency": "INR",
                "status": "created",
                "gateway_payload": cf_res,
                "is_test_mode": True,
            },
        )
        self.repo.record_financial_audit(
            actor_user_id=tourist.user_id,
            actor_role="tourist",
            action="cashfree_order_created",
            resource_type="payment",
            resource_id=str(payment["id"]),
            booking_id=booking_id,
            amount_paise=int(row["total_paise"]),
            metadata={"order_id": order_id, "attempt": attempt_num},
            request_id=request_id,
        )
        return CashfreeOrderCreateResponse(
            booking_id=booking_id,
            booking_ref=str(row["booking_ref"]),
            payment_id=str(payment["id"]),
            payment_mode=self._settings.PAYMENT_MODE,
            order_id=order_id,
            payment_session_id=session_id,
            amount_paise=int(row["total_paise"]),
            payment_expires_at=_parse_dt(row.get("payment_expires_at")),
            is_test_mode=True,
        )

    def verify_cashfree_order(
        self,
        *,
        order_id: str,
        requester: AuthenticatedUser | None = None,
        background_tasks: BackgroundTasks | None = None,
        request_id: str | None = None,
    ) -> BookingDetailOut:
        payment = self.repo.get_payment_by_order_id(order_id)
        if not payment:
            raise AppException(
                message="Payment order record not found.",
                code="PAYMENT_ORDER_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        booking_id = str(payment["booking_id"])
        booking = self.repo.get_booking_raw(booking_id)
        if not booking:
            raise AppException(
                message="Associated booking not found.",
                code="BOOKING_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        if requester and not requester.has_role("admin"):
            if str(booking["tourist_user_id"]) != requester.user_id:
                raise AppException(
                    message="You are not authorized to verify this payment.",
                    code="FORBIDDEN_PAYMENT_ACCESS",
                    status_code=status.HTTP_403_FORBIDDEN,
                )

        # Idempotent shortcut if already captured & booking confirmed/in_progress/completed
        if payment.get("status") == "captured" and str(booking["status"]) in (
            "confirmed",
            "in_progress",
            "completed",
        ):
            return self._hydrate_one(booking)

        cf_order = self.cashfree.get_order(order_id)
        cf_payments = self.cashfree.get_order_payments(order_id)

        success_tx = next(
            (p for p in cf_payments if str(p.get("payment_status", "")).upper() == "SUCCESS"),
            None,
        )
        failed_tx = next(
            (
                p
                for p in cf_payments
                if str(p.get("payment_status", "")).upper() in ("FAILED", "USER_DROPPED", "CANCELLED")
            ),
            None,
        )

        if success_tx:
            tx_amount_paise = rupees_to_paise(
                success_tx.get("payment_amount") or cf_order.get("order_amount")
            )
            tx_currency = str(
                success_tx.get("payment_currency") or cf_order.get("order_currency") or "INR"
            ).upper()
            if tx_currency != "INR" or tx_amount_paise != int(booking["total_paise"]):
                raise AppException(
                    message="Gateway verified amount or currency mismatch.",
                    code="PAYMENT_AMOUNT_MISMATCH",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )

            now_iso = datetime.now(timezone.utc).isoformat()
            cf_payment_id = str(success_tx.get("cf_payment_id") or "")
            payment_method = str(success_tx.get("payment_group") or "sandbox")
            self.repo.update_payment_and_attempt(
                payment_id=str(payment["id"]),
                order_id=order_id,
                payment_updates={
                    "provider_payment_id": cf_payment_id or None,
                    "status": "captured",
                    "payment_method": payment_method,
                    "paid_at": now_iso,
                    "verified_at": now_iso,
                    "gateway_response": {"order": cf_order, "payment": success_tx},
                },
                attempt_updates={
                    "status": "captured",
                    "gateway_payload": success_tx,
                },
            )

            # Handle edge case where booking expired before late payment came through
            if str(booking["status"]) in ("payment_expired", "expired", "cancelled"):
                self.repo.update_booking_fields(
                    booking_id,
                    {"payment_status_snapshot": "captured"},
                )
                self.repo.record_financial_audit(
                    actor_user_id=requester.user_id if requester else None,
                    actor_role=",".join(requester.roles) if requester else "webhook",
                    action="late_payment_detected_needs_refund",
                    resource_type="booking",
                    resource_id=booking_id,
                    booking_id=booking_id,
                    amount_paise=tx_amount_paise,
                    metadata={"order_id": order_id, "booking_status": booking["status"]},
                    request_id=request_id,
                )
                return self._hydrate_one(self.repo.get_booking_raw(booking_id) or booking)

            return self._confirm_paid_booking(
                booking=booking,
                payment_id=str(payment["id"]),
                order_id=order_id,
                actor_id=requester.user_id if requester else None,
                background_tasks=background_tasks,
                request_id=request_id,
            )

        order_status = str(cf_order.get("order_status", "")).upper()
        if failed_tx or order_status in ("EXPIRED", "TERMINATED"):
            fail_reason = str(
                (failed_tx or {}).get("payment_message")
                or f"Gateway order status: {order_status or 'FAILED'}"
            )
            new_pay_status = "expired" if order_status == "EXPIRED" else "failed"
            self.repo.update_payment_and_attempt(
                payment_id=str(payment["id"]),
                order_id=order_id,
                payment_updates={
                    "status": new_pay_status,
                    "failure_reason": fail_reason,
                    "gateway_response": {"order": cf_order, "payments": cf_payments},
                },
                attempt_updates={
                    "status": new_pay_status,
                    "error_message": fail_reason,
                },
            )
            if str(booking.get("status") or "") == "awaiting_payment":
                self.repo.update_booking_fields(
                    booking_id,
                    {"payment_status_snapshot": new_pay_status},
                )
        else:
            self.repo.update_payment_and_attempt(
                payment_id=str(payment["id"]),
                order_id=order_id,
                payment_updates={"status": "pending"},
                attempt_updates={"status": "pending"},
            )

        return self._hydrate_one(self.repo.get_booking_raw(booking_id) or booking)

    def _confirm_paid_booking(
        self,
        *,
        booking: dict[str, Any],
        payment_id: str,
        order_id: str,
        actor_id: str | None,
        background_tasks: BackgroundTasks | None,
        request_id: str | None,
    ) -> BookingDetailOut:
        booking_id = str(booking["id"])
        if str(booking["status"]) in ("confirmed", "in_progress", "completed"):
            return self._hydrate_one(booking)

        self.repo.confirm_booking_reservations(booking_id)
        updated = self.repo.update_booking_fields(
            booking_id,
            {
                "status": "confirmed",
                "payment_status_snapshot": "captured",
                "settlement_status_snapshot": "on_hold",
            },
        )
        self.repo.insert_status_history(
            booking_id=booking_id,
            from_status=str(booking["status"]),
            to_status="confirmed",
            changed_by=actor_id,
            reason=f"Verified Cashfree Sandbox payment ({order_id}).",
        )

        # Commission Record + Immutable Ledger Entries + Simulated Settlement (on_hold)
        gross_total = int(booking["total_paise"])
        subtotal = int(booking["subtotal_paise"])
        discount = int(booking.get("discount_paise") or 0)
        comm_paise = int(booking.get("platform_commission_paise") or 0)
        biz_earnings = int(booking.get("business_earnings_paise") or max(0, subtotal - comm_paise))

        self.repo.upsert_commission_record(
            {
                "booking_id": booking_id,
                "payment_id": payment_id,
                "scope_type": str(booking.get("commission_source") or "global"),
                "commission_bps": int(booking.get("platform_commission_bps") or 1000),
                "gross_amount_paise": subtotal + discount,
                "discount_paise": discount,
                "net_taxable_paise": subtotal,
                "platform_commission_paise": comm_paise,
                "business_earnings_paise": biz_earnings,
                "is_test_mode": True,
            }
        )

        settlement_ref = self.repo.next_settlement_ref()
        settlement = self.repo.upsert_simulated_settlement(
            {
                "settlement_ref": settlement_ref,
                "booking_id": booking_id,
                "business_id": str(booking["business_id"]),
                "gross_booking_paise": gross_total,
                "commission_paise": comm_paise,
                "refund_adjustment_paise": 0,
                "net_settlement_paise": biz_earnings,
                "status": "on_hold",
                "provider_mode": "simulated",
                "eligibility_reason": "Held until service completion is verified by partner.",
                "is_test_mode": True,
            }
        )

        ledger_entries: list[dict[str, Any]] = [
            {
                "booking_id": booking_id,
                "payment_id": payment_id,
                "settlement_id": settlement["id"],
                "business_id": str(booking["business_id"]),
                "entry_type": "payment_captured",
                "direction": "credit",
                "amount_paise": gross_total,
                "currency": "INR",
                "description": f"Cashfree Sandbox payment captured ({order_id}).",
                "is_test_mode": True,
                "created_by": actor_id,
            }
        ]
        if comm_paise > 0:
            ledger_entries.append(
                {
                    "booking_id": booking_id,
                    "payment_id": payment_id,
                    "settlement_id": settlement["id"],
                    "business_id": str(booking["business_id"]),
                    "entry_type": "platform_commission",
                    "direction": "debit",
                    "amount_paise": comm_paise,
                    "currency": "INR",
                    "description": f"OoruNodi platform commission ({int(booking.get('platform_commission_bps') or 1000) / 100:.2f}%).",
                    "is_test_mode": True,
                    "created_by": actor_id,
                }
            )
        if biz_earnings > 0:
            ledger_entries.extend(
                [
                    {
                        "booking_id": booking_id,
                        "payment_id": payment_id,
                        "settlement_id": settlement["id"],
                        "business_id": str(booking["business_id"]),
                        "entry_type": "business_earning",
                        "direction": "credit",
                        "amount_paise": biz_earnings,
                        "currency": "INR",
                        "description": "Business net earnings recorded in simulated ledger.",
                        "is_test_mode": True,
                        "created_by": actor_id,
                    },
                    {
                        "booking_id": booking_id,
                        "payment_id": payment_id,
                        "settlement_id": settlement["id"],
                        "business_id": str(booking["business_id"]),
                        "entry_type": "settlement_hold",
                        "direction": "debit",
                        "amount_paise": biz_earnings,
                        "currency": "INR",
                        "description": "Simulated settlement placed on hold pending service completion.",
                        "is_test_mode": True,
                        "created_by": actor_id,
                    },
                ]
            )
        self.repo.append_ledger_entries(ledger_entries)

        # Generate secure QR ticket
        token, token_hash = generate_qr_token_pair(
            booking_id=booking_id,
            booking_ref=str(booking["booking_ref"]),
            signing_secret=self._qr_signing_secret(),
        )
        self.repo.upsert_ticket(
            {
                "booking_id": booking_id,
                "ticket_code": f"TKT-{booking['booking_ref']}",
                "qr_payload_hash": token_hash,
                "verification_token": token,
                "status": "issued",
                "is_test_mode": True,
            }
        )

        self.repo.record_financial_audit(
            actor_user_id=actor_id,
            actor_role="tourist" if actor_id else "webhook",
            action="booking_payment_confirmed_and_qr_issued",
            resource_type="booking",
            resource_id=booking_id,
            booking_id=booking_id,
            amount_paise=gross_total,
            metadata={"order_id": order_id, "settlement_ref": settlement_ref},
            request_id=request_id,
        )

        detail = self._hydrate_one(updated)
        self._notify_user(
            user_id=detail.tourist_user_id,
            notification_type="booking_confirmed",
            title=f"Booking Confirmed & QR Ready ({detail.booking_ref})",
            body=f"Payment verified ({format_inr(detail.total_paise)}). Download your voucher and present QR at arrival.",
            metadata={"booking_id": booking_id},
        )
        self._dispatch_email_bg(
            background_tasks=background_tasks,
            category="payments",
            template_identifier="booking_confirmed_qr_voucher",
            recipient_email=detail.tourist_email,
            recipient_name=detail.tourist_name,
            title=f"Booking Confirmed & QR Voucher — {detail.booking_ref}",
            body=(
                f"Your Cashfree Sandbox payment of {format_inr(detail.total_paise)} is verified. "
                f"Booking {detail.booking_ref} for {detail.service_title} with {detail.business_name} is confirmed. "
                "Open My Bookings in OoruNodi to display or download your QR check-in voucher."
            ),
            cta_label="Open Booking & QR Voucher",
            cta_path=f"/tourist/bookings?booking={booking_id}",
            idempotency_key=f"bk_confirmed_{booking_id}",
        )

        # Notify business owner automatically only AFTER successful payment verification
        svc_ctx = self.repo.get_bookable_service_context(str(booking["service_id"]))
        if svc_ctx:
            biz = svc_ctx["business"]
            owner_id = str(biz["owner_user_id"])
            self._notify_user(
                user_id=owner_id,
                notification_type="booking_confirmed",
                title=f"New Confirmed Booking ({detail.booking_ref})",
                body=f"{detail.tourist_name or 'Traveler'} booked {detail.service_title} for {detail.service_start_date} ({format_inr(detail.total_paise)}). Payment verified.",
                metadata={"booking_id": booking_id, "booking_ref": detail.booking_ref},
            )
            owner_prof = (
                self.repo.get_profile_basic(owner_id)
                if hasattr(self.repo, "get_profile_basic")
                else None
            )
            owner_email = biz.get("contact_email") or (owner_prof or {}).get("email")
            owner_name = (owner_prof or {}).get("full_name") or biz.get("business_name")
            self._dispatch_email_bg(
                background_tasks=background_tasks,
                category="bookings",
                template_identifier="owner_booking_confirmed",
                recipient_email=owner_email,
                recipient_name=owner_name,
                title=f"New Confirmed Booking — {detail.booking_ref}",
                body=(
                    f"Instant booking {detail.booking_ref} for {detail.service_title} ({detail.service_start_date}) "
                    f"is confirmed and paid ({format_inr(detail.total_paise)} in Cashfree Sandbox). "
                    f"Traveler: {detail.tourist_name or 'Guest'}. Open Partner Bookings to verify check-in QR."
                ),
                cta_label="View Confirmed Bookings",
                cta_path="/business/bookings",
                idempotency_key=f"bk_owner_confirmed_{booking_id}",
            )
        return detail

    def handle_cashfree_webhook(
        self,
        *,
        raw_body: bytes,
        signature: str | None,
        timestamp: str | None,
        payload_json: dict[str, Any],
        background_tasks: BackgroundTasks | None = None,
    ) -> dict[str, str]:
        if not self.cashfree.verify_webhook_signature(
            raw_body=raw_body, signature=signature, timestamp=timestamp
        ):
            raise AppException(
                message="Invalid Cashfree webhook signature.",
                code="INVALID_WEBHOOK_SIGNATURE",
                status_code=status.HTTP_401_UNAUTHORIZED,
            )

        event_type = str(payload_json.get("type") or "UNKNOWN")
        data = payload_json.get("data") or {}
        order_obj = data.get("order") or {}
        order_id = str(order_obj.get("order_id") or "")
        event_id = hashlib.sha256(
            f"{event_type}:{order_id}:{timestamp or ''}:{raw_body.decode('utf-8', 'ignore')}".encode("utf-8")
        ).hexdigest()

        inserted = self.repo.record_payment_event_if_new(
            {
                "provider": "cashfree",
                "event_id": event_id,
                "event_type": event_type,
                "provider_order_id": order_id or None,
                "signature_verified": True,
                "payload": payload_json,
                "processing_status": "received",
            }
        )
        if not inserted:
            return {"status": "duplicate_ignored"}

        try:
            if order_id:
                self.verify_cashfree_order(
                    order_id=order_id,
                    background_tasks=background_tasks,
                )
            self.repo.mark_payment_event_processed(event_id=event_id, status_val="processed")
            return {"status": "processed"}
        except Exception as exc:
            self.repo.mark_payment_event_processed(
                event_id=event_id,
                status_val="failed",
                error_message=str(exc)[:300],
            )
            return {"status": "recorded_with_error"}

    # -----------------------------------------------------------------------
    # Business Owner QR Verification & Service Completion
    # -----------------------------------------------------------------------

    def owner_verify_qr_or_ref(
        self,
        *,
        owner: AuthenticatedUser,
        payload: QrVerifyRequest,
        request_id: str | None = None,
    ) -> BookingDetailOut:
        owned_ids = self.repo.list_owned_business_ids(owner.user_id)
        mode = "qr_scan" if (payload.verification_token or "").strip() else "manual_ref"

        booking: dict[str, Any] | None = None
        ticket: dict[str, Any] | None = None

        if mode == "qr_scan":
            token = (payload.verification_token or "").strip()
            if not verify_qr_token_signature(token, self._qr_signing_secret()):
                raise AppException(
                    message="Invalid or tampered QR verification token.",
                    code="INVALID_QR_TOKEN",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            ticket = self.repo.get_ticket_by_token(token)
            if not ticket:
                raise AppException(
                    message="QR ticket not found.",
                    code="QR_TICKET_NOT_FOUND",
                    status_code=status.HTTP_404_NOT_FOUND,
                )
            booking = self.repo.get_booking_raw(str(ticket["booking_id"]))
        else:
            booking = self.repo.get_booking_by_ref_raw(str(payload.booking_ref or ""))
            if booking:
                ticket = self.repo.get_ticket_by_booking(str(booking["id"]))

        if not booking or str(booking["business_id"]) not in owned_ids:
            raise AppException(
                message="Booking ticket does not belong to your verified business.",
                code="FORBIDDEN_TICKET_VERIFICATION",
                status_code=status.HTTP_403_FORBIDDEN,
            )

        if not ticket or ticket.get("status") in ("cancelled", "expired"):
            raise AppException(
                message="Verification ticket has been cancelled or expired.",
                code="TICKET_INVALID",
                status_code=status.HTTP_409_CONFLICT,
            )
        if ticket.get("status") == "checked_in":
            raise AppException(
                message="This booking ticket has already been redeemed.",
                code="DUPLICATE_QR_REDEMPTION",
                status_code=status.HTTP_409_CONFLICT,
            )
        if str(booking["status"]) != "confirmed":
            raise AppException(
                message=f"Booking must be 'confirmed' for check-in (current: {booking['status']}).",
                code="BOOKING_NOT_CONFIRMED",
                status_code=status.HTTP_409_CONFLICT,
            )

        # Validate service date eligibility (allow handicrafts pickup anytime while confirmed)
        start_d = _parse_date(booking.get("service_start_date"))
        end_d = _parse_date(booking.get("service_end_date")) or start_d
        today_ist = datetime.now(IST).date()
        if str(booking.get("category_slug")) != "handicrafts" and start_d and end_d:
            if today_ist < start_d or today_ist > (end_d + timedelta(days=1)):
                raise AppException(
                    message=f"Check-in is only valid on scheduled dates ({start_d.isoformat()} to {end_d.isoformat()}).",
                    code="OUTSIDE_SERVICE_DATE",
                    status_code=status.HTTP_409_CONFLICT,
                )

        now_iso = datetime.now(timezone.utc).isoformat()
        self.repo.update_ticket(
            str(ticket["id"]),
            {
                "status": "checked_in",
                "used_at": now_iso,
                "verified_by": owner.user_id,
                "verification_mode": mode,
            },
        )
        updated = self.repo.update_booking_fields(
            str(booking["id"]),
            {"status": "in_progress", "started_at": now_iso},
        )
        self.repo.insert_status_history(
            booking_id=str(booking["id"]),
            from_status="confirmed",
            to_status="in_progress",
            changed_by=owner.user_id,
            reason=f"Verified by partner ({mode}).",
        )
        self.repo.record_financial_audit(
            actor_user_id=owner.user_id,
            actor_role="business_owner",
            action="qr_ticket_verified",
            resource_type="booking_ticket",
            resource_id=str(ticket["id"]),
            booking_id=str(booking["id"]),
            metadata={"mode": mode, "booking_ref": booking["booking_ref"]},
            request_id=request_id,
        )
        return self._hydrate_one(updated)

    def owner_complete_service(
        self,
        *,
        owner: AuthenticatedUser,
        booking_id: str,
        background_tasks: BackgroundTasks | None = None,
        request_id: str | None = None,
    ) -> BookingDetailOut:
        row = self.repo.get_booking_raw(booking_id)
        owned_ids = self.repo.list_owned_business_ids(owner.user_id)
        if not row or str(row["business_id"]) not in owned_ids:
            raise AppException(
                message="Booking not found for your businesses.",
                code="BOOKING_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        if str(row["status"]) not in ("confirmed", "in_progress"):
            raise AppException(
                message=f"Cannot complete booking from '{row['status']}' state.",
                code="INVALID_COMPLETION_STATE",
                status_code=status.HTTP_409_CONFLICT,
            )

        now_iso = datetime.now(timezone.utc).isoformat()
        ticket = self.repo.get_ticket_by_booking(booking_id)
        if ticket and ticket.get("status") == "issued":
            self.repo.update_ticket(
                str(ticket["id"]),
                {
                    "status": "checked_in",
                    "used_at": now_iso,
                    "verified_by": owner.user_id,
                    "verification_mode": "manual_ref",
                },
            )

        # Mark simulated settlement eligible
        settlement = self.repo.get_settlement_by_booking(booking_id)
        if settlement and settlement.get("status") == "on_hold":
            self.repo.update_settlement(
                str(settlement["id"]),
                {
                    "status": "eligible",
                    "eligible_at": now_iso,
                    "eligibility_reason": "Service completed; eligible for simulated settlement.",
                },
            )
            net_paise = int(settlement["net_settlement_paise"])
            if net_paise > 0:
                self.repo.append_ledger_entries(
                    [
                        {
                            "booking_id": booking_id,
                            "settlement_id": settlement["id"],
                            "business_id": str(row["business_id"]),
                            "entry_type": "settlement_released",
                            "direction": "credit",
                            "amount_paise": net_paise,
                            "currency": "INR",
                            "description": "Hold released after service completion; eligible for simulated settlement.",
                            "is_test_mode": True,
                            "created_by": owner.user_id,
                        }
                    ]
                )

        updated = self.repo.update_booking_fields(
            booking_id,
            {
                "status": "completed",
                "completed_at": now_iso,
                "settlement_status_snapshot": "eligible" if settlement else "not_eligible",
            },
        )
        self.repo.insert_status_history(
            booking_id=booking_id,
            from_status=str(row["status"]),
            to_status="completed",
            changed_by=owner.user_id,
            reason="Service fulfilled and completed by partner.",
        )

        detail = self._hydrate_one(updated)
        self._notify_user(
            user_id=detail.tourist_user_id,
            notification_type="service_completed",
            title=f"Service Completed ({detail.booking_ref})",
            body=f"Thank you for experiencing {detail.service_title} with {detail.business_name}.",
            metadata={"booking_id": booking_id},
        )
        self._dispatch_email_bg(
            background_tasks=background_tasks,
            category="bookings",
            template_identifier="service_completed",
            recipient_email=detail.tourist_email,
            recipient_name=detail.tourist_name,
            title=f"Service Completed — {detail.booking_ref}",
            body=f"Your booking {detail.booking_ref} with {detail.business_name} is now marked Completed. Thank you for exploring Karnataka with OoruNodi!",
            cta_label="View Booking History",
            cta_path="/tourist/bookings",
            idempotency_key=f"bk_complete_{booking_id}",
        )
        return detail

    # -----------------------------------------------------------------------
    # Cancellation & Cashfree Sandbox Refunds
    # -----------------------------------------------------------------------

    def cancel_booking(
        self,
        *,
        actor: AuthenticatedUser,
        booking_id: str,
        payload: CancelBookingRequest,
        background_tasks: BackgroundTasks | None = None,
        request_id: str | None = None,
    ) -> BookingDetailOut:
        row = self.repo.get_booking_raw(booking_id)
        if not row:
            raise AppException(
                message="Booking not found.",
                code="BOOKING_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )

        is_admin = actor.has_role("admin") and actor.has_mfa
        is_tourist_owner = str(row["tourist_user_id"]) == actor.user_id
        is_business_owner = str(row["business_id"]) in self.repo.list_owned_business_ids(actor.user_id)
        if not (is_admin or is_tourist_owner or is_business_owner):
            raise AppException(
                message="You are not authorized to cancel this booking.",
                code="FORBIDDEN_BOOKING_CANCEL",
                status_code=status.HTTP_403_FORBIDDEN,
            )

        current_status = str(row["status"])
        if current_status in ("cancelled", "completed", "refunded", "rejected", "payment_expired", "expired"):
            raise AppException(
                message=f"Booking in '{current_status}' state cannot be cancelled.",
                code="INVALID_CANCEL_STATE",
                status_code=status.HTTP_409_CONFLICT,
            )

        # Release held or confirmed inventory safely
        self.repo.release_booking_reservations(
            booking_id=booking_id,
            target_status="released",
            reason=f"Cancelled: {payload.reason}",
        )

        # Invalidate QR ticket if issued
        ticket = self.repo.get_ticket_by_booking(booking_id)
        if ticket and ticket.get("status") == "issued":
            self.repo.update_ticket(str(ticket["id"]), {"status": "cancelled"})

        now_iso = datetime.now(timezone.utc).isoformat()
        refund_snapshot = "none"

        # If paid (confirmed), process eligible Cashfree Sandbox refund
        if current_status == "confirmed":
            captured_payment = next(
                (p for p in self.repo.get_payments_for_booking(booking_id) if p.get("status") == "captured"),
                None,
            )
            if captured_payment:
                start_d = _parse_date(row.get("service_start_date"))
                hours_until = 999.0
                if start_d:
                    start_dt = datetime.combine(start_d, datetime.min.time(), tzinfo=IST)
                    hours_until = (start_dt - datetime.now(timezone.utc)).total_seconds() / 3600.0
                policy = row.get("cancellation_policy_snapshot") or {}
                full_cutoff = int(policy.get("hours_before_full_refund") or 48)
                partial_pct = int(policy.get("partial_refund_percent") or 50)

                paid_amount = int(captured_payment["amount_paise"])
                if is_business_owner or is_admin or hours_until >= full_cutoff:
                    refund_amount = paid_amount
                else:
                    refund_amount = (paid_amount * partial_pct + 50) // 100

                if refund_amount > 0:
                    self._execute_refund_for_payment(
                        booking=row,
                        payment=captured_payment,
                        amount_paise=refund_amount,
                        reason=payload.reason,
                        actor=actor,
                        request_id=request_id,
                    )
                    refund_snapshot = "refunded" if refund_amount == paid_amount else "partially_refunded"

        updated = self.repo.update_booking_fields(
            booking_id,
            {
                "status": "cancelled",
                "cancelled_at": now_iso,
                "cancelled_by": actor.user_id,
                "cancellation_reason": payload.reason.strip(),
                "refund_status_snapshot": refund_snapshot,
            },
        )
        self.repo.insert_status_history(
            booking_id=booking_id,
            from_status=current_status,
            to_status="cancelled",
            changed_by=actor.user_id,
            reason=payload.reason.strip(),
        )
        detail = self._hydrate_one(updated)
        self._notify_user(
            user_id=detail.tourist_user_id,
            notification_type="booking_cancelled",
            title=f"Booking Cancelled ({detail.booking_ref})",
            body=f"Booking {detail.booking_ref} has been cancelled. Refund status: {refund_snapshot.replace('_', ' ')}.",
            metadata={"booking_id": booking_id},
        )
        self._dispatch_email_bg(
            background_tasks=background_tasks,
            category="bookings",
            template_identifier="booking_cancelled",
            recipient_email=detail.tourist_email,
            recipient_name=detail.tourist_name,
            title=f"Booking Cancelled — {detail.booking_ref}",
            body=(
                f"Booking {detail.booking_ref} for {detail.service_title} has been cancelled. "
                f"Reason: {payload.reason}. Refund status: {refund_snapshot.replace('_', ' ')}."
            ),
            cta_label="View Booking Details",
            cta_path="/tourist/bookings",
            idempotency_key=f"bk_cancel_{booking_id}",
        )
        return detail

    def admin_refund_booking(
        self,
        *,
        admin: AuthenticatedUser,
        booking_id: str,
        payload: AdminRefundRequest,
        background_tasks: BackgroundTasks | None = None,
        request_id: str | None = None,
    ) -> BookingDetailOut:
        row = self.repo.get_booking_raw(booking_id)
        if not row:
            raise AppException(
                message="Booking not found.",
                code="BOOKING_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        captured = next(
            (p for p in self.repo.get_payments_for_booking(booking_id) if p.get("status") == "captured"),
            None,
        )
        if not captured:
            raise AppException(
                message="No captured Cashfree payment exists to refund for this booking.",
                code="NO_CAPTURED_PAYMENT",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        already_refunded = sum(
            int(r["amount_paise"])
            for r in self.repo.get_refunds_for_booking(booking_id)
            if r.get("status") in ("initiated", "processed")
        )
        max_remaining = int(captured["amount_paise"]) - already_refunded
        if max_remaining <= 0:
            raise AppException(
                message="Booking has already been fully refunded.",
                code="ALREADY_REFUNDED",
                status_code=status.HTTP_409_CONFLICT,
            )

        req_amt = payload.amount_paise if payload.amount_paise is not None else max_remaining
        if req_amt > max_remaining:
            raise AppException(
                message=f"Requested refund exceeds remaining refundable amount ({format_inr(max_remaining)}).",
                code="REFUND_EXCEEDS_PAID",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        self._execute_refund_for_payment(
            booking=row,
            payment=captured,
            amount_paise=req_amt,
            reason=payload.reason,
            actor=admin,
            request_id=request_id,
        )
        self.repo.release_booking_reservations(
            booking_id=booking_id,
            target_status="released",
            reason=f"Admin refund: {payload.reason}",
        )
        ticket = self.repo.get_ticket_by_booking(booking_id)
        if ticket and ticket.get("status") == "issued":
            self.repo.update_ticket(str(ticket["id"]), {"status": "cancelled"})

        is_full = (already_refunded + req_amt) >= int(captured["amount_paise"])
        updated = self.repo.update_booking_fields(
            booking_id,
            {
                "status": "refunded" if is_full else row["status"],
                "refund_status_snapshot": "refunded" if is_full else "partially_refunded",
            },
        )
        detail = self._hydrate_one(updated)
        self._dispatch_email_bg(
            background_tasks=background_tasks,
            category="payments",
            template_identifier="booking_refund_completed",
            recipient_email=detail.tourist_email,
            recipient_name=detail.tourist_name,
            title=f"Test Mode Refund Processed — {detail.booking_ref}",
            body=f"A Cashfree Sandbox refund of {format_inr(req_amt)} has been initiated for {detail.booking_ref}. Reason: {payload.reason}",
            cta_label="View Payment History",
            cta_path="/tourist/bookings",
            idempotency_key=f"bk_refund_{booking_id}_{already_refunded + req_amt}",
        )
        return detail

    def _execute_refund_for_payment(
        self,
        *,
        booking: dict[str, Any],
        payment: dict[str, Any],
        amount_paise: int,
        reason: str,
        actor: AuthenticatedUser,
        request_id: str | None,
    ) -> dict[str, Any]:
        booking_id = str(booking["id"])
        order_id = str(payment["provider_order_id"])
        existing_cnt = len(self.repo.get_refunds_for_booking(booking_id)) + 1
        refund_id = f"RF-{booking['booking_ref']}-{existing_cnt}"

        cf_ref = self.cashfree.create_refund(
            order_id=order_id,
            refund_id=refund_id,
            refund_amount_paise=amount_paise,
            refund_note=reason,
        )
        cf_status_raw = str(cf_ref.get("refund_status") or "PENDING").upper()
        ref_status = "processed" if cf_status_raw == "SUCCESS" else "initiated"

        refund_row = self.repo.insert_refund(
            {
                "payment_id": payment["id"],
                "booking_id": booking_id,
                "provider_refund_id": str(cf_ref.get("refund_id") or refund_id),
                "amount_paise": amount_paise,
                "currency": "INR",
                "status": ref_status,
                "reason": reason,
                "initiated_by": actor.user_id,
                "processed_at": datetime.now(timezone.utc).isoformat() if ref_status == "processed" else None,
                "is_test_mode": True,
                "gateway_response": cf_ref,
            }
        )

        # Reverse proportional commission & adjust settlement + ledger
        paid_total = max(1, int(payment["amount_paise"]))
        comm_total = int(booking.get("platform_commission_paise") or 0)
        comm_rev = (comm_total * amount_paise + paid_total // 2) // paid_total
        net_biz_debit = max(0, amount_paise - comm_rev)

        settlement = self.repo.get_settlement_by_booking(booking_id)
        if settlement:
            prev_adj = int(settlement.get("refund_adjustment_paise") or 0)
            new_adj = prev_adj + net_biz_debit
            new_net = max(0, int(settlement["net_settlement_paise"]) - net_biz_debit)
            self.repo.update_settlement(
                str(settlement["id"]),
                {
                    "refund_adjustment_paise": new_adj,
                    "net_settlement_paise": new_net,
                    "status": "reversed" if new_net == 0 else settlement["status"],
                },
            )

        self.repo.update_commission_record(
            booking_id,
            {"is_reversed": True, "reversed_paise": comm_rev},
        )
        ledger = [
            {
                "booking_id": booking_id,
                "payment_id": payment["id"],
                "refund_id": refund_row["id"],
                "settlement_id": settlement["id"] if settlement else None,
                "business_id": str(booking["business_id"]),
                "entry_type": "refund_debit",
                "direction": "debit",
                "amount_paise": amount_paise,
                "currency": "INR",
                "description": f"Refund issued ({refund_id}): {reason}",
                "is_test_mode": True,
                "created_by": actor.user_id,
            }
        ]
        if comm_rev > 0:
            ledger.append(
                {
                    "booking_id": booking_id,
                    "payment_id": payment["id"],
                    "refund_id": refund_row["id"],
                    "settlement_id": settlement["id"] if settlement else None,
                    "business_id": str(booking["business_id"]),
                    "entry_type": "commission_reversal",
                    "direction": "credit",
                    "amount_paise": comm_rev,
                    "currency": "INR",
                    "description": f"Commission reversal on refund ({refund_id}).",
                    "is_test_mode": True,
                    "created_by": actor.user_id,
                }
            )
        self.repo.append_ledger_entries(ledger)
        self.repo.record_financial_audit(
            actor_user_id=actor.user_id,
            actor_role=",".join(actor.roles),
            action="cashfree_refund_recorded",
            resource_type="refund",
            resource_id=str(refund_row["id"]),
            booking_id=booking_id,
            amount_paise=amount_paise,
            metadata={"refund_id": refund_id, "status": ref_status},
            request_id=request_id,
        )
        return refund_row

    # -----------------------------------------------------------------------
    # Owner Earnings, Admin Finance, Commission Config, Simulated Settlements
    # -----------------------------------------------------------------------

    def get_owner_earnings_summary(self, *, owner_user_id: str, business_id: str | None = None) -> OwnerEarningsSummaryResponse:
        owned_ids = self.repo.list_owned_business_ids(owner_user_id)
        if business_id:
            if business_id not in owned_ids:
                raise AppException(
                    message="You do not own this business.",
                    code="FORBIDDEN_BUSINESS_ACCESS",
                    status_code=status.HTTP_403_FORBIDDEN,
                )
            target_ids = [business_id]
        else:
            target_ids = owned_ids

        raw = self.repo.get_owner_finance_data(target_ids)
        settlements_raw = raw["settlements"]
        booking_refs = raw["bookings"]
        biz_names = raw["businesses"]

        settlements = [
            SimulatedSettlementOut(
                **{
                    **s,
                    "id": str(s["id"]),
                    "booking_id": str(s["booking_id"]),
                    "business_id": str(s["business_id"]),
                    "booking_ref": booking_refs.get(str(s["booking_id"])),
                    "business_name": biz_names.get(str(s["business_id"])),
                }
            )
            for s in settlements_raw
        ]
        ledger = [
            FinancialLedgerEntryOut(
                **{
                    **l,
                    "id": str(l["id"]),
                    "booking_id": str(l["booking_id"]),
                    "business_id": str(l["business_id"]),
                }
            )
            for l in raw["ledger"]
        ]

        total_verified = sum(s.gross_booking_paise for s in settlements)
        total_comm = sum(s.commission_paise for s in settlements)
        total_refund_adj = sum(s.refund_adjustment_paise for s in settlements)
        gross_earn = max(0, total_verified - total_comm)
        net_earn = sum(s.net_settlement_paise for s in settlements)
        on_hold = sum(s.net_settlement_paise for s in settlements if s.status in ("pending", "on_hold"))
        eligible = sum(s.net_settlement_paise for s in settlements if s.status == "eligible")
        settled = sum(s.net_settlement_paise for s in settlements if s.status == "simulated_completed")

        return OwnerEarningsSummaryResponse(
            total_verified_booking_paise=total_verified,
            platform_commission_paise=total_comm,
            gross_business_earnings_paise=gross_earn,
            refund_adjustments_paise=total_refund_adj,
            net_earnings_paise=net_earn,
            on_hold_settlement_paise=on_hold,
            eligible_settlement_paise=eligible,
            simulated_settled_paise=settled,
            settlements=settlements,
            ledger_entries=ledger,
            is_test_mode=True,
        )

    def admin_upsert_commission(
        self,
        *,
        admin: AuthenticatedUser,
        payload: CommissionSettingUpsertRequest,
        request_id: str | None = None,
    ) -> CommissionSettingOut:
        if payload.scope_type == "category" and not payload.category_id:
            raise AppException(
                message="category_id is required for category-specific commission.",
                code="MISSING_CATEGORY_ID",
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            )
        if payload.scope_type == "business" and not payload.business_id:
            raise AppException(
                message="business_id is required for business-specific commission.",
                code="MISSING_BUSINESS_ID",
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            )
        bps = round(payload.commission_percent * 100)
        created = self.repo.upsert_commission_setting(
            scope_type=payload.scope_type,
            category_id=payload.category_id,
            business_id=payload.business_id,
            commission_bps=bps,
            updated_by=admin.user_id,
            notes=payload.notes,
        )
        self.repo.record_financial_audit(
            actor_user_id=admin.user_id,
            actor_role="admin",
            action="commission_setting_updated",
            resource_type="commission_setting",
            resource_id=str(created.get("id") or ""),
            amount_paise=bps,
            metadata={"scope": payload.scope_type, "commission_bps": bps},
            request_id=request_id,
        )
        matched = next(
            (s for s in self.repo.list_commission_settings() if str(s["id"]) == str(created.get("id"))),
            created,
        )
        return CommissionSettingOut(
            id=str(matched["id"]),
            scope_type=matched["scope_type"],
            category_id=str(matched["category_id"]) if matched.get("category_id") else None,
            category_name=matched.get("category_name"),
            business_id=str(matched["business_id"]) if matched.get("business_id") else None,
            business_name=matched.get("business_name"),
            commission_bps=int(matched["commission_bps"]),
            commission_percent=f"{int(matched['commission_bps']) / 100:.2f}",
            notes=matched.get("notes"),
            is_active=bool(matched.get("is_active", True)),
            updated_at=matched["updated_at"],
        )

    def admin_complete_simulated_settlement(
        self,
        *,
        admin: AuthenticatedUser,
        settlement_id: str,
        payload: SimulatedSettlementActionRequest,
        request_id: str | None = None,
    ) -> SimulatedSettlementOut:
        row = self.repo.get_settlement_by_id(settlement_id)
        if not row:
            raise AppException(
                message="Settlement record not found.",
                code="SETTLEMENT_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        if row.get("status") != "eligible":
            raise AppException(
                message=f"Only 'eligible' settlements can be settled (current: {row.get('status')}).",
                code="SETTLEMENT_NOT_ELIGIBLE",
                status_code=status.HTTP_409_CONFLICT,
            )

        exec_res = self.settlement_provider.execute_settlement(
            settlement_ref=str(row["settlement_ref"]),
            business_id=str(row["business_id"]),
            net_settlement_paise=int(row["net_settlement_paise"]),
        )
        now_iso = datetime.now(timezone.utc).isoformat()
        updated = self.repo.update_settlement(
            settlement_id,
            {
                "status": exec_res.status,
                "provider_mode": exec_res.provider_mode,
                "settled_at": now_iso,
                "settled_by": admin.user_id,
                "notes": (payload.notes or exec_res.reference_note),
            },
        )
        self.repo.update_booking_fields(
            str(row["booking_id"]),
            {"settlement_status_snapshot": "simulated_completed"},
        )
        if int(row["net_settlement_paise"]) > 0:
            self.repo.append_ledger_entries(
                [
                    {
                        "booking_id": str(row["booking_id"]),
                        "settlement_id": settlement_id,
                        "business_id": str(row["business_id"]),
                        "entry_type": "simulated_payout",
                        "direction": "debit",
                        "amount_paise": int(row["net_settlement_paise"]),
                        "currency": "INR",
                        "description": exec_res.reference_note,
                        "is_test_mode": True,
                        "created_by": admin.user_id,
                    }
                ]
            )
        self.repo.record_financial_audit(
            actor_user_id=admin.user_id,
            actor_role="admin",
            action="simulated_settlement_completed",
            resource_type="simulated_settlement",
            resource_id=settlement_id,
            booking_id=str(row["booking_id"]),
            amount_paise=int(row["net_settlement_paise"]),
            metadata={"settlement_ref": row["settlement_ref"], "simulated": True},
            request_id=request_id,
        )
        return SimulatedSettlementOut(
            **{**updated, "id": str(updated["id"]), "booking_id": str(updated["booking_id"]), "business_id": str(updated["business_id"])}
        )

    def admin_reconcile_pending_payments(self, *, admin: AuthenticatedUser, request_id: str | None = None) -> dict[str, int]:
        expired_cnt = self.expire_overdue_bookings()
        pending = self.repo.list_pending_payments(limit=30)
        reconciled_paid = 0
        checked = 0
        for p in pending:
            oid = p.get("provider_order_id")
            if not oid or not self.cashfree.is_configured:
                continue
            checked += 1
            try:
                res = self.verify_cashfree_order(order_id=str(oid), request_id=request_id)
                if res.payment_status_snapshot == "captured":
                    reconciled_paid += 1
            except Exception:
                pass
        self.repo.record_financial_audit(
            actor_user_id=admin.user_id,
            actor_role="admin",
            action="payment_reconciliation_run",
            resource_type="payment",
            metadata={"checked": checked, "reconciled_paid": reconciled_paid, "expired": expired_cnt},
            request_id=request_id,
        )
        return {"checked": checked, "reconciled_paid": reconciled_paid, "expired_bookings": expired_cnt}

    def get_admin_finance_overview(
        self,
        *,
        start_date: str | None = None,
        end_date: str | None = None,
    ) -> AdminFinanceOverviewResponse:
        snap = self.repo.get_admin_finance_snapshot()
        comm_settings_raw = self.repo.list_commission_settings()
        biz_map = {str(b["id"]): str(b["business_name"]) for b in snap["businesses"]}
        bk_ref_map = {str(b["id"]): str(b["booking_ref"]) for b in snap["bookings"]}

        def _in_range(raw_dt: Any) -> bool:
            if not start_date and not end_date:
                return True
            dt = _parse_dt(raw_dt)
            if not dt:
                return False
            d_iso = dt.astimezone(IST).date().isoformat()
            if start_date and d_iso < start_date:
                return False
            if end_date and d_iso > end_date:
                return False
            return True

        bookings = [b for b in snap["bookings"] if _in_range(b.get("created_at"))]
        payments = [p for p in snap["payments"] if _in_range(p.get("created_at"))]
        refunds = [r for r in snap["refunds"] if _in_range(r.get("created_at"))]
        settlements_raw = [s for s in snap["settlements"] if _in_range(s.get("created_at"))]

        captured_vol = sum(int(p["amount_paise"]) for p in payments if p.get("status") == "captured")
        refund_vol = sum(
            int(r["amount_paise"]) for r in refunds if r.get("status") in ("initiated", "processed")
        )
        comm_total = sum(int(s["commission_paise"]) for s in settlements_raw)
        biz_total = sum(int(s["net_settlement_paise"]) for s in settlements_raw)
        pending_set = sum(
            int(s["net_settlement_paise"]) for s in settlements_raw if s.get("status") in ("pending", "on_hold")
        )
        eligible_set = sum(
            int(s["net_settlement_paise"]) for s in settlements_raw if s.get("status") == "eligible"
        )
        settled_set = sum(
            int(s["net_settlement_paise"]) for s in settlements_raw if s.get("status") == "simulated_completed"
        )

        return AdminFinanceOverviewResponse(
            total_verified_payment_volume_paise=captured_vol,
            platform_commission_paise=comm_total,
            business_earnings_paise=biz_total,
            refund_amount_paise=refund_vol,
            pending_settlement_paise=pending_set,
            eligible_settlement_paise=eligible_set,
            simulated_settled_paise=settled_set,
            total_bookings=len(bookings),
            confirmed_or_completed_bookings=sum(
                1 for b in bookings if b.get("status") in ("confirmed", "in_progress", "completed")
            ),
            pending_payments_count=sum(1 for p in payments if p.get("status") in ("created", "pending")),
            failed_payments_count=sum(1 for p in payments if p.get("status") in ("failed", "expired")),
            commission_settings=[
                CommissionSettingOut(
                    id=str(c["id"]),
                    scope_type=c["scope_type"],
                    category_id=str(c["category_id"]) if c.get("category_id") else None,
                    category_name=c.get("category_name"),
                    business_id=str(c["business_id"]) if c.get("business_id") else None,
                    business_name=c.get("business_name"),
                    commission_bps=int(c["commission_bps"]),
                    commission_percent=f"{int(c['commission_bps']) / 100:.2f}",
                    notes=c.get("notes"),
                    is_active=bool(c.get("is_active", True)),
                    updated_at=c["updated_at"],
                )
                for c in comm_settings_raw
            ],
            payments=[BookingPaymentSummaryOut(**p) for p in payments[:50]],
            settlements=[
                SimulatedSettlementOut(
                    **{
                        **s,
                        "id": str(s["id"]),
                        "booking_id": str(s["booking_id"]),
                        "business_id": str(s["business_id"]),
                        "booking_ref": bk_ref_map.get(str(s["booking_id"])),
                        "business_name": biz_map.get(str(s["business_id"])),
                    }
                )
                for s in settlements_raw[:80]
            ],
            financial_audit_logs=snap["audit_logs"][:50],
            is_test_mode=True,
        )

    # -----------------------------------------------------------------------
    # Voucher, Receipt & CSV / PDF Exports
    # -----------------------------------------------------------------------

    def generate_booking_voucher_pdf_bytes(self, *, user: AuthenticatedUser, booking_id: str) -> tuple[str, bytes]:
        row = self.repo.get_booking_raw(booking_id)
        if not row:
            raise AppException(message="Booking not found.", code="BOOKING_NOT_FOUND", status_code=404)
        owned_ids = self.repo.list_owned_business_ids(user.user_id) if user.has_role("business_owner") else []
        if not (user.has_role("admin") or str(row["tourist_user_id"]) == user.user_id or str(row["business_id"]) in owned_ids):
            raise AppException(message="Access denied.", code="FORBIDDEN", status_code=403)
        detail = self._hydrate_one(row)
        if not detail.ticket or not detail.ticket.verification_token:
            raise AppException(
                message="QR voucher is available only after payment confirmation.",
                code="VOUCHER_NOT_READY",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        pdf_bytes = render_booking_voucher_pdf(
            booking_ref=detail.booking_ref,
            tourist_name=detail.tourist_name or "Traveler",
            business_name=detail.business_name or "OoruNodi Partner",
            service_title=detail.service_title or "Tourism Service",
            service_date_label=f"{detail.service_start_date} to {detail.service_end_date}"
            if detail.service_end_date and detail.service_end_date != detail.service_start_date
            else str(detail.service_start_date or "Scheduled"),
            time_slot_label=detail.service_time_slot or "Standard Timing",
            quantity_label=f"{detail.quantity} unit(s), {detail.guest_count} guest(s)",
            payment_status=detail.payment_status_snapshot,
            total_paise=detail.total_paise,
            verification_token=detail.ticket.verification_token,
        )
        return detail.booking_ref, pdf_bytes

    def generate_payment_receipt_pdf_bytes(self, *, user: AuthenticatedUser, booking_id: str) -> tuple[str, bytes]:
        row = self.repo.get_booking_raw(booking_id)
        if not row:
            raise AppException(message="Booking not found.", code="BOOKING_NOT_FOUND", status_code=404)
        if not (user.has_role("admin") or str(row["tourist_user_id"]) == user.user_id):
            raise AppException(message="Access denied.", code="FORBIDDEN", status_code=403)
        detail = self._hydrate_one(row)
        cap = next((p for p in detail.payments if p.status == "captured"), detail.payments[0] if detail.payments else None)
        pdf_bytes = render_payment_receipt_pdf(
            booking_ref=detail.booking_ref,
            order_id=cap.provider_order_id or detail.booking_ref if cap else detail.booking_ref,
            payment_id=cap.provider_payment_id if cap else None,
            tourist_name=detail.tourist_name or "Traveler",
            tourist_email=detail.tourist_email or "",
            business_name=detail.business_name or "OoruNodi Partner",
            service_title=detail.service_title or "Tourism Service",
            subtotal_paise=detail.subtotal_paise,
            discount_paise=detail.discount_paise,
            tax_paise=detail.tax_paise,
            total_paise=detail.total_paise,
            payment_status=cap.status if cap else detail.payment_status_snapshot,
            paid_at=cap.paid_at.isoformat() if cap and cap.paid_at else None,
        )
        return detail.booking_ref, pdf_bytes

    def export_financial_csv(
        self, *, settlements: list[SimulatedSettlementOut]
    ) -> str:
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(
            [
                "Settlement Ref",
                "Booking Ref",
                "Business",
                "Gross (INR)",
                "Commission (INR)",
                "Refund Adj (INR)",
                "Net Earnings (INR)",
                "Status (Simulated)",
                "Created At",
            ]
        )
        for s in settlements:
            writer.writerow(
                [
                    _csv_safe(s.settlement_ref),
                    _csv_safe(s.booking_ref or s.booking_id),
                    _csv_safe(s.business_name or s.business_id),
                    f"{s.gross_booking_paise / 100:.2f}",
                    f"{s.commission_paise / 100:.2f}",
                    f"{s.refund_adjustment_paise / 100:.2f}",
                    f"{s.net_settlement_paise / 100:.2f}",
                    _csv_safe(f"{s.status} (TEST MODE)"),
                    _csv_safe(s.created_at.isoformat()),
                ]
            )
        return buf.getvalue()

    def export_admin_finance_pdf(
        self, *, start_date: str | None = None, end_date: str | None = None
    ) -> bytes:
        ov = self.get_admin_finance_overview(start_date=start_date, end_date=end_date)
        columns = [
            "Settlement Ref",
            "Booking Ref",
            "Business",
            "Gross",
            "Commission",
            "Net Earnings",
            "Status",
        ]
        rows = [
            {
                "Settlement Ref": s.settlement_ref,
                "Booking Ref": s.booking_ref or s.booking_id[:8],
                "Business": s.business_name or s.business_id[:8],
                "Gross": format_inr(s.gross_booking_paise),
                "Commission": format_inr(s.commission_paise),
                "Net Earnings": format_inr(s.net_settlement_paise),
                "Status": s.status,
            }
            for s in ov.settlements
        ]
        summary = [
            ("Payment Volume", format_inr(ov.total_verified_payment_volume_paise)),
            ("Platform Commission", format_inr(ov.platform_commission_paise)),
            ("Business Earnings", format_inr(ov.business_earnings_paise)),
            ("Refunds", format_inr(ov.refund_amount_paise)),
            ("Simulated Settled", format_inr(ov.simulated_settled_paise)),
        ]
        period = f"{start_date or 'All'} to {end_date or 'Present'}"
        return render_financial_report_pdf(
            title="Financial & Simulated Settlement Report",
            period_label=period,
            summary_items=summary,
            columns=columns,
            rows=rows,
        )
