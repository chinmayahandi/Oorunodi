"""Pydantic schemas for Phase 6 Role-Based Dashboards (Admin, Business Owner, Tourist)."""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator

from app.schemas.business import BusinessSummary, OwnerNotificationRecord


# ---------------------------------------------------------------------------
# Administrator Overview, Tourist Management, Catalog, Reports & Audit Logs
# ---------------------------------------------------------------------------


class AdminCategoryServiceBreakdown(BaseModel):
    """Service distribution by tourism category."""

    category_slug: str
    category_name: str
    total_services: int = 0
    published_services: int = 0
    draft_services: int = 0
    unpublished_services: int = 0


class AdminActivityItem(BaseModel):
    """Authorized administrative or platform audit activity entry."""

    id: str
    actor_user_id: str | None = None
    actor_name: str | None = None
    actor_email: str | None = None
    actor_role: str | None = None
    event_type: str
    resource_type: str
    resource_id: str | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime


class AdminOverviewResponse(BaseModel):
    """Real database aggregate metrics for the Administrator Console overview."""

    total_tourists: int = 0
    total_business_owners: int = 0
    total_businesses: int = 0
    approved_businesses: int = 0
    pending_verification_applications: int = 0
    correction_required_applications: int = 0
    suspended_businesses: int = 0
    rejected_businesses: int = 0
    draft_businesses: int = 0
    total_services: int = 0
    published_services: int = 0
    draft_services: int = 0
    unpublished_services: int = 0
    total_destinations: int = 0
    published_destinations: int = 0
    services_by_category: list[AdminCategoryServiceBreakdown] = Field(default_factory=list)
    recent_activities: list[AdminActivityItem] = Field(default_factory=list)


class AdminTouristListItem(BaseModel):
    """Permitted tourist account view for administrator oversight (no passwords/tokens)."""

    user_id: str
    full_name: str
    email: str
    phone: str | None = None
    avatar_url: str | None = None
    account_status: str
    home_city: str | None = None
    home_state: str | None = None
    travel_interests: list[str] = Field(default_factory=list)
    created_at: datetime | None = None
    updated_at: datetime | None = None


class PaginatedAdminTouristResponse(BaseModel):
    """Paginated tourist directory response."""

    items: list[AdminTouristListItem] = Field(default_factory=list)
    total: int = 0
    page: int = 1
    page_size: int = 15
    total_pages: int = 1
    status_counts: dict[str, int] = Field(default_factory=dict)


class AdminTouristStatusUpdateRequest(BaseModel):
    """Authorized request to restrict or restore a tourist account."""

    account_status: Literal["active", "suspended"]
    reason: str = Field(..., min_length=3, max_length=500)


class AdminDestinationItem(BaseModel):
    """Destination record for administrator catalog management."""

    id: str
    slug: str
    name: str
    district_id: str
    district_name: str | None = None
    locality: str | None = None
    description: str
    historical_info: str | None = None
    cultural_info: str | None = None
    best_time_to_visit: str | None = None
    tourism_types: list[str] = Field(default_factory=list)
    latitude: float | None = None
    longitude: float | None = None
    publication_status: Literal["draft", "published", "archived"]
    is_featured: bool = False
    primary_image_url: str | None = None
    image_count: int = 0
    created_at: datetime | None = None
    updated_at: datetime | None = None


class PaginatedAdminDestinationResponse(BaseModel):
    """Paginated destinations list for admin catalog management."""

    items: list[AdminDestinationItem] = Field(default_factory=list)
    total: int = 0
    page: int = 1
    page_size: int = 20
    total_pages: int = 1


class AdminDestinationCreateRequest(BaseModel):
    """Create a new Karnataka destination cleanly."""

    district_id: str
    name: str = Field(..., min_length=2, max_length=140)
    slug: str | None = Field(default=None, min_length=2, max_length=160)
    locality: str | None = Field(default=None, max_length=160)
    description: str = Field(..., min_length=10, max_length=4000)
    historical_info: str | None = Field(default=None, max_length=4000)
    cultural_info: str | None = Field(default=None, max_length=4000)
    best_time_to_visit: str | None = Field(default=None, max_length=160)
    tourism_types: list[str] = Field(default_factory=list, max_length=8)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    publication_status: Literal["draft", "published", "archived"] = "published"
    is_featured: bool = False


