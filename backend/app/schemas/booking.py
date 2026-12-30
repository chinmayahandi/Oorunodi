"""Pydantic schemas & category-specific validators for Phase 7 Bookings, Cashfree, Commission, Settlements & QR."""

from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator, model_validator

BookingStatus = Literal[
    "draft",
    "awaiting_business_approval",
    "rejected",
    "awaiting_payment",
    "payment_expired",
    "expired",
    "confirmed",
    "in_progress",
    "completed",
    "cancelled",
    "refunded",
]

# Category-Specific Booking Payload Models (strictly using real service catalog fields)


class AccommodationBookingInput(BaseModel):
    check_in_date: date
    check_out_date: date
    rooms_count: int = Field(ge=1, le=50)
    adults: int = Field(ge=1, le=200)
    children: int = Field(default=0, ge=0, le=100)
    guest_name: str = Field(min_length=2, max_length=120)
    guest_phone: str = Field(min_length=10, max_length=16)
    special_requests: str | None = Field(default=None, max_length=400)

    @model_validator(mode="after")
    def validate_dates(self) -> "AccommodationBookingInput":
        if self.check_out_date <= self.check_in_date:
            raise ValueError("Check-out date must be after check-in date.")
        return self


class TouristGuideBookingInput(BaseModel):
    tour_date: date
    time_slot: str = Field(min_length=2, max_length=80)
    duration_hours: int = Field(ge=1, le=72)
    tourists_count: int = Field(ge=1, le=100)
    meeting_location: str = Field(min_length=2, max_length=200)


class CulturalActivityBookingInput(BaseModel):
    activity_date: date
    session_name: str = Field(min_length=2, max_length=120)
    participants_count: int = Field(ge=1, le=200)


class LocalFoodBookingInput(BaseModel):
    meal_date: date
    meal_time: str = Field(min_length=2, max_length=80)
    guests_count: int = Field(ge=1, le=200)
    selected_meal_options: list[str] = Field(min_length=1, max_length=20)


class AdventureTourismBookingInput(BaseModel):
    activity_date: date
    session_name: str = Field(min_length=2, max_length=120)
    participants_count: int = Field(ge=1, le=100)
    safety_acknowledged: bool
    participant_age_note: str | None = Field(default=None, max_length=160)

    @model_validator(mode="after")
    def check_safety(self) -> "AdventureTourismBookingInput":
        if not self.safety_acknowledged:
            raise ValueError("Safety and eligibility acknowledgement is required for adventure services.")
        return self


class TransportationBookingInput(BaseModel):
    travel_date: date
    pickup_location: str = Field(min_length=2, max_length=200)
    dropoff_location: str = Field(min_length=2, max_length=200)
    vehicle_type: str = Field(min_length=2, max_length=120)
    passenger_count: int = Field(ge=1, le=100)


class HandicraftsBookingInput(BaseModel):
    product_name: str = Field(min_length=2, max_length=160)
    quantity: int = Field(ge=1, le=100)
    fulfillment_method: Literal["pickup", "local_delivery"]
    delivery_address: str | None = Field(default=None, max_length=300)
    customization_note: str | None = Field(default=None, max_length=300)

    @model_validator(mode="after")
    def validate_delivery(self) -> "HandicraftsBookingInput":
        if self.fulfillment_method == "local_delivery" and not (self.delivery_address or "").strip():
            raise ValueError("Delivery address is required when local delivery is selected.")
        return self


class RuralTourismBookingInput(BaseModel):
    experience_date: date
    session_name: str = Field(min_length=2, max_length=120)
    visitors_count: int = Field(ge=1, le=200)
    selected_experience: str = Field(min_length=2, max_length=160)


_BOOKING_PAYLOAD_VALIDATORS: dict[str, type[BaseModel]] = {
    "accommodation": AccommodationBookingInput,
    "tourist-guides": TouristGuideBookingInput,
    "cultural-activities": CulturalActivityBookingInput,
    "local-food": LocalFoodBookingInput,
    "adventure-tourism": AdventureTourismBookingInput,
    "transportation": TransportationBookingInput,
    "handicrafts": HandicraftsBookingInput,
    "rural-tourism": RuralTourismBookingInput,
}


