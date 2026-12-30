"""Pydantic schemas for Database-Driven Karnataka Trip Planner & Saved Itineraries."""

from datetime import date, datetime
from typing import Any

from pydantic import BaseModel, Field, field_validator


class TripPlannerRequest(BaseModel):
    starting_city: str = Field(default="Bengaluru", min_length=2, max_length=100)
    district_slugs: list[str] = Field(default_factory=list, max_length=8)
    destination_slug: str | None = Field(default=None, max_length=140)
    destination_name: str = Field(default="Karnataka", min_length=2, max_length=140)
    start_date: date | None = None
    end_date: date | None = None
    days_count: int = Field(default=3, ge=1, le=14)
    travelers_count: int = Field(default=2, ge=1, le=25)
    budget_inr: int | None = Field(default=None, ge=0, le=10_000_000)
    interests: list[str] = Field(default_factory=list, max_length=10)
    transport_preference: str = Field(default="Road Trip / Cab", max_length=120)
    accommodation_preference: str = Field(default="Verified Local Stay", max_length=120)

    @field_validator("interests")
    @classmethod
    def clean_interests(cls, values: list[str]) -> list[str]:
        return [str(v).strip()[:60] for v in values if str(v).strip()]


class ItineraryStopItem(BaseModel):
    stop_id: str
    entity_type: str = "attraction"  # "attraction" | "destination"
    slug: str
    name: str
    district_name: str | None = None
    destination_name: str | None = None
    time_window_label: str
    visiting_hours: str | None = None
    hours_verified: bool = False
    entry_fees: str | None = None
    estimated_visit_minutes: int = 90
    distance_from_prev_km: float | None = None
    estimated_travel_minutes: int | None = None
    latitude: float | None = None
    longitude: float | None = None
    summary: str | None = None
    href: str


class ItineraryDayPlan(BaseModel):
    day_number: int = Field(ge=1, le=14)
    date: str | None = None
    title: str
    summary: str
    places: list[str] = Field(default_factory=list)
    stops: list[ItineraryStopItem] = Field(default_factory=list)
    suggested_stays: list[str] = Field(default_factory=list)
    suggested_food: list[str] = Field(default_factory=list)
    suggested_guides_or_activities: list[str] = Field(default_factory=list)
    estimated_day_cost_inr: int = Field(default=0, ge=0)
    notes: str | None = None


class PlannedServiceRecommendation(BaseModel):
    entity_type: str = "service"
    id: str
    slug: str
    title: str
    subtitle: str | None = None
    district_name: str | None = None
    category_slug: str
    category_name: str | None = None
    starting_price_paise: int | None = None
    average_rating: float | None = None
    review_count: int = 0
    image_url: str | None = None
    href: str
    match_reason: str
    distance_km: float | None = None
    is_available_for_dates: bool = True
    remaining_capacity: int | None = None


class GeneratedItineraryPayload(BaseModel):
    title: str
    starting_city: str
    destination_name: str
    start_date: str | None = None
    end_date: str | None = None
    days_count: int
    travelers_count: int
    budget_inr: int
    estimated_total_inr: int = Field(default=0, ge=0)
    transport_summary: str
    accommodation_summary: str
    days: list[ItineraryDayPlan] = Field(default_factory=list)
    recommended_services: list[PlannedServiceRecommendation] = Field(default_factory=list)
    recommended_by_category: dict[str, list[PlannedServiceRecommendation]] = Field(
        default_factory=dict
    )
    available_attractions_pool: list[ItineraryStopItem] = Field(default_factory=list)
    packing_tips: list[str] = Field(default_factory=list)
    missing_data_notes: list[str] = Field(default_factory=list)
    disclaimer: str = (
        "Schedule and road travel durations are estimates calculated from verified catalog "
        "coordinates. Saving a plan does not reserve inventory; confirm live dates via Book Now."
    )


class SaveItineraryRequest(BaseModel):
    title: str = Field(min_length=3, max_length=160)
    starting_city: str = Field(min_length=2, max_length=100)
    destination_slug: str | None = None
    destination_name: str = Field(min_length=2, max_length=140)
    start_date: date | None = None
    days_count: int = Field(ge=1, le=14)
    travelers_count: int = Field(ge=1, le=25)
    budget_inr: int = Field(default=0, ge=0, le=10_000_000)
    interests: list[str] = Field(default_factory=list)
    transport_preference: str | None = None
    accommodation_preference: str | None = None
    itinerary_json: dict[str, Any]
    estimated_total_inr: int = Field(default=0, ge=0)


class UpdateItineraryRequest(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=160)
    start_date: date | None = None
    days_count: int | None = Field(default=None, ge=1, le=14)
    travelers_count: int | None = Field(default=None, ge=1, le=25)
    budget_inr: int | None = Field(default=None, ge=0, le=10_000_000)
    itinerary_json: dict[str, Any] | None = None
    estimated_total_inr: int | None = Field(default=None, ge=0)


class SavedItineraryOut(BaseModel):
    id: str
    user_id: str
    title: str
    starting_city: str
    destination_slug: str | None = None
    destination_name: str
    start_date: date | None = None
    days_count: int
    travelers_count: int
    budget_inr: int
    interests: list[str] = Field(default_factory=list)
    transport_preference: str | None = None
    accommodation_preference: str | None = None
    itinerary_json: dict[str, Any] = Field(default_factory=dict)
    estimated_total_inr: int = 0
    is_ai_generated: bool = False
    is_booking: bool = False
    created_at: datetime
    updated_at: datetime
