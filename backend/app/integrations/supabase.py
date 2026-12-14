"""Supabase client management, HTTP connection pooling, timeout config, and health checks."""

from dataclasses import dataclass
from functools import lru_cache
import hashlib
import logging
import time
from typing import Callable, Literal, TypeVar

from fastapi import status
import httpx
from supabase import Client, ClientOptions, create_client

from app.core.config import Settings, get_settings
from app.core.exceptions import AppException

logger = logging.getLogger("oorunodi.integrations.supabase")
_T = TypeVar("_T")

_TRANSIENT_HTTPX_ERRORS = (
    httpx.ConnectTimeout,
    httpx.ConnectError,
    httpx.RemoteProtocolError,
    httpx.ReadTimeout,
    OSError,
)


@dataclass(frozen=True)
class IntegrationHealthResult:
    """Sanitized status summary for external infrastructure health checks."""

    configured: bool
    connected: bool
    status: Literal["not_configured", "connected", "unreachable"]


@lru_cache(maxsize=8)
def _cached_client(url: str, key: str, timeout: float, _key_digest: str) -> Client:
    """Reuse persistent Supabase httpx client pools with HTTP/1.1 keepalive hygiene and connect retries."""
    transport = httpx.HTTPTransport(retries=2)
    http_client = httpx.Client(
        http2=False,
        transport=transport,
        timeout=httpx.Timeout(connect=10.0, read=timeout, write=timeout, pool=10.0),
        limits=httpx.Limits(
            max_connections=40,
            max_keepalive_connections=15,
            keepalive_expiry=15.0,
        ),
    )
    options = ClientOptions(
        httpx_client=http_client,
        auto_refresh_token=False,
        persist_session=False,
    )
    return create_client(url, key, options=options)


def clear_supabase_client_cache() -> None:
    """Clear pooled Supabase clients (intended for tests, stale sockets, or config reloads)."""
    _cached_client.cache_clear()


def execute_supabase_retry(fn: Callable[[], _T], *, retries: int = 1) -> _T:
    """Execute a read/idempotent Supabase call with bounded transient socket recovery."""
    last_exc: BaseException | None = None
    for attempt in range(retries + 1):
        try:
            return fn()
        except _TRANSIENT_HTTPX_ERRORS as exc:
            last_exc = exc
            logger.warning(
                "Transient Supabase transport failure on attempt %d (%s).",
                attempt + 1,
                type(exc).__name__,
            )
            clear_supabase_client_cache()
            if attempt < retries:
                time.sleep(0.15 * (attempt + 1))
    assert last_exc is not None
    raise last_exc


def get_service_supabase_client(settings: Settings | None = None) -> Client:
    """Return a pooled backend-only service-role Supabase client with explicit timeouts."""
    cfg = settings or get_settings()
    if not cfg.SUPABASE_URL or not cfg.SUPABASE_SERVICE_ROLE_KEY:
        raise AppException(
            message="Supabase service connection is not configured.",
            code="SUPABASE_NOT_CONFIGURED",
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    url = str(cfg.SUPABASE_URL)
    key = cfg.SUPABASE_SERVICE_ROLE_KEY.get_secret_value()
    digest = hashlib.sha256(key.encode("utf-8")).hexdigest()[:16]
    return _cached_client(url, key, float(cfg.DB_TIMEOUT_SECONDS), digest)


def get_user_supabase_client(access_token: str, settings: Settings | None = None) -> Client:
    """Create a user-scoped Supabase client that enforces PostgreSQL RLS policies."""
    cfg = settings or get_settings()
    if not cfg.SUPABASE_URL or not cfg.SUPABASE_PUBLISHABLE_KEY:
        raise AppException(
            message="Supabase public client configuration is unavailable.",
            code="SUPABASE_NOT_CONFIGURED",
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    http_client = httpx.Client(
        http2=False,
        transport=httpx.HTTPTransport(retries=2),
        timeout=httpx.Timeout(
            connect=10.0,
            read=float(cfg.DB_TIMEOUT_SECONDS),
            write=float(cfg.DB_TIMEOUT_SECONDS),
            pool=10.0,
        ),
    )
    options = ClientOptions(
        httpx_client=http_client,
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
    """Return a pooled anonymous RLS-enforced Supabase client for public read queries."""
    cfg = settings or get_settings()
    if not cfg.SUPABASE_URL or not cfg.SUPABASE_PUBLISHABLE_KEY:
        raise AppException(
            message="Supabase public client configuration is unavailable.",
            code="SUPABASE_NOT_CONFIGURED",
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    url = str(cfg.SUPABASE_URL)
    key = cfg.SUPABASE_PUBLISHABLE_KEY.get_secret_value()
    digest = hashlib.sha256(key.encode("utf-8")).hexdigest()[:16]
    return _cached_client(url, key, float(cfg.DB_TIMEOUT_SECONDS), digest)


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