def validate_category_booking_payload(
    category_slug: str, raw_payload: dict[str, Any]
) -> tuple[dict[str, Any], date, date, int, int, str | None]:
    """
    Validate category-specific fields and extract canonical:
    (normalized_payload, start_date, end_date, units_quantity, guest_count, time_slot)
    """
    validator = _BOOKING_PAYLOAD_VALIDATORS.get(category_slug)
    if not validator:
        raise ValueError(f"Unsupported tourism category '{category_slug}'.")
    parsed = validator(**raw_payload)
    dumped = parsed.model_dump(mode="json")

    if isinstance(parsed, AccommodationBookingInput):
        nights = (parsed.check_out_date - parsed.check_in_date).days
        guests = parsed.adults + parsed.children
        return (
            dumped,
            parsed.check_in_date,
            parsed.check_out_date,
            parsed.rooms_count,
            guests,
            None,
        )
    if isinstance(parsed, TouristGuideBookingInput):
        return (
            dumped,
            parsed.tour_date,
            parsed.tour_date,
            parsed.tourists_count,
            parsed.tourists_count,
            parsed.time_slot,
        )
    if isinstance(parsed, CulturalActivityBookingInput):
        return (
            dumped,
            parsed.activity_date,
            parsed.activity_date,
            parsed.participants_count,
            parsed.participants_count,
            parsed.session_name,
        )
    if isinstance(parsed, LocalFoodBookingInput):
        return (
            dumped,
            parsed.meal_date,
            parsed.meal_date,
            parsed.guests_count,
            parsed.guests_count,
            parsed.meal_time,
        )
    if isinstance(parsed, AdventureTourismBookingInput):
        return (
            dumped,
            parsed.activity_date,
            parsed.activity_date,
            parsed.participants_count,
            parsed.participants_count,
            parsed.session_name,
        )
    if isinstance(parsed, TransportationBookingInput):
        return (
            dumped,
            parsed.travel_date,
            parsed.travel_date,
            1,
            parsed.passenger_count,
            None,
        )
    if isinstance(parsed, HandicraftsBookingInput):
        today = date.today()
        return (
            dumped,
            today,
            today,
            parsed.quantity,
            1,
            None,
        )
    assert isinstance(parsed, RuralTourismBookingInput)
    return (
        dumped,
        parsed.experience_date,
        parsed.experience_date,
        parsed.visitors_count,
        parsed.visitors_count,
        parsed.session_name,
    )


# ---------------------------------------------------------------------------
# Request & Response Models
# ---------------------------------------------------------------------------


class BookingQuoteRequest(BaseModel):
    service_id: str
    pricing_id: str | None = None
    category_payload: dict[str, Any]


class BookingQuoteResponse(BaseModel):
    service_id: str
    business_id: str
    category_slug: str
    pricing_id: str
    pricing_label: str
    unit_type: str
    is_available: bool
    availability_message: str
    remaining_capacity: int
    nights_or_units: int
    quantity: int
    guest_count: int
    unit_amount_paise: int
    subtotal_paise: int
    discount_paise: int
    tax_paise: int
    total_paise: int
    platform_commission_bps: int
    platform_commission_paise: int
    business_earnings_paise: int
    commission_source: Literal["global", "category", "business"]
    nightly_breakdown: list[dict[str, Any]] = Field(default_factory=list)
    cancellation_policy: dict[str, Any] = Field(default_factory=dict)
    is_test_mode: bool = True


class BookingCreateRequest(BaseModel):
    service_id: str
    pricing_id: str | None = None
    category_payload: dict[str, Any]
    idempotency_key: str | None = Field(default=None, min_length=6, max_length=80)


class BusinessDecisionRequest(BaseModel):
    reason: str | None = Field(default=None, max_length=500)


class CancelBookingRequest(BaseModel):
    reason: str = Field(..., min_length=3, max_length=500)


class QrVerifyRequest(BaseModel):
    verification_token: str | None = Field(default=None, max_length=200)
    booking_ref: str | None = Field(default=None, max_length=60)

    @model_validator(mode="after")
    def require_one_identifier(self) -> "QrVerifyRequest":
        if not (self.verification_token or "").strip() and not (self.booking_ref or "").strip():
            raise ValueError("Provide a QR verification token or Booking Reference.")
        return self


