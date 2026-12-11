"""Standardized API response and error schemas for OoruNodi."""

from datetime import datetime, timezone
from typing import Any, Generic, TypeVar

from pydantic import BaseModel, Field

T = TypeVar("T")


class ResponseMeta(BaseModel):
    """Metadata attached to every API response."""

    request_id: str = Field(description="Unique identifier for request tracing")
    timestamp: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        description="UTC timestamp when the response was generated",
    )
    version: str = Field(description="Backend API application version")


class ErrorDetail(BaseModel):
    """Structured error payload for failed API requests."""

    code: str = Field(description="Machine-readable error code")
    message: str = Field(description="Safe human-readable error message")
    details: Any | None = Field(
        default=None,
        description="Optional validation or debug details (sanitized in production)",
    )


class APIResponse(BaseModel, Generic[T]):
    """Standardized envelope for successful API responses."""

    success: bool = True
    message: str
    data: T
    meta: ResponseMeta


class ErrorResponse(BaseModel):
    """Standardized envelope for error API responses."""

    success: bool = False
    error: ErrorDetail
    meta: ResponseMeta
