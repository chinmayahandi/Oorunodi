"""Pydantic schemas & category-specific validation for Phase 5 service management, pricing & availability."""

from datetime import date, datetime, time
import re
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator, model_validator

ServicePublicationStatus = Literal["draft", "published", "unpublished", "archived"]
ServiceStatusAction = Literal["publish", "unpublish", "archive", "restore_draft"]
AdminServiceModerationAction = Literal["unpublish", "restore", "archive"]
AvailabilityMode = Literal[
    "room_inventory",
    "date_time_slots",
    "scheduled_sessions",
    "operating_hours",
    "vehicle_inventory",
    "product_stock",
    "rural_sessions",
]
PricingUnitType = Literal[
    "per_night",
    "per_person",
    "per_group",
    "per_day",
    "per_trip",
    "per_item",
    "per_hour",
    "per_km",
    "per_meal",
    "per_session",
]

CATEGORY_ALLOWED_PRICING_UNITS: dict[str, set[str]] = {
    "accommodation": {"per_night"},
    "tourist-guides": {"per_hour", "per_day", "per_group", "per_person"},
    "cultural-activities": {"per_person", "per_group", "per_session"},
    "local-food": {"per_meal", "per_person"},
    "adventure-tourism": {"per_person", "per_session"},
    "transportation": {"per_km", "per_hour", "per_day", "per_trip"},
    "handicrafts": {"per_item"},
    "rural-tourism": {"per_person", "per_group", "per_session"},
}

CATEGORY_DEFAULT_AVAILABILITY_MODE: dict[str, AvailabilityMode] = {
    "accommodation": "room_inventory",
    "tourist-guides": "date_time_slots",
    "cultural-activities": "scheduled_sessions",
    "local-food": "operating_hours",
    "adventure-tourism": "scheduled_sessions",
    "transportation": "vehicle_inventory",
    "handicrafts": "product_stock",
    "rural-tourism": "rural_sessions",
}

_TIME_HHMM_RE = re.compile(r"^([01]\d|2[0-3]):([0-5]\d)(:[0-5]\d)?$")


def _clean_str_list(values: list[str] | str | None, *, max_items: int = 30) -> list[str]:
    if not values:
        return []
    raw_items = (
        [part for part in re.split(r"[\n,]+", values)]
        if isinstance(values, str)
        else values
    )
    out: list[str] = []
    seen: set[str] = set()
    for raw in raw_items:
        item = str(raw).strip()
        if not item:
            continue
        low = item.lower()
        if low in seen:
            continue
        seen.add(low)
        out.append(item[:120])
        if len(out) >= max_items:
            break
    return out


