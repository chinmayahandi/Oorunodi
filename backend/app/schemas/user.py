"""Pydantic schemas for authenticated user, session, and tourist profiles."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator


class AuthSessionSummary(BaseModel):
    """Sanitized session assurance summary returned by /auth/session."""

    user_id: str
    email: str
    roles: list[str]
    account_status: str
    aal: str
    has_mfa: bool
    preferred_language: Literal["en", "kn"]


class UserProfileResponse(BaseModel):
    """Authenticated user profile representation."""

    id: str
    full_name: str
    email: str
    phone: str | None = None
    avatar_url: str | None = None
    preferred_language: Literal["en", "kn"] = "en"
    account_status: str
    roles: list[str] = Field(default_factory=list)
    created_at: datetime | None = None
    updated_at: datetime | None = None


class UserProfileUpdateRequest(BaseModel):
    """Allowed self-service profile fields (roles and account_status are never editable)."""

    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    phone: str | None = Field(default=None, pattern=r"^\+?[0-9]{10,15}$")
    preferred_language: Literal["en", "kn"] | None = None

    @field_validator("full_name")
    @classmethod
    def strip_full_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        stripped = value.strip()
        if len(stripped) < 2:
            raise ValueError("Full name must be at least 2 characters.")
        return stripped


class TouristProfileResponse(BaseModel):
    """Tourist-specific profile details."""

    user_id: str
    home_city: str | None = None
    home_state: str | None = None
    travel_interests: list[str] = Field(default_factory=list)
    emergency_contact_name: str | None = None
    emergency_contact_phone: str | None = None
    accessibility_notes: str | None = None
    updated_at: datetime | None = None


class TouristProfileUpdateRequest(BaseModel):
    """Updatable tourist profile attributes."""

    home_city: str | None = Field(default=None, max_length=100)
    home_state: str | None = Field(default=None, max_length=100)
    travel_interests: list[str] | None = Field(default=None, max_length=12)
    emergency_contact_name: str | None = Field(default=None, max_length=120)
    emergency_contact_phone: str | None = Field(default=None, pattern=r"^\+?[0-9]{10,15}$")
    accessibility_notes: str | None = Field(default=None, max_length=500)
