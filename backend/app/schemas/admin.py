"""Pydantic schemas for MFA-protected administrator verification endpoints."""

from pydantic import BaseModel


class AdminAccessSummary(BaseModel):
    """Sanitized administrator identity and assurance metadata."""

    user_id: str
    email: str
    full_name: str
    roles: list[str]
    aal: str
    mfa_verified: bool
    access_granted: bool