def compute_discount_percent(base_amount_paise: int, discounted_amount_paise: int | None) -> int:
    """Compute rounded integer discount percentage safely without float currency math."""
    if (
        discounted_amount_paise is None
        or base_amount_paise <= 0
        or discounted_amount_paise >= base_amount_paise
    ):
        return 0
    return int(((base_amount_paise - discounted_amount_paise) * 100) // base_amount_paise)


def _parse_time_value(value: str | None) -> time | None:
    if value is None or not str(value).strip():
        return None
    raw = str(value).strip()
    if not _TIME_HHMM_RE.match(raw):
        raise ValueError("Time values must follow 24-hour HH:MM format (e.g., 09:30).")
    parts = [int(p) for p in raw.split(":")]
    return time(hour=parts[0], minute=parts[1], second=parts[2] if len(parts) == 3 else 0)


# ---------------------------------------------------------------------------
# 8 Category-Specific Service Detail Models
# ---------------------------------------------------------------------------


class AccommodationServiceDetailsInput(BaseModel):
    stay_type: str = Field(min_length=2, max_length=100)
    available_rooms: int = Field(ge=0, le=5000)
    max_guests: int = Field(ge=1, le=50)
    bedrooms: int = Field(default=1, ge=0, le=500)
    bed_type: str = Field(min_length=2, max_length=80)
    facilities: list[str] = Field(default_factory=list)
    check_in_time: str | None = Field(default=None, max_length=20)
    check_out_time: str | None = Field(default=None, max_length=20)
    house_rules: str | None = Field(default=None, max_length=1000)
    breakfast_included: bool = False

    @field_validator("facilities")
    @classmethod
    def clean_fac(cls, v: list[str]) -> list[str]:
        return _clean_str_list(v)

    @field_validator("check_in_time", "check_out_time")
    @classmethod
    def validate_times(cls, v: str | None) -> str | None:
        if v is None or not v.strip():
            return None
        parsed = _parse_time_value(v)
        return parsed.strftime("%H:%M") if parsed else None


class TouristGuideServiceDetailsInput(BaseModel):
    languages_spoken: list[str] = Field(min_length=1)
    years_experience: int = Field(ge=0, le=70)
    specialization: str = Field(min_length=2, max_length=160)
    destinations_covered: list[str] = Field(min_length=1)
    tour_duration_hours: int = Field(ge=1, le=240)
    max_group_size: int = Field(ge=1, le=200)
    meeting_location: str = Field(min_length=2, max_length=200)
    certification_ref: str | None = Field(default=None, max_length=120)

    @field_validator("languages_spoken", "destinations_covered")
    @classmethod
    def clean_lists(cls, v: list[str]) -> list[str]:
        cleaned = _clean_str_list(v)
        if not cleaned:
            raise ValueError("Provide at least one entry.")
        return cleaned


class CulturalActivityServiceDetailsInput(BaseModel):
    art_form: str = Field(min_length=2, max_length=120)
    venue_name: str = Field(min_length=2, max_length=160)
    duration_minutes: int = Field(ge=15, le=1440)
    session_timing: str = Field(min_length=2, max_length=120)
    participant_capacity: int = Field(ge=1, le=2000)
    age_restriction: str | None = Field(default=None, max_length=120)
    schedule_notes: str | None = Field(default=None, max_length=500)
    indoor_venue: bool = True


class LocalFoodServiceDetailsInput(BaseModel):
    cuisine_style: str = Field(min_length=2, max_length=120)
    meal_types: list[str] = Field(min_length=1)
    menu_items: list[str] = Field(min_length=1)
    veg_nonveg_options: list[str] = Field(min_length=1)
    dietary_options: list[str] = Field(default_factory=list)
    allergen_info: str | None = Field(default=None, max_length=400)
    seating_capacity: int = Field(ge=1, le=1000)
    meal_timings: str = Field(min_length=2, max_length=160)
    fssai_declared: bool = False

    @field_validator("meal_types", "menu_items", "veg_nonveg_options")
    @classmethod
    def clean_req_food_lists(cls, v: list[str]) -> list[str]:
        cleaned = _clean_str_list(v, max_items=40)
        if not cleaned:
            raise ValueError("Provide at least one option.")
        return cleaned

    @field_validator("dietary_options")
    @classmethod
    def clean_diet(cls, v: list[str]) -> list[str]:
        return _clean_str_list(v)


class AdventureServiceDetailsInput(BaseModel):
    activity_type: str = Field(min_length=2, max_length=120)
    duration_minutes: int = Field(ge=15, le=2880)
    difficulty_level: Literal["easy", "moderate", "challenging"]
    participant_capacity: int = Field(ge=1, le=500)
    min_age_years: int = Field(default=12, ge=0, le=90)
    fitness_requirements: str | None = Field(default=None, max_length=400)
    safety_instructions: str = Field(min_length=5, max_length=1000)
    equipment_provided: list[str] = Field(default_factory=list)
    safety_gear_included: bool = True
    verified_credentials: str | None = Field(default=None, max_length=200)

    @field_validator("equipment_provided")
    @classmethod
    def clean_eq(cls, v: list[str]) -> list[str]:
        return _clean_str_list(v)


class TransportationServiceDetailsInput(BaseModel):
    vehicle_type: str = Field(min_length=2, max_length=120)
    passenger_capacity: int = Field(ge=1, le=100)
    available_vehicles: int = Field(ge=0, le=500)
    service_areas: list[str] = Field(min_length=1)
    pickup_dropoff_options: str = Field(min_length=2, max_length=300)
    service_duration: str = Field(min_length=2, max_length=120)
    air_conditioned: bool = True
    service_radius_km: int | None = Field(default=None, ge=1, le=5000)

    @field_validator("service_areas")
    @classmethod
    def clean_areas(cls, v: list[str]) -> list[str]:
        cleaned = _clean_str_list(v)
        if not cleaned:
            raise ValueError("Specify at least one service area.")
        return cleaned


class HandicraftServiceDetailsInput(BaseModel):
    product_name: str = Field(min_length=2, max_length=140)
    craft_tradition: str = Field(min_length=2, max_length=120)
    material: str = Field(min_length=2, max_length=120)
    dimensions: str = Field(min_length=2, max_length=120)
    available_quantity: int = Field(ge=0, le=50000)
    customization_options: str | None = Field(default=None, max_length=300)
    preparation_time_days: int = Field(default=0, ge=0, le=365)
    origin_region: str = Field(default="Karnataka", min_length=2, max_length=120)
    gi_tagged: bool = False
    workshop_available: bool = False


class RuralTourismServiceDetailsInput(BaseModel):
    experience_type: str = Field(min_length=2, max_length=120)
    village_location: str = Field(min_length=2, max_length=160)
    village_host_name: str | None = Field(default=None, max_length=120)
    included_activities: list[str] = Field(min_length=1)
    duration_hours: int = Field(ge=1, le=240)
    visitor_capacity: int = Field(ge=1, le=500)
    facilities: list[str] = Field(default_factory=list)
    available_timings: str = Field(min_length=2, max_length=160)
    seasonal_availability: str | None = Field(default=None, max_length=160)
    meals_included: bool = False

    @field_validator("included_activities")
    @classmethod
    def clean_inc_act(cls, v: list[str]) -> list[str]:
        cleaned = _clean_str_list(v)
        if not cleaned:
            raise ValueError("Specify at least one included rural activity.")
        return cleaned

    @field_validator("facilities")
    @classmethod
    def clean_rural_fac(cls, v: list[str]) -> list[str]:
        return _clean_str_list(v)


SERVICE_DETAIL_VALIDATORS: dict[str, type[BaseModel]] = {
    "accommodation": AccommodationServiceDetailsInput,
    "tourist-guides": TouristGuideServiceDetailsInput,
    "cultural-activities": CulturalActivityServiceDetailsInput,
    "local-food": LocalFoodServiceDetailsInput,
    "adventure-tourism": AdventureServiceDetailsInput,
    "transportation": TransportationServiceDetailsInput,
    "handicrafts": HandicraftServiceDetailsInput,
    "rural-tourism": RuralTourismServiceDetailsInput,
}


def validate_service_category_details(
    category_slug: str,
    raw_details: dict[str, Any],
    *,
    strict: bool,
) -> dict[str, Any]:
    """Validate category-specific service configuration; allow partial fields for drafts."""
    model_cls = SERVICE_DETAIL_VALIDATORS.get(category_slug)
    if not model_cls:
        raise ValueError(f"Unsupported tourism service category: {category_slug}")
    if strict:
        parsed = model_cls.model_validate(raw_details)
        return parsed.model_dump()
    clean_draft: dict[str, Any] = {}
    for k, v in (raw_details or {}).items():
        if k in model_cls.model_fields and v is not None:
            clean_draft[k] = v
    return clean_draft


# ---------------------------------------------------------------------------
# Pricing & Availability Models
# ---------------------------------------------------------------------------


class ServicePricingTierInput(BaseModel):
    pricing_label: str = Field(min_length=2, max_length=100)
    unit_type: PricingUnitType
    base_amount_paise: int = Field(ge=0, le=100_000_000)
    discounted_amount_paise: int | None = Field(default=None, ge=0, le=100_000_000)
    min_participants: int = Field(default=1, ge=1, le=500)
    max_participants: int | None = Field(default=None, ge=1, le=5000)
    tax_rate_bps: int = Field(default=0, ge=0, le=10000)
    is_active: bool = True

    @model_validator(mode="after")
    def validate_bounds(self) -> "ServicePricingTierInput":
        if (
            self.discounted_amount_paise is not None
            and self.discounted_amount_paise > self.base_amount_paise
        ):
            raise ValueError("Discounted price cannot exceed base price.")
        if (
            self.max_participants is not None
            and self.max_participants < self.min_participants
        ):
            raise ValueError("Maximum participants cannot be below minimum participants.")
        return self


class SeasonalPricingRuleInput(BaseModel):
    season_name: str = Field(min_length=2, max_length=100)
    start_date: date
    end_date: date
    price_paise: int = Field(ge=0, le=100_000_000)
    discounted_amount_paise: int | None = Field(default=None, ge=0, le=100_000_000)
    priority: int = Field(default=1, ge=1, le=100)
    is_active: bool = True

    @model_validator(mode="after")
    def validate_season(self) -> "SeasonalPricingRuleInput":
        if self.end_date < self.start_date:
            raise ValueError("Seasonal pricing end date cannot precede start date.")
        if (
            self.discounted_amount_paise is not None
            and self.discounted_amount_paise > self.price_paise
        ):
            raise ValueError("Seasonal discounted price cannot exceed seasonal base price.")
        return self


class ServicePricingUpdateRequest(BaseModel):
    pricing: list[ServicePricingTierInput] = Field(min_length=1, max_length=12)
    seasonal_pricing: list[SeasonalPricingRuleInput] = Field(default_factory=list, max_length=180)

    @model_validator(mode="after")
    def check_seasonal_determinism(self) -> "ServicePricingUpdateRequest":
        # Ensure active seasonal rules with identical priority do not overlap ambiguously
        active_rules = [r for r in self.seasonal_pricing if r.is_active]
        for idx, left in enumerate(active_rules):
            for right in active_rules[idx + 1 :]:
                if left.priority == right.priority and not (
                    left.end_date < right.start_date or right.end_date < left.start_date
                ):
                    raise ValueError(
                        f"Seasonal rules '{left.season_name}' and '{right.season_name}' overlap with the same priority ({left.priority}). Use distinct priority values for deterministic pricing."
                    )
        return self


class AvailabilitySlotInput(BaseModel):
    slot_label: str = Field(min_length=1, max_length=60)
    start_time: str
    end_time: str
    capacity: int = Field(ge=1, le=5000)

    @model_validator(mode="after")
    def validate_times(self) -> "AvailabilitySlotInput":
        start = _parse_time_value(self.start_time)
        end = _parse_time_value(self.end_time)
        if not start or not end or end <= start:
            raise ValueError(f"Slot '{self.slot_label}' end_time must be after start_time.")
        self.start_time = start.strftime("%H:%M")
        self.end_time = end.strftime("%H:%M")
        return self


class AvailabilityDateOverrideInput(BaseModel):
    available_date: date
    total_capacity: int = Field(ge=0, le=50000)
    is_blocked: bool = False
    start_time: str | None = None
    end_time: str | None = None
    notes: str | None = Field(default=None, max_length=200)

    @model_validator(mode="after")
    def validate_window(self) -> "AvailabilityDateOverrideInput":
        s = _parse_time_value(self.start_time)
        e = _parse_time_value(self.end_time)
        if (s is None) != (e is None):
            raise ValueError("Specify both start_time and end_time for custom date windows.")
        if s and e and e <= s:
            raise ValueError("Custom date end_time must be after start_time.")
        self.start_time = s.strftime("%H:%M") if s else None
        self.end_time = e.strftime("%H:%M") if e else None
        return self


class ServiceAvailabilityUpdateRequest(BaseModel):
    availability_mode: AvailabilityMode | None = None
    timezone: Literal["Asia/Kolkata"] = "Asia/Kolkata"
    available_weekdays: list[int] = Field(default_factory=lambda: [1, 2, 3, 4, 5, 6, 7])
    operating_start_time: str | None = "08:00"
    operating_end_time: str | None = "20:00"
    time_slots: list[AvailabilitySlotInput] = Field(default_factory=list, max_length=20)
    default_capacity: int = Field(default=1, ge=0, le=50000)
    is_temporarily_unavailable: bool = False
    unavailability_reason: str | None = Field(default=None, max_length=250)
    date_overrides: list[AvailabilityDateOverrideInput] = Field(default_factory=list, max_length=365)

    @field_validator("available_weekdays")
    @classmethod
    def validate_weekdays(cls, v: list[int]) -> list[int]:
        cleaned = sorted({d for d in v if 1 <= d <= 7})
        return cleaned

    @model_validator(mode="after")
    def validate_schedule_consistency(self) -> "ServiceAvailabilityUpdateRequest":
        op_s = _parse_time_value(self.operating_start_time)
        op_e = _parse_time_value(self.operating_end_time)
        if op_s and op_e and op_e <= op_s:
            raise ValueError("Operating end time must be after operating start time.")
        self.operating_start_time = op_s.strftime("%H:%M") if op_s else None
        self.operating_end_time = op_e.strftime("%H:%M") if op_e else None

        # Prevent overlapping configured time slots
        parsed_slots = sorted(
            [
                (_parse_time_value(s.start_time), _parse_time_value(s.end_time), s.slot_label)
                for s in self.time_slots
            ],
            key=lambda x: x[0] or time(0, 0),
        )
        for i in range(len(parsed_slots) - 1):
            _, cur_end, cur_lbl = parsed_slots[i]
            next_start, _, next_lbl = parsed_slots[i + 1]
            if cur_end and next_start and cur_end > next_start:
                raise ValueError(
                    f"Time slots '{cur_lbl}' and '{next_lbl}' overlap. Adjust slot timings cleanly."
                )

        # Prevent duplicate dates in date_overrides
        seen_dates: set[date] = set()
        for ov in self.date_overrides:
            if ov.available_date in seen_dates:
                raise ValueError(f"Duplicate availability entry for date {ov.available_date.isoformat()}.")
            seen_dates.add(ov.available_date)

        return self


# ---------------------------------------------------------------------------
# Service CRUD & Output Contracts
# ---------------------------------------------------------------------------


class ServiceCreateRequest(BaseModel):
    business_id: str = Field(min_length=8, max_length=64)
    category_slug: str = Field(min_length=2, max_length=60)
    title: str = Field(min_length=2, max_length=160)
    summary: str | None = Field(default=None, max_length=300)
    description: str | None = Field(default=None, max_length=5000)
    district_id: str | None = Field(default=None, max_length=64)
    locality: str | None = Field(default=None, max_length=140)
    location_label: str | None = Field(default=None, max_length=220)
    latitude: float | None = Field(default=None, ge=-90.0, le=90.0)
    longitude: float | None = Field(default=None, ge=-180.0, le=180.0)
    included_items: list[str] = Field(default_factory=list)
    excluded_items: list[str] = Field(default_factory=list)
    category_details: dict[str, Any] = Field(default_factory=dict)
    pricing: list[ServicePricingTierInput] = Field(default_factory=list)
    seasonal_pricing: list[SeasonalPricingRuleInput] = Field(default_factory=list)
    availability: ServiceAvailabilityUpdateRequest | None = None

    @field_validator("included_items", "excluded_items")
    @classmethod
    def clean_inc_exc(cls, v: list[str]) -> list[str]:
        return _clean_str_list(v)


class ServiceUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=160)
    summary: str | None = Field(default=None, max_length=300)
    description: str | None = Field(default=None, max_length=5000)
    district_id: str | None = Field(default=None, max_length=64)
    locality: str | None = Field(default=None, max_length=140)
    location_label: str | None = Field(default=None, max_length=220)
    latitude: float | None = Field(default=None, ge=-90.0, le=90.0)
    longitude: float | None = Field(default=None, ge=-180.0, le=180.0)
    included_items: list[str] | None = None
    excluded_items: list[str] | None = None
    category_details: dict[str, Any] | None = None

    @field_validator("included_items", "excluded_items")
    @classmethod
    def clean_inc_exc(cls, v: list[str] | None) -> list[str] | None:
        return None if v is None else _clean_str_list(v)


