"""Pydantic schemas for Phase 4 business registration, category validation, and admin verification."""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, EmailStr, Field, field_validator

ApplicationStatusType = Literal[
    "draft",
    "submitted",
    "under_review",
    "correction_required",
    "approved",
    "rejected",
    "suspended",
]

OwnershipType = Literal[
    "sole_proprietorship",
    "partnership",
    "llp",
    "private_limited",
    "cooperative",
    "trust_ngo",
    "individual_operator",
]

BusinessVerificationEnum = Literal["draft", "pending", "approved", "rejected", "suspended"]
PublicationStatusEnum = Literal["draft", "published", "unpublished", "archived"]
DocumentVerificationEnum = Literal["pending", "approved", "rejected"]


# ---------------------------------------------------------------------------
# Eight Dynamic Category Detail Schemas (validated independently per category)
# ---------------------------------------------------------------------------


class AccommodationCategoryDetails(BaseModel):
    property_type: str = Field(min_length=2, max_length=100)
    room_count: int = Field(ge=1, le=500)
    guest_capacity: int = Field(ge=1, le=2000)
    facilities: list[str] = Field(min_length=1, max_length=30)
    check_in_notes: str | None = Field(default=None, max_length=500)


class TouristGuideCategoryDetails(BaseModel):
    years_experience: int = Field(ge=0, le=70)
    languages: list[str] = Field(min_length=1, max_length=20)
    specialization: str = Field(min_length=2, max_length=200)
    operating_locations: list[str] = Field(min_length=1, max_length=30)
    credential_reference: str | None = Field(default=None, max_length=150)


class CulturalActivityCategoryDetails(BaseModel):
    activity_type: str = Field(min_length=2, max_length=150)
    organization_name: str = Field(min_length=2, max_length=150)
    years_experience: int = Field(ge=0, le=100)
    participant_capacity: int = Field(ge=1, le=5000)
    session_duration_notes: str | None = Field(default=None, max_length=300)


class LocalFoodCategoryDetails(BaseModel):
    cuisines: list[str] = Field(min_length=1, max_length=25)
    business_type: str = Field(min_length=2, max_length=120)
    dining_capacity: int = Field(ge=1, le=2000)
    food_licence_reference: str | None = Field(default=None, max_length=150)


class AdventureTourismCategoryDetails(BaseModel):
    activities: list[str] = Field(min_length=1, max_length=25)
    years_experience: int = Field(ge=0, le=70)
    safety_arrangements: str = Field(min_length=5, max_length=600)
    permit_reference: str | None = Field(default=None, max_length=150)


class TransportationCategoryDetails(BaseModel):
    vehicle_types: list[str] = Field(min_length=1, max_length=20)
    fleet_size: int = Field(ge=1, le=500)
    service_areas: list[str] = Field(min_length=1, max_length=30)
    permit_reference: str | None = Field(default=None, max_length=150)


class HandicraftsCategoryDetails(BaseModel):
    craft_type: str = Field(min_length=2, max_length=150)
    years_experience: int = Field(ge=0, le=100)
    product_categories: list[str] = Field(min_length=1, max_length=25)
    workshop_details: str = Field(min_length=5, max_length=600)


class RuralTourismCategoryDetails(BaseModel):
    experience_type: str = Field(min_length=2, max_length=150)
    property_details: str = Field(min_length=5, max_length=600)
    visitor_capacity: int = Field(ge=1, le=2000)
    facilities: list[str] = Field(min_length=1, max_length=30)


CATEGORY_DETAIL_MODELS: dict[str, type[BaseModel]] = {
    "accommodation": AccommodationCategoryDetails,
    "tourist-guides": TouristGuideCategoryDetails,
    "cultural-activities": CulturalActivityCategoryDetails,
    "local-food": LocalFoodCategoryDetails,
    "adventure-tourism": AdventureTourismCategoryDetails,
    "transportation": TransportationCategoryDetails,
    "handicrafts": HandicraftsCategoryDetails,
    "rural-tourism": RuralTourismCategoryDetails,
}


