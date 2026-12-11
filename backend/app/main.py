"""OoruNodi FastAPI application entrypoint."""

from contextlib import asynccontextmanager
import logging
from typing import AsyncIterator

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.health import build_health_payload
from app.api.v1.router import api_v1_router
from app.core.config import get_settings
from app.core.exceptions import register_exception_handlers
from app.core.logging import configure_logging
from app.middleware.request_logging import RequestLoggingMiddleware
from app.schemas.health import HealthStatus, RootInfo
from app.schemas.response import APIResponse
from app.utils.response import success_response

settings = get_settings()
configure_logging(log_level=settings.LOG_LEVEL, is_production=settings.is_production)
logger = logging.getLogger("oorunodi.main")


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Log startup and shutdown lifecycle events cleanly."""
    logger.info(
        "Starting %s v%s in %s mode (prefix=%s)",
        settings.APP_NAME,
        settings.APP_VERSION,
        settings.APP_ENV,
        settings.API_V1_PREFIX,
    )
    yield
    logger.info("Shutting down %s", settings.APP_NAME)


def create_application() -> FastAPI:
    """Create and configure the FastAPI application instance."""
    app_settings = get_settings()
    docs_url = None if app_settings.is_production else "/docs"
    redoc_url = None if app_settings.is_production else "/redoc"
    openapi_url = None if app_settings.is_production else "/openapi.json"

    application = FastAPI(
        title=f"{app_settings.APP_NAME} API",
        description="Smart Local Tourism Business Portal — Karnataka, India (Phase 1 Foundation)",
        version=app_settings.APP_VERSION,
        docs_url=docs_url,
        redoc_url=redoc_url,
        openapi_url=openapi_url,
        lifespan=lifespan,
    )

    # CORS configuration for frontend communication
    application.add_middleware(
        CORSMiddleware,
        allow_origins=app_settings.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["*"],
        expose_headers=["X-Request-ID"],
    )

    # Request ID & structured HTTP access logging
    application.add_middleware(RequestLoggingMiddleware)

    # Global exception handlers
    register_exception_handlers(application, app_settings)

    # Versioned API routes
    application.include_router(api_v1_router, prefix=app_settings.API_V1_PREFIX)

    @application.get(
        "/",
        response_model=APIResponse[RootInfo],
        tags=["System"],
        summary="Root API Endpoint",
        description="Returns OoruNodi API metadata, documentation URLs, and health check route.",
    )
    async def read_root(request: Request) -> APIResponse[RootInfo]:
        info = RootInfo(
            name=app_settings.APP_NAME,
            title="Smart Local Tourism Business Portal",
            version=app_settings.APP_VERSION,
            environment=app_settings.APP_ENV,
            region_scope="Karnataka, India",
            api_v1_prefix=app_settings.API_V1_PREFIX,
            docs_url=docs_url,
            health_url=f"{app_settings.API_V1_PREFIX}/health",
        )
        return success_response(
            request=request,
            data=info,
            message="Welcome to the OoruNodi API.",
        )

    @application.get(
        "/health",
        response_model=APIResponse[HealthStatus],
        tags=["Health"],
        summary="Root Health Check",
        description="Convenience root health endpoint mirroring /api/v1/health.",
    )
    async def root_health(request: Request) -> APIResponse[HealthStatus]:
        return success_response(
            request=request,
            data=build_health_payload(),
            message="OoruNodi API is healthy.",
        )

    return application


app = create_application()