class CashfreeOrderCreateResponse(BaseModel):
    booking_id: str
    booking_ref: str
    payment_id: str
    provider: Literal["cashfree"] = "cashfree"
    payment_mode: str
    order_id: str
    payment_session_id: str
    amount_paise: int
    currency: Literal["INR"] = "INR"
    payment_expires_at: datetime | None = None
    is_test_mode: bool = True


class VerifyPaymentRequest(BaseModel):
    order_id: str = Field(..., min_length=4, max_length=120)


class BookingStatusHistoryOut(BaseModel):
    id: str
    from_status: str | None = None
    to_status: str
    changed_by: str | None = None
    reason: str | None = None
    created_at: datetime


class BookingPaymentSummaryOut(BaseModel):
    id: str
    provider: str
    provider_order_id: str | None = None
    provider_payment_id: str | None = None
    amount_paise: int
    currency: str
    status: str
    payment_method: str | None = None
    failure_reason: str | None = None
    paid_at: datetime | None = None
    verified_at: datetime | None = None
    is_test_mode: bool = True
    created_at: datetime


class BookingTicketOut(BaseModel):
    id: str
    ticket_code: str
    verification_token: str | None = None
    status: str
    issued_at: datetime
    used_at: datetime | None = None
    verification_mode: str | None = None
    qr_svg: str | None = None
    is_test_mode: bool = True


class BookingRefundOut(BaseModel):
    id: str
    payment_id: str
    booking_id: str
    provider_refund_id: str | None = None
    amount_paise: int
    currency: str
    status: str
    reason: str | None = None
    processed_at: datetime | None = None
    is_test_mode: bool = True
    created_at: datetime


class BookingDetailOut(BaseModel):
    id: str
    booking_ref: str
    tourist_user_id: str
    tourist_name: str | None = None
    tourist_email: str | None = None
    tourist_phone: str | None = None
    business_id: str
    business_name: str | None = None
    service_id: str
    service_title: str | None = None
    service_slug: str | None = None
    service_image_url: str | None = None
    destination_label: str | None = None
    category_slug: str | None = None
    confirmation_email_sent: bool = False
    status: str
    currency: str
    quantity: int
    guest_count: int
    service_start_date: date | None = None
    service_end_date: date | None = None
    service_time_slot: str | None = None
    category_payload: dict[str, Any] = Field(default_factory=dict)
    subtotal_paise: int
    discount_paise: int
    tax_paise: int
    gateway_fee_paise: int
    total_paise: int
    platform_commission_bps: int
    platform_commission_paise: int
    business_earnings_paise: int
    commission_source: str
    payment_status_snapshot: str
    refund_status_snapshot: str
    settlement_status_snapshot: str
    cancellation_policy_snapshot: dict[str, Any] = Field(default_factory=dict)
    rejection_reason: str | None = None
    cancellation_reason: str | None = None
    payment_expires_at: datetime | None = None
    approved_at: datetime | None = None
    started_at: datetime | None = None
    completed_at: datetime | None = None
    cancelled_at: datetime | None = None
    expired_at: datetime | None = None
    is_test_mode: bool = True
    created_at: datetime
    updated_at: datetime
    payments: list[BookingPaymentSummaryOut] = Field(default_factory=list)
    refunds: list[BookingRefundOut] = Field(default_factory=list)
    ticket: BookingTicketOut | None = None
    history: list[BookingStatusHistoryOut] = Field(default_factory=list)


class PaginatedBookingListResponse(BaseModel):
    items: list[BookingDetailOut] = Field(default_factory=list)
    total: int = 0
    page: int = 1
    page_size: int = 15
    total_pages: int = 1
    status_counts: dict[str, int] = Field(default_factory=dict)


class CommissionSettingOut(BaseModel):
    id: str
    scope_type: Literal["global", "category", "business"]
    category_id: str | None = None
    category_name: str | None = None
    business_id: str | None = None
    business_name: str | None = None
    commission_bps: int
    commission_percent: str
    notes: str | None = None
    is_active: bool
    updated_at: datetime


class CommissionSettingUpsertRequest(BaseModel):
    scope_type: Literal["global", "category", "business"]
    category_id: str | None = None
    business_id: str | None = None
    commission_percent: float = Field(ge=0, le=100)
    notes: str | None = Field(default=None, max_length=300)

    @field_validator("commission_percent")
    @classmethod
    def check_precision(cls, v: float) -> float:
        return round(v, 2)