def validate_category_details_for_slug(
    category_slug: str,
    raw_details: dict[str, Any] | None,
    *,
    strict: bool,
) -> dict[str, Any]:
    """Validate category-specific details cleanly; partial dicts allowed only in draft mode."""
    model = CATEGORY_DETAIL_MODELS.get(category_slug)
    if not model:
        raise ValueError(f"Unsupported business category slug: {category_slug}")

    payload = dict(raw_details or {})
    if not strict:
        # Clean string lists and numeric coercions lightly without failing incomplete draft steps
        return {k: v for k, v in payload.items() if v is not None}

    validated = model.model_validate(payload)
    return validated.model_dump(mode="json")


# ---------------------------------------------------------------------------
# Reference & Category Configuration Schemas
# ---------------------------------------------------------------------------


class CategoryDocumentRequirementSchema(BaseModel):
    id: str | None = None
    category_id: str | None = None
    category_slug: str
    requirement_key: str
    document_type: str
    label: str
    description: str
    is_required: bool
    display_order: int = 1


class CategoryFormConfigSchema(BaseModel):
    id: str
    slug: str
    name: str
    description: str
    icon_name: str
    display_order: int
    document_requirements: list[CategoryDocumentRequirementSchema] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Business Owner Requests
# ---------------------------------------------------------------------------


class BusinessLocationInput(BaseModel):
    address_line_1: str = Field(default="", max_length=250)
    address_line_2: str | None = Field(default=None, max_length=200)
    locality: str = Field(default="", max_length=120)
    district_id: str | None = None
    taluk_id: str | None = None
    postal_code: str = Field(default="", max_length=12)

    @field_validator("postal_code")
    @classmethod
    def validate_optional_pin(cls, value: str) -> str:
        cleaned = value.strip()
        if cleaned and (len(cleaned) != 6 or not cleaned.isdigit()):
            raise ValueError("PIN code must be a valid 6-digit Karnataka postal code.")
        return cleaned


class BusinessCategorySelectionInput(BaseModel):
    category_slug: str = Field(min_length=2, max_length=80)
    is_primary: bool = False
    details: dict[str, Any] = Field(default_factory=dict)


