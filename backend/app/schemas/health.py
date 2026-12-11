"""Schemas for root metadata and health check endpoints."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class RootInfo(BaseModel):
    """Root API discovery metadata."""

    name: str
    title: str
    version: str
    environment: str
    region_scope: str
    api_v1_prefix: str
    docs_url: str | None
    health_url: str


class HealthStatus(BaseModel):
    """Backend service health monitoring payload (never leaks secrets or URLs)."""

    status: Literal["healthy", "degraded"]
    service: str
    version: str
    environment: str
    uptime_seconds: float = Field(ge=0.0)
    checked_at: datetime
    integrations_configured: dict[str, bool]
    integration_statuses: dict[str, Literal["not_configured", "connected", "unreachable"]] = Field(
        default_factory=dict
    )
