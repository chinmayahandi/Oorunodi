"""Pydantic schemas for Phase 3 public read-only tourism APIs and contact endpoint."""

from datetime import date, datetime
from typing import Any, Generic, Literal, TypeVar

from pydantic import BaseModel, EmailStr, Field

T = TypeVar("T")


class PaginationMeta(BaseModel):
    """Pagination metadata for list and search responses."""

    page: int = Field(ge=1)
    page_size: int = Field(ge=1, le=100)
    total: int = Field(ge=0)
    total_pages: int = Field(ge=0)


class PaginatedData(BaseModel, Generic[T]):
    """Generic paginated collection container."""

    items: list[T]
    pagination: PaginationMeta


class PublicStateItem(BaseModel):
    """Public geographical state record."""

    id: str
    code: str
    name: str
    name_kn: str | None = None
    country: str


class PublicDistrictSummary(BaseModel):
    """Public Karnataka district summary card."""

    id: str
    code: str
    slug: str
    name: str
    name_kn: str | None = None
    region: str | None = None
    overview: str | None = None
    overview_kn: str | None = None
    tourism_types: list[str] = Field(default_factory=list)
    cover_image_url: str | None = None
    image_attribution: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    is_featured: bool = False
    destination_count: int = 0
    business_count: int = 0


class PublicTalukItem(BaseModel):
    """Public taluk summary."""

    id: str
    district_id: str
    name: str
    name_kn: str | None = None


class PublicVillageItem(BaseModel):
    """Public village/locality summary."""

    id: str
    taluk_id: str
    name: str
    name_kn: str | None = None
    pincode: str | None = None


class PublicDestinationSummary(BaseModel):
    """Public destination card payload."""

    id: str
    slug: str
    name: str
    name_kn: str | None = None
    district_id: str
    district_name: str | None = None
    district_slug: str | None = None
    locality: str | None = None
    description: str
    description_kn: str | None = None
    tourism_types: list[str] = Field(default_factory=list)
    best_time_to_visit: str | None = None
    best_time_to_visit_kn: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    primary_image_url: str | None = None
    primary_image_alt: str | None = None
    is_featured: bool = False


class PublicImageItem(BaseModel):
    """Publicly licensed image item."""

    id: str
    secure_url: str
    alt_text: str | None = None
    alt_text_kn: str | None = None
    attribution: str | None = None
    is_primary: bool = False


class PublicAttractionSummary(BaseModel):
    """Published tourist attraction nested inside a destination and district."""

    id: str
    destination_id: str
    destination_name: str | None = None
    destination_slug: str | None = None
    district_id: str
    district_name: str | None = None
    district_slug: str | None = None
    slug: str
    name: str
    summary: str | None = None
    attraction_type: str = "landmark"
    visiting_hours: str | None = None
    entry_fees: str | None = None
    estimated_visit_minutes: int = 90
    latitude: float | None = None
    longitude: float | None = None
    image_url: str | None = None
    is_featured: bool = False


class PublicNearbyServiceItem(BaseModel):
    """Verified service matched automatically by district, destination coverage, coordinates, and availability."""

    service: "PublicServiceSummary"
    match_reason: str
    distance_km: float | None = None
    is_available_for_dates: bool = True
    remaining_capacity: int | None = None
    quoted_price_paise: int | None = None


class PublicDestinationDetail(PublicDestinationSummary):
    """Detailed destination view with verified facts only."""

    historical_info: str | None = None
    historical_info_kn: str | None = None
    cultural_info: str | None = None
    cultural_info_kn: str | None = None
    main_attractions: list[str] = Field(default_factory=list)
    attractions: list[PublicAttractionSummary] = Field(default_factory=list)
    visiting_hours: str | None = None
    entry_fees: str | None = None
    accessibility_info: str | None = None
    visitor_guidelines: list[str] = Field(default_factory=list)
    source_references: list[str] = Field(default_factory=list)
    images: list[PublicImageItem] = Field(default_factory=list)
    nearby_destinations: list[PublicDestinationSummary] = Field(default_factory=list)
    nearby_businesses: list["PublicBusinessSummary"] = Field(default_factory=list)
    nearby_service_items: list[PublicNearbyServiceItem] = Field(default_factory=list)
    nearby_services_by_category: dict[str, list[PublicNearbyServiceItem]] = Field(
        default_factory=dict
    )


class PublicAttractionDetail(PublicAttractionSummary):
    """Detailed verified tourist attraction view with nearby discovery and related services."""

    description: str | None = None
    accessibility_info: str | None = None
    visitor_tips: list[str] = Field(default_factory=list)
    nearby_attractions: list[PublicAttractionSummary] = Field(default_factory=list)
    nearby_destinations: list[PublicDestinationSummary] = Field(default_factory=list)
    nearby_service_items: list[PublicNearbyServiceItem] = Field(default_factory=list)
    nearby_services_by_category: dict[str, list[PublicNearbyServiceItem]] = Field(
        default_factory=dict
    )