class AdminDestinationUpdateRequest(BaseModel):
    """Non-destructive destination update / activation / feature toggle."""

    name: str | None = Field(default=None, min_length=2, max_length=140)
    district_id: str | None = None
    locality: str | None = Field(default=None, max_length=160)
    description: str | None = Field(default=None, min_length=10, max_length=4000)
    historical_info: str | None = Field(default=None, max_length=4000)
    cultural_info: str | None = Field(default=None, max_length=4000)
    best_time_to_visit: str | None = Field(default=None, max_length=160)
    tourism_types: list[str] | None = Field(default=None, max_length=8)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    publication_status: Literal["draft", "published", "archived"] | None = None
    is_featured: bool | None = None


class AdminAttractionItem(BaseModel):
    """Tourist attraction catalog record linked to a destination and district."""

    id: str
    slug: str
    destination_id: str
    destination_name: str | None = None
    district_id: str
    district_name: str | None = None
    name: str
    attraction_type: str = "landmark"
    summary: str | None = None
    description: str = ""
    visiting_hours: str | None = None
    entry_fees: str | None = None
    estimated_visit_minutes: int | None = None
    latitude: float | None = None
    longitude: float | None = None
    image_url: str | None = None
    cloudinary_public_id: str | None = None
    accessibility_info: str | None = None
    visitor_tips: str | None = None
    publication_status: Literal["draft", "published", "archived"] = "published"
    is_featured: bool = False
    created_at: datetime | None = None
    updated_at: datetime | None = None

    @field_validator("description", mode="before")
    @classmethod
    def _coerce_description(cls, value: Any) -> str:
        return "" if value is None else str(value)

    @field_validator("attraction_type", mode="before")
    @classmethod
    def _coerce_attraction_type(cls, value: Any) -> str:
        return str(value).strip() if value else "landmark"

    @field_validator("visitor_tips", mode="before")
    @classmethod
    def _coerce_visitor_tips(cls, value: Any) -> str | None:
        if value is None:
            return None
        if isinstance(value, (list, tuple)):
            cleaned = [str(item).strip() for item in value if str(item).strip()]
            return "\n".join(cleaned) if cleaned else None
        text = str(value).strip()
        return text or None


class PaginatedAdminAttractionResponse(BaseModel):
    """Paginated tourist attractions list for admin catalog management."""

    items: list[AdminAttractionItem] = Field(default_factory=list)
    total: int = 0
    page: int = 1
    page_size: int = 20
    total_pages: int = 1


class AdminAttractionCreateRequest(BaseModel):
    """Create a tourist attraction under an existing Karnataka destination."""

    destination_id: str
    name: str = Field(..., min_length=2, max_length=160)
    slug: str | None = Field(default=None, min_length=2, max_length=180)
    attraction_type: str = Field(default="landmark", min_length=2, max_length=60)
    summary: str | None = Field(default=None, max_length=500)
    description: str = Field(..., min_length=10, max_length=4000)
    visiting_hours: str | None = Field(default=None, max_length=200)
    entry_fees: str | None = Field(default=None, max_length=200)
    estimated_visit_minutes: int | None = Field(default=90, ge=15, le=720)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    image_url: str | None = Field(default=None, max_length=1000)
    cloudinary_public_id: str | None = Field(default=None, max_length=400)
    accessibility_info: str | None = Field(default=None, max_length=1000)
    visitor_tips: str | None = Field(default=None, max_length=1500)
    publication_status: Literal["draft", "published", "archived"] = "published"
    is_featured: bool = False


class AdminAttractionUpdateRequest(BaseModel):
    """Update or publish/archive a tourist attraction."""

    destination_id: str | None = None
    name: str | None = Field(default=None, min_length=2, max_length=160)
    attraction_type: str | None = Field(default=None, min_length=2, max_length=60)
    summary: str | None = Field(default=None, max_length=500)
    description: str | None = Field(default=None, min_length=10, max_length=4000)
    visiting_hours: str | None = Field(default=None, max_length=200)
    entry_fees: str | None = Field(default=None, max_length=200)
    estimated_visit_minutes: int | None = Field(default=None, ge=15, le=720)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    image_url: str | None = Field(default=None, max_length=1000)
    cloudinary_public_id: str | None = Field(default=None, max_length=400)
    accessibility_info: str | None = Field(default=None, max_length=1000)
    visitor_tips: str | None = Field(default=None, max_length=1500)
    publication_status: Literal["draft", "published", "archived"] | None = None
    is_featured: bool | None = None


class AdminCategoryItem(BaseModel):
    """Tourism category entry for admin management (includes inactive categories)."""

    id: str
    slug: str
    name: str
    description: str
    icon_name: str
    display_order: int
    is_active: bool
    business_count: int = 0
    published_service_count: int = 0
    total_service_count: int = 0


class AdminCategoryUpdateRequest(BaseModel):
    """Update tourism category state or description without breaking existing relationships."""

    name: str | None = Field(default=None, min_length=2, max_length=120)
    description: str | None = Field(default=None, min_length=5, max_length=600)
    is_active: bool | None = None


