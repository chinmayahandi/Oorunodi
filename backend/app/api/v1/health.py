"""Health check endpoints for API v1."""

from datetime import datetime, timezone
import time

from fastapi import APIRouter, Request

from app.core.config import get_settings
from app.integrations.cloudinary import check_cloudinary_health
from app.integrations.supabase import check_supabase_health
from app.schemas.health import HealthStatus
from app.schemas.response import APIResponse
from app.utils.response import success_response

router = APIRouter(tags=["Health"])

_PROCESS_START_MONOTONIC = time.monotonic()


def build_health_payload() -> HealthStatus:
    """Construct service health metadata and verify configured integrations."""
    settings = get_settings()
    uptime = round(time.monotonic() - _PROCESS_START_MONOTONIC, 3)

    supabase_health = check_supabase_health(settings)
    cloudinary_health = check_cloudinary_health(settings)

    overall_status = (
        "degraded"
        if (supabase_health.configured and not supabase_health.connected)
        or (cloudinary_health.configured and not cloudinary_health.connected)
        else "healthy"
    )

    return HealthStatus(
        status=overall_status,
        service=settings.APP_NAME,
        version=settings.APP_VERSION,
        environment=settings.APP_ENV,
        uptime_seconds=uptime,
        checked_at=datetime.now(timezone.utc),
        integrations_configured=settings.integration_readiness,
        integration_statuses={
            "supabase": supabase_health.status,
            "cloudinary": cloudinary_health.status,
        },
    )


@router.get(
    "/health",
    response_model=APIResponse[HealthStatus],
    summary="Service Health Check",
    description="Verify that the OoruNodi FastAPI backend and configured integrations are healthy.",
)
async def health_check(request: Request) -> APIResponse[HealthStatus]:
    """Return standardized health check status without leaking credentials."""
    return success_response(
        request=request,
        data=build_health_payload(),
        message="OoruNodi API is healthy.",
    )