class BusinessDraftCreateRequest(BaseModel):
    business_name: str = Field(min_length=2, max_length=150)
    ownership_type: OwnershipType | None = None
    description: str | None = Field(default=None, max_length=3000)
    contact_email: EmailStr | None = None
    contact_phone: str | None = Field(default=None, max_length=20)
    alternate_phone: str | None = Field(default=None, max_length=20)
    website_url: str | None = Field(default=None, max_length=300)
    location: BusinessLocationInput = Field(default_factory=BusinessLocationInput)
    categories: list[BusinessCategorySelectionInput] = Field(default_factory=list)

    @field_validator("contact_phone", "alternate_phone")
    @classmethod
    def validate_phone(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip().replace(" ", "")
        if not cleaned:
            return None
        if not (cleaned.lstrip("+").isdigit() and 10 <= len(cleaned.lstrip("+")) <= 15):
            raise ValueError("Phone number must contain 10 to 15 digits.")
        return cleaned


class BusinessDraftUpdateRequest(BaseModel):
    business_name: str | None = Field(default=None, min_length=2, max_length=150)
    ownership_type: OwnershipType | None = None
    description: str | None = Field(default=None, max_length=3000)
    contact_email: EmailStr | None = None
    contact_phone: str | None = Field(default=None, max_length=20)
    alternate_phone: str | None = Field(default=None, max_length=20)
    website_url: str | None = Field(default=None, max_length=300)
    location: BusinessLocationInput | None = None
    categories: list[BusinessCategorySelectionInput] | None = None

    @field_validator("contact_phone", "alternate_phone")
    @classmethod
    def validate_phone(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip().replace(" ", "")
        if not cleaned:
            return None
        if not (cleaned.lstrip("+").isdigit() and 10 <= len(cleaned.lstrip("+")) <= 15):
            raise ValueError("Phone number must contain 10 to 15 digits.")
        return cleaned


class BusinessSubmitRequest(BaseModel):
    submission_notes: str | None = Field(default=None, max_length=1000)


class BusinessPublicProfileUpdateRequest(BaseModel):
    """Authorized public contact, description, address, and map updates for verified businesses."""

    description: str | None = Field(default=None, max_length=3000)
    contact_email: EmailStr | None = None
    contact_phone: str | None = Field(default=None, max_length=20)
    alternate_phone: str | None = Field(default=None, max_length=20)
    website_url: str | None = Field(default=None, max_length=300)
    address_line_1: str | None = Field(default=None, max_length=250)
    address_line_2: str | None = Field(default=None, max_length=200)
    locality: str | None = Field(default=None, max_length=120)
    postal_code: str | None = Field(default=None, max_length=12)
    latitude: float | None = Field(default=None, ge=-90.0, le=90.0)
    longitude: float | None = Field(default=None, ge=-180.0, le=180.0)

    @field_validator("contact_phone", "alternate_phone")
    @classmethod
    def validate_phone(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip().replace(" ", "")
        if not cleaned:
            return None
        if not (cleaned.lstrip("+").isdigit() and 10 <= len(cleaned.lstrip("+")) <= 15):
            raise ValueError("Phone number must contain 10 to 15 digits.")
        return cleaned

    @field_validator("postal_code")
    @classmethod
    def validate_pin(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if cleaned and (len(cleaned) != 6 or not cleaned.isdigit()):
            raise ValueError("PIN code must be a valid 6-digit Karnataka postal code.")
        return cleaned or None


# ---------------------------------------------------------------------------
# Shared Output Schemas (Owner & Admin)
# ---------------------------------------------------------------------------


class BusinessCategoryRecord(BaseModel):
    id: str | None = None
    category_id: str
    category_slug: str
    category_name: str
    is_primary: bool = False
    verification_status: ApplicationStatusType = "draft"
    decision_reason: str | None = None
    reviewed_at: datetime | None = None
    details: dict[str, Any] = Field(default_factory=dict)


class BusinessImageRecord(BaseModel):
    id: str
    image_role: Literal["profile", "cover", "gallery"]
    secure_url: str
    alt_text: str | None = None
    sort_order: int = 0
    created_at: datetime | None = None


class BusinessDocumentRecord(BaseModel):
    id: str
    business_id: str
    media_asset_id: str | None = None
    category_id: str | None = None
    document_type: str
    document_label: str | None = None
    resource_type: Literal["image", "raw"]
    delivery_type: Literal["authenticated", "private"]
    filename: str
    mime_type: str | None = None
    bytes_size: int | None = None
    version_number: int = 1
    verification_status: DocumentVerificationEnum = "pending"
    rejection_reason: str | None = None
    verified_at: datetime | None = None
    uploaded_at: datetime | None = None


class BusinessVerificationHistoryRecord(BaseModel):
    id: str
    previous_status: BusinessVerificationEnum
    new_status: BusinessVerificationEnum
    previous_app_status: str | None = None
    new_app_status: str | None = None
    decision_action: str | None = None
    application_version: int | None = None
    category_id: str | None = None
    document_id: str | None = None
    reviewed_by: str
    reviewer_name: str | None = None
    review_notes: str | None = None
    rejection_reason: str | None = None
    reviewed_at: datetime


class BusinessApplicationVersionRecord(BaseModel):
    id: str
    version_number: int
    application_status: ApplicationStatusType
    submission_notes: str | None = None
    snapshot_data: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime


class OwnerNotificationRecord(BaseModel):
    id: str
    notification_type: str
    title: str
    body: str
    is_read: bool
    read_at: datetime | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime


class BusinessSummary(BaseModel):
    """Owned business summary with real status counts."""

    id: str
    registration_ref: str
    slug: str = ""
    business_name: str
    ownership_type: str | None = None
    district_id: str | None = None
    district_name: str | None = None
    locality: str | None = None
    verification_status: BusinessVerificationEnum
    application_status: ApplicationStatusType = "draft"
    publication_status: PublicationStatusEnum
    onboarding_completed: bool
    current_version: int = 1
    last_decision_reason: str | None = None
    registered_at: datetime | None = None
    submitted_at: datetime | None = None
    approved_at: datetime | None = None
    categories: list[BusinessCategoryRecord] = Field(default_factory=list)


class BusinessOwnerDetail(BaseModel):
    id: str
    registration_ref: str
    slug: str
    owner_user_id: str
    business_name: str
    ownership_type: str | None = None
    description: str | None = None
    contact_email: str | None = None
    contact_phone: str | None = None
    alternate_phone: str | None = None
    website_url: str | None = None
    verification_status: BusinessVerificationEnum
    application_status: ApplicationStatusType
    publication_status: PublicationStatusEnum
    onboarding_completed: bool
    current_version: int = 1
    last_decision_reason: str | None = None
    registered_at: datetime | None = None
    submitted_at: datetime | None = None
    under_review_at: datetime | None = None
    approved_at: datetime | None = None
    suspended_at: datetime | None = None
    location: dict[str, Any] = Field(default_factory=dict)
    categories: list[BusinessCategoryRecord] = Field(default_factory=list)
    images: list[BusinessImageRecord] = Field(default_factory=list)
    documents: list[BusinessDocumentRecord] = Field(default_factory=list)
    document_requirements: list[CategoryDocumentRequirementSchema] = Field(default_factory=list)
    verification_history: list[BusinessVerificationHistoryRecord] = Field(default_factory=list)
    versions: list[BusinessApplicationVersionRecord] = Field(default_factory=list)


class BusinessOnboardingStatusResponse(BaseModel):
    """Business owner onboarding & application readiness summary from real database records."""

    user_id: str
    account_status: str
    onboarding_required: bool
    onboarding_stage: Literal[
        "business_profile_required",
        "verification_pending",
        "approved_active",
        "action_required",
    ]
    total_owned_businesses: int = Field(ge=0)
    approved_businesses: int = Field(ge=0)
    draft_businesses: int = Field(default=0, ge=0)
    submitted_businesses: int = Field(default=0, ge=0)
    correction_required_businesses: int = Field(default=0, ge=0)
    suspended_businesses: int = Field(default=0, ge=0)
    unread_notifications: int = Field(default=0, ge=0)
    businesses: list[BusinessSummary] = Field(default_factory=list)
    next_phase_notice: str


# ---------------------------------------------------------------------------
# Administrator Verification Schemas
# ---------------------------------------------------------------------------


class AdminBusinessApplicationListItem(BaseModel):
    id: str
    registration_ref: str
    slug: str
    business_name: str
    owner_user_id: str
    owner_name: str | None = None
    owner_email: str | None = None
    district_name: str | None = None
    locality: str | None = None
    verification_status: BusinessVerificationEnum
    application_status: ApplicationStatusType
    publication_status: PublicationStatusEnum
    current_version: int = 1
    category_names: list[str] = Field(default_factory=list)
    document_count: int = 0
    pending_document_count: int = 0
    submitted_at: datetime | None = None
    registered_at: datetime | None = None
    last_decision_reason: str | None = None


class AdminBusinessListResponse(BaseModel):
    items: list[AdminBusinessApplicationListItem] = Field(default_factory=list)
    page: int = 1
    page_size: int = 12
    total: int = 0
    total_pages: int = 0
    status_counts: dict[str, int] = Field(default_factory=dict)


class AdminNoteRecord(BaseModel):
    id: str
    author_admin_id: str
    author_name: str | None = None
    note: str
    created_at: datetime


class AdminBusinessDetail(BusinessOwnerDetail):
    owner_name: str | None = None
    owner_email: str | None = None
    owner_phone: str | None = None
    admin_notes: list[AdminNoteRecord] = Field(default_factory=list)


class AdminDocumentDecisionRequest(BaseModel):
    decision: Literal["approved", "rejected"]
    rejection_reason: str | None = Field(default=None, max_length=600)
    internal_note: str | None = Field(default=None, max_length=1000)


class AdminCategoryDecisionRequest(BaseModel):
    decision: Literal["approved", "correction_required", "rejected", "suspended"]
    reason: str | None = Field(default=None, max_length=600)
    internal_note: str | None = Field(default=None, max_length=1000)


class AdminBusinessDecisionRequest(BaseModel):
    action: Literal[
        "start_review",
        "request_correction",
        "approve",
        "reject",
        "suspend",
        "reinstate",
    ]
    reason: str | None = Field(default=None, max_length=1000)
    internal_note: str | None = Field(default=None, max_length=1000)
    approved_category_ids: list[str] | None = None