class PublicCategoryItem(BaseModel):
    """Approved service category with real published service count."""

    id: str
    slug: str
    name: str
    name_kn: str
    description: str
    icon_name: str
    display_order: int
    published_service_count: int = 0


class PublicBusinessSummary(BaseModel):
    """Strictly verified and published local business summary (no private fields)."""

    id: str
    registration_ref: str
    slug: str
    business_name: str
    description: str | None = None
    district_name: str | None = None
    district_slug: str | None = None
    locality: str | None = None
    verification_status: Literal["approved"]
    cover_image_url: str | None = None
    profile_image_url: str | None = None
    categories: list[str] = Field(default_factory=list)
    average_rating: float | None = None
    review_count: int = 0


class PublicServiceSummary(BaseModel):
    """Published service summary from an approved business."""

    id: str
    slug: str
    title: str
    title_kn: str | None = None
    summary: str | None = None
    category_slug: str
    category_name: str | None = None
    business_id: str
    business_name: str | None = None
    business_slug: str | None = None
    business_verified: bool = True
    district_name: str | None = None
    district_slug: str | None = None
    locality: str | None = None
    primary_image_url: str | None = None
    starting_price_paise: int | None = None
    discounted_price_paise: int | None = None
    discount_percent: int = 0
    pricing_unit: str | None = None
    availability_summary: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    average_rating: float | None = None
    review_count: int = 0
    category_details: dict[str, Any] = Field(default_factory=dict)


class PublicServicePricingItem(BaseModel):
    """Public pricing tier in minor units (paise)."""

    id: str
    pricing_label: str
    unit_type: str
    currency: str
    base_amount_paise: int
    discounted_amount_paise: int | None = None
    discount_percent: int = 0
    min_participants: int = 1
    max_participants: int | None = None
    tax_rate_bps: int


class PublicSeasonalPricingItem(BaseModel):
    """Public seasonal/date-based INR rate rule."""

    id: str
    season_name: str
    start_date: str
    end_date: str
    price_paise: int
    discounted_amount_paise: int | None = None
    discount_percent: int = 0
    priority: int = 1


class PublicServiceAvailabilitySummary(BaseModel):
    """Publicly visible operating hours, weekdays, capacity and blocked dates (no fake slots)."""

    availability_mode: str
    timezone: str = "Asia/Kolkata"
    available_weekdays: list[int] = Field(default_factory=list)
    operating_start_time: str | None = None
    operating_end_time: str | None = None
    time_slots: list[dict[str, Any]] = Field(default_factory=list)
    default_capacity: int = 1
    is_temporarily_unavailable: bool = False
    unavailability_reason: str | None = None
    blocked_dates: list[str] = Field(default_factory=list)
    date_overrides: list[dict[str, Any]] = Field(default_factory=list)


class PublicReviewItem(BaseModel):
    """Published customer review (never fabricated)."""

    id: str
    rating: int
    title: str | None = None
    comment: str | None = None
    reviewer_name: str | None = None
    booking_ref: str | None = None
    is_sandbox_booking: bool = True
    images: list[PublicImageItem] = Field(default_factory=list)
    business_response: str | None = None
    business_responded_at: datetime | None = None
    created_at: datetime


class PublicServiceDetail(PublicServiceSummary):
    """Detailed category-aware public service view."""

    description: str | None = None
    location_label: str | None = None
    business_phone: str | None = None
    business_email: str | None = None
    operating_hours_label: str | None = None
    cancellation_policy_summary: str | None = None
    booking_window_days: int = 90
    included_items: list[str] = Field(default_factory=list)
    excluded_items: list[str] = Field(default_factory=list)
    images: list[PublicImageItem] = Field(default_factory=list)
    pricing: list[PublicServicePricingItem] = Field(default_factory=list)
    seasonal_pricing: list[PublicSeasonalPricingItem] = Field(default_factory=list)
    availability: PublicServiceAvailabilitySummary | None = None
    amenities: list[dict[str, str | None]] = Field(default_factory=list)
    reviews: list[PublicReviewItem] = Field(default_factory=list)
    related_services: list[PublicServiceSummary] = Field(default_factory=list)
    nearby_destinations: list[PublicDestinationSummary] = Field(default_factory=list)


class PublicBusinessDetail(PublicBusinessSummary):
    """Detailed public business profile (excludes private verification documents)."""

    ownership_type: str | None = None
    contact_email: str | None = None
    contact_phone: str | None = None
    website_url: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    gallery_images: list[PublicImageItem] = Field(default_factory=list)
    approved_category_details: list[dict[str, Any]] = Field(default_factory=list)
    services: list[PublicServiceSummary] = Field(default_factory=list)
    reviews: list[PublicReviewItem] = Field(default_factory=list)


