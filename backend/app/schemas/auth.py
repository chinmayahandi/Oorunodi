"""Pydantic request and response schemas for FastAPI-orchestrated authentication email flows."""

import re
from typing import Literal

from pydantic import BaseModel, EmailStr, Field, field_validator

_PHONE_RE = re.compile(r"^\+?[0-9]{10,15}$")


class PublicRegisterRequest(BaseModel):
    """Validated tourist or business owner registration payload."""

    full_name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    phone: str | None = Field(default=None, max_length=24)
    password: str = Field(min_length=8, max_length=128)
    preferred_language: Literal["en", "kn"] = "en"
    role: Literal["tourist", "business_owner"]
    terms_accepted: Literal[True]
    captcha_token: str | None = Field(default=None, max_length=2048)

    @field_validator("full_name")
    @classmethod
    def clean_full_name(cls, value: str) -> str:
        cleaned = " ".join(value.split())
        if len(cleaned) < 2:
            raise ValueError("Full name must contain at least 2 characters.")
        return cleaned

    @field_validator("phone")
    @classmethod
    def normalize_phone(cls, value: str | None) -> str | None:
        if value is None:
            return None
        compact = re.sub(r"[\s-]+", "", value.strip())
        if not compact:
            return None
        if not _PHONE_RE.match(compact):
            raise ValueError("Enter a valid phone number with 10 to 15 digits.")
        return compact

    @field_validator("password")
    @classmethod
    def validate_password_strength(cls, value: str) -> str:
        if len(value) < 8:
            raise ValueError("Password must be at least 8 characters.")
        if not any(c.isupper() for c in value):
            raise ValueError("Password must include an uppercase letter.")
        if not any(c.islower() for c in value):
            raise ValueError("Password must include a lowercase letter.")
        if not any(c.isdigit() for c in value):
            raise ValueError("Password must include a number.")
        return value


class PublicRegisterResponse(BaseModel):
    """Sanitized registration outcome (never returns auth tokens or passwords)."""

    user_id: str
    email: EmailStr
    role: Literal["tourist", "business_owner"]
    requires_email_verification: bool = True
    verification_email_status: str


class EmailActionRequest(BaseModel):
    """Email action payload for verification resend and password recovery."""

    email: EmailStr
    captcha_token: str | None = Field(default=None, max_length=2048)


class EmailChangeRequest(BaseModel):
    """Authenticated user email-change verification request."""

    new_email: EmailStr
    captcha_token: str | None = Field(default=None, max_length=2048)


class AdminInvitationRequest(BaseModel):
    """MFA-protected administrator invitation payload."""

    email: EmailStr
    full_name: str = Field(min_length=2, max_length=100)
