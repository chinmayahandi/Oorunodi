"""Supabase client management, timeout configuration, and health monitoring."""

from dataclasses import dataclass
import logging
from typing import Literal

from fastapi import status
from supabase import Client, ClientOptions, create_client

from app.core.config import Settings, get_settings
from app.core.exceptions import AppException

logger = logging.getLogger("oorunodi.integrations.supabase")


@dataclass(frozen=True)
class IntegrationHealthResult:
    """Sanitized status summary for external infrastructure health checks."""

    configured: bool
    connected: bool
    status: Literal["not_configured", "connected", "unreachable"]


def get_service_supabase_client(settings: Settings | None = None) -> Client:
    """Create a backend-only service-role Supabase client with explicit timeouts."""
    cfg = settings or get_settings()
    if not cfg.SUPABASE_URL or not cfg.SUPABASE_SERVICE_ROLE_KEY:
        raise AppException(
            message="Supabase service connection is not configured.",
            code="SUPABASE_NOT_CONFIGURED",
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    options = ClientOptions(
        postgrest_client_timeout=cfg.DB_TIMEOUT_SECONDS,
        storage_client_timeout=cfg.DB_TIMEOUT_SECONDS,
        auto_refresh_token=False,
        persist_session=False,
    )
    return create_client(
        str(cfg.SUPABASE_URL),
        cfg.SUPABASE_SERVICE_ROLE_KEY.get_secret_value(),
        options=options,
    )


def get_user_supabase_client(access_token: str, settings: Settings | None = None) -> Client:
    """Create a user-scoped Supabase client that enforces PostgreSQL RLS policies."""
    cfg = settings or get_settings()
    if not cfg.SUPABASE_URL or not cfg.SUPABASE_PUBLISHABLE_KEY:
        raise AppException(
            message="Supabase public client configuration is unavailable.",
            code="SUPABASE_NOT_CONFIGURED",
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    options = ClientOptions(
        postgrest_client_timeout=cfg.DB_TIMEOUT_SECONDS,
        storage_client_timeout=cfg.DB_TIMEOUT_SECONDS,
        auto_refresh_token=False,
        persist_session=False,
        headers={"Authorization": f"Bearer {access_token}"},
    )
    return create_client(
        str(cfg.SUPABASE_URL),
        cfg.SUPABASE_PUBLISHABLE_KEY.get_secret_value(),
        options=options,
    )


def get_anon_supabase_client(settings: Settings | None = None) -> Client:
    """Create an anonymous RLS-enforced Supabase client for public read queries."""
    cfg = settings or get_settings()
    if not cfg.SUPABASE_URL or not cfg.SUPABASE_PUBLISHABLE_KEY:
        raise AppException(
            message="Supabase public client configuration is unavailable.",
            code="SUPABASE_NOT_CONFIGURED",
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    options = ClientOptions(
        postgrest_client_timeout=cfg.DB_TIMEOUT_SECONDS,
        storage_client_timeout=cfg.DB_TIMEOUT_SECONDS,
        auto_refresh_token=False,
        persist_session=False,
    )
    return create_client(
        str(cfg.SUPABASE_URL),
        cfg.SUPABASE_PUBLISHABLE_KEY.get_secret_value(),
        options=options,
    )


def check_supabase_health(settings: Settings | None = None) -> IntegrationHealthResult:
    """Verify live Supabase PostgreSQL connectivity without exposing credentials."""
    cfg = settings or get_settings()
    if not cfg.supabase_configured:
        return IntegrationHealthResult(
            configured=False,
            connected=False,
            status="not_configured",
        )

    try:
        client = get_service_supabase_client(cfg)
        client.table("supported_languages").select("code", count="exact").limit(1).execute()
        return IntegrationHealthResult(
            configured=True,
            connected=True,
            status="connected",
        )
    except Exception:
        logger.warning("Supabase connectivity health probe failed.")
        return IntegrationHealthResult(
            configured=True,
            connected=False,
            status="unreachable",
        )
