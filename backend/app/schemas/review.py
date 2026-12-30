"""Pydantic schemas for verified booking-based reviews, rating distributions, responses, and moderation."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class ReviewImageInput(BaseModel):
    """Cloudinary-hosted review photo metadata."""

    cloudinary_asset_id: str = Field(..., min_length=3, max_length=200)
    cloudinary_public_id: str = Field(..., min_length=3, max_length=255)
    secure_url: str = Field(..., min_length=10, max_length=500)


class ReviewImageOut(BaseModel):
    """Published review photo reference."""

    id: str
    secure_url: str
    sort_order: int = 0


class ReviewCreateRequest(BaseModel):
    """Submit a verified review for an eligible completed booking."""

    booking_id: str = Field(..., min_length=3, max_length=80)
    rating: int = Field(..., ge=1, le=5)
    title: str = Field(..., min_length=2, max_length=120)
    comment: str = Field(..., min_length=10, max_length=2000)
    images: list[ReviewImageInput] = Field(default_factory=list, max_length=4)


class ReviewUpdateRequest(BaseModel):
    """Tourist update for their own existing review."""

    rating: int | None = Field(default=None, ge=1, le=5)
    title: str | None = Field(default=None, min_length=2, max_length=120)
    comment: str | None = Field(default=None, min_length=10, max_length=2000)


class BusinessReviewResponseRequest(BaseModel):
    """Partner response to an owned business's review."""

    response_text: str = Field(..., min_length=2, max_length=1500)


class AdminReviewModerateRequest(BaseModel):
    """MFA-verified administrator moderation action for abusive or fraudulent reviews."""

    moderation_status: Literal["published", "hidden", "removed"]
    reason: str = Field(..., min_length=3, max_length=500)


class RatingSummaryOut(BaseModel):
    """Computed aggregate ratings strictly from genuine published reviews (never faked)."""

    average_rating: float = 0.0
    total_reviews: int = 0
    distribution: dict[str, int] = Field(
        default_factory=lambda: {"5": 0, "4": 0, "3": 0, "2": 0, "1": 0}
    )


class ReviewOut(BaseModel):
    """Hydrated verified review payload."""

    id: str
    booking_id: str
    booking_ref: str | None = None
    tourist_user_id: str
    reviewer_name: str | None = None
    business_id: str
    business_name: str | None = None
    service_id: str
    service_title: str | None = None
    service_slug: str | None = None
    rating: int
    title: str | None = None
    comment: str | None = None
    is_published: bool = True
    is_sandbox_booking: bool = True
    moderation_status: str = "published"
    moderation_reason: str | None = None
    images: list[ReviewImageOut] = Field(default_factory=list)
    business_response: str | None = None
    business_responded_at: datetime | None = None
    created_at: datetime
    updated_at: datetime


class EligibleReviewBookingOut(BaseModel):
    """Completed, captured booking eligible for a tourist review."""

    booking_id: str
    booking_ref: str
    service_id: str
    service_title: str
    business_id: str
    business_name: str
    service_start_date: str | None = None
    is_test_mode: bool = True
    already_reviewed: bool = False


class PaginatedReviewsResponse(BaseModel):
    """Paginated reviews alongside live calculated rating summary."""

    summary: RatingSummaryOut
    items: list[ReviewOut]
    total: int
    page: int
    page_size: int
    total_pages: int


class ReviewModerationHistoryOut(BaseModel):
    """Audit entry for administrator review moderation actions."""

    id: str
    review_id: str
    actor_user_id: str
    action: str
    previous_status: str
    new_status: str
    reason: str
    created_at: datetime