AdminReportType = Literal[
    "tourist_registrations",
    "business_registrations",
    "verification_status",
    "services_by_category",
    "businesses_by_district",
    "service_publication_status",
]


class AdminReportResponse(BaseModel):
    """Structured report result with columns, rows, and metadata (zero booking/revenue reports)."""

    report_type: AdminReportType
    title: str
    generated_at: datetime
    start_date: str | None = None
    end_date: str | None = None
    columns: list[str] = Field(default_factory=list)
    rows: list[dict[str, Any]] = Field(default_factory=list)
    total_records: int = 0
    summary: dict[str, Any] = Field(default_factory=dict)


class PaginatedAdminAuditLogResponse(BaseModel):
    """Paginated administrative & security audit trail response."""

    items: list[AdminActivityItem] = Field(default_factory=list)
    total: int = 0
    page: int = 1
    page_size: int = 20
    total_pages: int = 1
    available_event_types: list[str] = Field(default_factory=list)
    available_resource_types: list[str] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Business Owner Dashboard Overview
# ---------------------------------------------------------------------------


class BusinessServiceAttentionItem(BaseModel):
    """Service requiring owner action (missing pricing/availability or unpublished by moderator)."""

    id: str
    business_id: str
    business_name: str
    title: str
    category_slug: str
    publication_status: str
    attention_reason: str
    updated_at: datetime | None = None


class BusinessDashboardOverviewResponse(BaseModel):
    """Real database overview counts and actionable summaries for the signed-in owner."""

    registered_businesses: int = 0
    approved_businesses: int = 0
    pending_applications: int = 0
    correction_required_businesses: int = 0
    draft_businesses: int = 0
    suspended_businesses: int = 0
    total_services: int = 0
    published_services: int = 0
    draft_services: int = 0
    unpublished_services: int = 0
    archived_services: int = 0
    unread_notifications: int = 0
    businesses: list[BusinessSummary] = Field(default_factory=list)
    services_requiring_attention: list[BusinessServiceAttentionItem] = Field(default_factory=list)
    recent_notifications: list[OwnerNotificationRecord] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Tourist Dashboard, Saved Places/Services & Notifications
# ---------------------------------------------------------------------------


class SavedDestinationItem(BaseModel):
    """Saved destination item linked to the authenticated tourist."""

    saved_id: str
    destination_id: str
    slug: str
    name: str
    district_name: str | None = None
    locality: str | None = None
    best_time_to_visit: str | None = None
    tourism_types: list[str] = Field(default_factory=list)
    primary_image_url: str | None = None
    is_available: bool = True
    unavailable_reason: str | None = None
    saved_at: datetime


class SavedServiceItem(BaseModel):
    """Saved service item linked to the authenticated tourist."""

    saved_id: str
    service_id: str
    slug: str
    title: str
    category_slug: str
    category_name: str | None = None
    business_name: str | None = None
    district_name: str | None = None
    primary_image_url: str | None = None
    starting_price_paise: int | None = None
    discounted_price_paise: int | None = None
    pricing_unit: str | None = None
    is_available: bool = True
    unavailable_reason: str | None = None
    saved_at: datetime


class SavedCollectionsResponse(BaseModel):
    """Combined saved destinations and saved services for a tourist."""

    destinations: list[SavedDestinationItem] = Field(default_factory=list)
    services: list[SavedServiceItem] = Field(default_factory=list)


class SavedIdsResponse(BaseModel):
    """Lightweight ID sets for highlighting save toggles across public cards and detail pages."""

    destination_ids: list[str] = Field(default_factory=list)
    service_ids: list[str] = Field(default_factory=list)


class TouristActivityEntry(BaseModel):
    """Recent account activity item derived from real database records."""

    id: str
    activity_type: str
    title: str
    detail: str
    href: str | None = None
    timestamp: datetime


class ProfileCompletionSummary(BaseModel):
    """Real profile completion score for the tourist account."""

    percentage: int
    completed_fields: int
    total_fields: int
    missing_fields: list[str] = Field(default_factory=list)


class TouristDashboardOverviewResponse(BaseModel):
    """Real database overview data for the signed-in tourist."""

    profile_completion: ProfileCompletionSummary
    saved_destinations_count: int = 0
    saved_services_count: int = 0
    unread_notifications: int = 0
    saved_destinations: list[SavedDestinationItem] = Field(default_factory=list)
    saved_services: list[SavedServiceItem] = Field(default_factory=list)
    recent_notifications: list[OwnerNotificationRecord] = Field(default_factory=list)
    recent_activity: list[TouristActivityEntry] = Field(default_factory=list)