class ServiceStatusActionRequest(BaseModel):
    action: ServiceStatusAction


class ServiceImageManageRequest(BaseModel):
    cover_image_id: str | None = None
    ordered_image_ids: list[str] | None = None
    remove_image_id: str | None = None


class AdminServiceModerationRequest(BaseModel):
    action: AdminServiceModerationAction
    reason: str | None = Field(default=None, max_length=600)


class ServiceImageOut(BaseModel):
    id: str
    image_role: Literal["cover", "gallery"] = "gallery"
    secure_url: str
    alt_text: str | None = None
    is_primary: bool = False
    sort_order: int = 0


class ServicePricingOut(BaseModel):
    id: str
    pricing_label: str
    unit_type: str
    currency: str = "INR"
    base_amount_paise: int
    discounted_amount_paise: int | None = None
    discount_percent: int = 0
    min_participants: int = 1
    max_participants: int | None = None
    tax_rate_bps: int = 0
    is_active: bool = True


class SeasonalPricingOut(BaseModel):
    id: str
    season_name: str
    start_date: date
    end_date: date
    price_paise: int
    discounted_amount_paise: int | None = None
    discount_percent: int = 0
    priority: int = 1
    is_active: bool = True


class ServiceAvailabilityScheduleOut(BaseModel):
    availability_mode: str
    timezone: str = "Asia/Kolkata"
    available_weekdays: list[int] = Field(default_factory=list)
    operating_start_time: str | None = None
    operating_end_time: str | None = None
    time_slots: list[dict[str, Any]] = Field(default_factory=list)
    default_capacity: int = 1
    is_temporarily_unavailable: bool = False
    unavailability_reason: str | None = None