class SimulatedSettlementOut(BaseModel):
    id: str
    settlement_ref: str
    booking_id: str
    booking_ref: str | None = None
    business_id: str
    business_name: str | None = None
    gross_booking_paise: int
    commission_paise: int
    refund_adjustment_paise: int
    net_settlement_paise: int
    status: str
    provider_mode: str
    eligibility_reason: str | None = None
    eligible_at: datetime | None = None
    settled_at: datetime | None = None
    notes: str | None = None
    is_test_mode: bool = True
    created_at: datetime


class SimulatedSettlementActionRequest(BaseModel):
    notes: str | None = Field(default=None, max_length=400)


class AdminRefundRequest(BaseModel):
    amount_paise: int | None = Field(default=None, gt=0)
    reason: str = Field(..., min_length=3, max_length=400)


class FinancialLedgerEntryOut(BaseModel):
    id: str
    booking_id: str
    business_id: str
    entry_type: str
    direction: str
    amount_paise: int
    currency: str
    description: str
    is_test_mode: bool = True
    created_at: datetime


class OwnerEarningsSummaryResponse(BaseModel):
    total_verified_booking_paise: int = 0
    platform_commission_paise: int = 0
    gross_business_earnings_paise: int = 0
    refund_adjustments_paise: int = 0
    net_earnings_paise: int = 0
    on_hold_settlement_paise: int = 0
    eligible_settlement_paise: int = 0
    simulated_settled_paise: int = 0
    settlements: list[SimulatedSettlementOut] = Field(default_factory=list)
    ledger_entries: list[FinancialLedgerEntryOut] = Field(default_factory=list)
    is_test_mode: bool = True


class AdminFinanceOverviewResponse(BaseModel):
    total_verified_payment_volume_paise: int = 0
    platform_commission_paise: int = 0
    business_earnings_paise: int = 0
    refund_amount_paise: int = 0
    pending_settlement_paise: int = 0
    eligible_settlement_paise: int = 0
    simulated_settled_paise: int = 0
    total_bookings: int = 0
    confirmed_or_completed_bookings: int = 0
    pending_payments_count: int = 0
    failed_payments_count: int = 0
    commission_settings: list[CommissionSettingOut] = Field(default_factory=list)
    payments: list[BookingPaymentSummaryOut] = Field(default_factory=list)
    settlements: list[SimulatedSettlementOut] = Field(default_factory=list)
    financial_audit_logs: list[dict[str, Any]] = Field(default_factory=list)
    is_test_mode: bool = True


class ServiceSlotAvailabilityOut(BaseModel):
    slot_label: str
    start_time: str
    end_time: str
    capacity: int
    reserved_count: int = 0
    remaining_capacity: int = 0


class ServiceDateAvailabilityOut(BaseModel):
    date: date
    weekday: str
    is_available: bool
    is_blocked: bool = False
    total_capacity: int = 0
    reserved_capacity: int = 0
    remaining_capacity: int = 0
    unit_price_paise: int | None = None
    base_price_paise: int | None = None
    discount_percent: int = 0
    season_name: str | None = None
    slots: list[ServiceSlotAvailabilityOut] = Field(default_factory=list)
    confirmed_bookings_count: int = 0


class ServiceAvailabilityCalendarResponse(BaseModel):
    service_id: str
    category_slug: str
    is_temporarily_unavailable: bool = False
    unavailability_reason: str | None = None
    max_bookable_quantity: int = 1
    start_date: date | None = None
    end_date: date | None = None
    booking_window_days: int = 180
    currency: str = "INR"
    days: list[ServiceDateAvailabilityOut] = Field(default_factory=list)


class OwnerServiceCalendarItemOut(BaseModel):
    service_id: str
    service_title: str
    business_id: str
    business_name: str
    category_slug: str
    is_temporarily_unavailable: bool = False
    default_capacity: int = 1
    upcoming_days: list[ServiceDateAvailabilityOut] = Field(default_factory=list)


class OwnerAvailabilityOverviewResponse(BaseModel):
    services: list[OwnerServiceCalendarItemOut] = Field(default_factory=list)
