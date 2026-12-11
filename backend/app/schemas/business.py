"""Pydantic schemas for business owner account and onboarding status."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class BusinessSummary(BaseModel):
    """Owned business summary (Phase 2 account foundation)."""

    id: str
    registration_ref: str
    business_name: str
    verification_status: Literal["draft", "pending", "approved", "rejected", "suspended"]
    publication_status: Literal["draft", "published", "unpublished", "archived"]
    onboarding_completed: bool
    registered_at: datetime | None = None


class BusinessOnboardingStatusResponse(BaseModel):
    """Business owner onboarding readiness response."""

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
    businesses: list[BusinessSummary] = Field(default_factory=list)
    next_phase_notice: str