class PublicCultureItem(BaseModel):
    """Published Karnataka culture, heritage, craft, or cuisine item."""

    id: str
    slug: str
    title: str
    title_kn: str | None = None
    category: str
    region: str
    district_name: str | None = None
    district_slug: str | None = None
    summary: str
    summary_kn: str | None = None
    content: str
    content_kn: str | None = None
    image_url: str | None = None
    image_attribution: str | None = None
    source_reference: str | None = None
    is_featured: bool = False


class PublicEventItem(BaseModel):
    """Published Karnataka cultural festival or event."""

    id: str
    slug: str
    title: str
    title_kn: str | None = None
    event_type: str
    description: str
    description_kn: str | None = None
    district_name: str | None = None
    district_slug: str | None = None
    venue: str
    start_date: date | None = None
    end_date: date | None = None
    dates_confirmed: bool = False
    date_note: str | None = None
    image_url: str | None = None
    image_attribution: str | None = None
    source_reference: str | None = None
    is_featured: bool = False


class PublicDistrictDetail(PublicDistrictSummary):
    """Detailed Karnataka district page payload."""

    historical_background: str | None = None
    geographical_info: str | None = None
    culture_summary: str | None = None
    traditional_food: str | None = None
    local_handicrafts: str | None = None
    source_reference: str | None = None
    taluks: list[PublicTalukItem] = Field(default_factory=list)
    destinations: list[PublicDestinationSummary] = Field(default_factory=list)
    attractions: list[PublicAttractionSummary] = Field(default_factory=list)
    businesses: list[PublicBusinessSummary] = Field(default_factory=list)
    culture_highlights: list[PublicCultureItem] = Field(default_factory=list)
    events: list[PublicEventItem] = Field(default_factory=list)
    available_categories: list[PublicCategoryItem] = Field(default_factory=list)


class PublicCategoryDetail(BaseModel):
    """Category page payload with filtered services."""

    category: PublicCategoryItem
    services: PaginatedData[PublicServiceSummary]


class PublicSearchResultItem(BaseModel):
    """Unified public search hit."""

    entity_type: Literal["district", "destination", "attraction", "service", "business", "culture", "event"]
    id: str
    slug: str
    title: str
    title_kn: str | None = None
    subtitle: str | None = None
    district_name: str | None = None
    category: str | None = None
    image_url: str | None = None
    href: str


class PublicSearchSuggestion(BaseModel):
    """Autocomplete suggestion item."""

    entity_type: Literal["district", "destination", "attraction", "service", "business", "culture", "event"]
    label: str
    label_kn: str | None = None
    href: str
    subtitle: str | None = None


class PublicMapMarker(BaseModel):
    """Verified map coordinate marker for destinations, approved businesses, or published services."""

    marker_type: Literal["destination", "attraction", "business", "service"]
    id: str
    slug: str
    title: str
    title_kn: str | None = None
    district_name: str | None = None
    district_slug: str | None = None
    category: str | None = None
    latitude: float
    longitude: float
    starting_price_paise: int | None = None
    average_rating: float | None = None
    review_count: int = 0
    location_verified: bool = False
    href: str


class SmartRecommendationsResponse(BaseModel):
    """Database-grounded personalized and general travel recommendations."""

    recommended_for_you: list[PublicServiceSummary] = Field(default_factory=list)
    explore_nearby: list[PublicServiceSummary] = Field(default_factory=list)
    similar_experiences: list[PublicServiceSummary] = Field(default_factory=list)
    popular_destinations: list[PublicDestinationSummary] = Field(default_factory=list)
    based_on: list[str] = Field(default_factory=list)


class PublicHomeData(BaseModel):
    """Aggregated Phase 3 homepage payload from Supabase."""

    categories: list[PublicCategoryItem]
    featured_districts: list[PublicDistrictSummary]
    featured_destinations: list[PublicDestinationSummary]
    featured_businesses: list[PublicBusinessSummary]
    featured_culture: list[PublicCultureItem]
    featured_events: list[PublicEventItem]


class ContactInquiryRequest(BaseModel):
    """Validated public contact submission with honeypot spam guard."""

    sender_name: str = Field(min_length=2, max_length=120)
    sender_email: EmailStr
    subject: str = Field(min_length=3, max_length=160)
    message: str = Field(min_length=10, max_length=2000)
    website: str | None = Field(default=None, max_length=200)


class ContactInquiryResponse(BaseModel):
    """Sanitized confirmation after persisting inquiry."""

    inquiry_ref: str
    status: Literal["received"]
    message: str