class ServiceAvailabilityDateOut(BaseModel):
    id: str
    available_date: date
    total_capacity: int
    reserved_capacity: int = 0
    is_blocked: bool = False
    start_time: str | None = None
    end_time: str | None = None
    notes: str | None = None


class ServiceModerationLogOut(BaseModel):
    id: str
    action: str
    previous_status: str
    new_status: str
    reason: str | None = None
    moderator_name: str | None = None
    created_at: datetime


class EligibleBusinessCategoryContext(BaseModel):
    business_id: str
    business_name: str
    registration_ref: str
    district_id: str | None = None
    district_name: str | None = None
    locality: str | None = None
    approved_categories: list[dict[str, str]] = Field(default_factory=list)


class ServiceListItem(BaseModel):
    id: str
    business_id: str
    business_name: str | None = None
    business_slug: str | None = None
    business_verification_status: str | None = None
    business_publication_status: str | None = None
    category_id: str
    category_slug: str
    category_name: str | None = None
    category_verification_status: str | None = None
    title: str
    slug: str
    summary: str | None = None
    district_name: str | None = None
    locality: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    publication_status: ServicePublicationStatus
    is_active: bool = True
    primary_image_url: str | None = None
    starting_price_paise: int | None = None
    discounted_price_paise: int | None = None
    discount_percent: int = 0
    pricing_unit: str | None = None
    availability_summary: str | None = None
    is_temporarily_unavailable: bool = False
    moderation_reason: str | None = None
    created_at: datetime
    updated_at: datetime


class ServiceDetailOut(ServiceListItem):
    description: str | None = None
    district_id: str | None = None
    location_label: str | None = None
    included_items: list[str] = Field(default_factory=list)
    excluded_items: list[str] = Field(default_factory=list)
    category_details: dict[str, Any] = Field(default_factory=dict)
    images: list[ServiceImageOut] = Field(default_factory=list)
    pricing: list[ServicePricingOut] = Field(default_factory=list)
    seasonal_pricing: list[SeasonalPricingOut] = Field(default_factory=list)
    availability_schedule: ServiceAvailabilityScheduleOut | None = None
    date_overrides: list[ServiceAvailabilityDateOut] = Field(default_factory=list)
    moderation_logs: list[ServiceModerationLogOut] = Field(default_factory=list)
    published_at: datetime | None = None
    archived_at: datetime | None = None
    moderated_at: datetime | None = None


class PaginatedServiceListResponse(BaseModel):
    items: list[ServiceListItem]
    total: int
    page: int
    page_size: int
    total_pages: int
    status_counts: dict[str, int] = Field(default_factory=dict)
