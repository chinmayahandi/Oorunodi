"""Health check endpoints for API v1."""

from datetime import datetime, timezone
import time

from fastapi import APIRouter, Request

from app.core.config import get_settings
from app.schemas.health import HealthStatus
from app.schemas.response import APIResponse
from app.utils.response import success_response

router = APIRouter(tags=["Health"])

_PROCESS_START_MONOTONIC = time.monotonic()


def build_health_payload() -> HealthStatus:
    """Construct current service health metadata."""
    settings = get_settings()
    uptime = round(time.monotonic() - _PROCESS_START_MONOTONIC, 3)
    return HealthStatus(
        status="healthy",
        service=settings.APP_NAME,
        version=settings.APP_VERSION,
        environment=settings.APP_ENV,
        uptime_seconds=uptime,
        checked_at=datetime.now(timezone.utc),
        integrations_configured=settings.integration_readiness,
    )


@router.get(
    "/health",
    response_model=APIResponse[HealthStatus],
    summary="Service Health Check",
    description="Verify that the OoruNodi FastAPI backend is running and responsive.",
)
async def health_check(request: Request) -> APIResponse[HealthStatus]:
    """Return standardized health check status for frontend and monitoring probes."""
    return success_response(
        request=request,
        data=build_health_payload(),
        message="OoruNodi API is healthy.",
    )
