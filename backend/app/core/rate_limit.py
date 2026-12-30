"""Sliding-window per-IP & per-account rate limiters and optional Turnstile CAPTCHA verifier."""

from collections import defaultdict, deque
import logging
from threading import Lock
import time

from fastapi import Request, status
import httpx

from app.core.config import Settings, get_settings
from app.core.exceptions import AppException

logger = logging.getLogger("oorunodi.rate_limit")


class SlidingWindowRateLimiter:
    """Thread-safe per-client & per-account rate limiter for sensitive API routes."""

    def __init__(self, max_requests: int, window_seconds: int, scope: str) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self.scope = scope
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def _client_key(self, request: Request) -> str:
        forwarded = request.headers.get("X-Forwarded-For", "").split(",")[0].strip()
        host = forwarded or (request.client.host if request.client else "unknown")
        return f"{self.scope}:ip:{host}"

    def check_key(self, key: str, *, max_requests: int | None = None, window_seconds: int | None = None) -> None:
        """Enforce a sliding window limit for an arbitrary key (e.g., IP or normalized email)."""
        limit = max_requests if max_requests is not None else self.max_requests
        window = window_seconds if window_seconds is not None else self.window_seconds
        now = time.monotonic()
        cutoff = now - window

        with self._lock:
            bucket = self._hits[key]
            while bucket and bucket[0] < cutoff:
                bucket.popleft()

            if len(bucket) >= limit:
                raise AppException(
                    message="Too many requests. Please wait a few minutes before retrying.",
                    code="RATE_LIMITED",
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                )

            bucket.append(now)

    def check(self, request: Request) -> None:
        """Record request hit by client IP and raise HTTP 429 when limit is exceeded."""
        self.check_key(self._client_key(request))

    def check_ai_limit(self, request: Request, user_id: str | None, settings: Settings | None = None) -> None:
        """Enforce hourly per-user/IP rate limits for Gemini AI requests."""
        cfg = settings or get_settings()
        key = f"{self.scope}:user:{user_id}" if user_id else self._client_key(request)
        self.check_key(
            key,
            max_requests=cfg.AI_RATE_LIMIT_PER_HOUR,
            window_seconds=3600,
        )

    def check_auth_email_abuse(self, request: Request, account_email: str, settings: Settings | None = None) -> None:
        """Enforce configurable per-IP and per-account limits on auth email triggers."""
        cfg = settings or get_settings()
        ip_key = self._client_key(request)
        acct_key = f"{self.scope}:acct:{account_email.strip().lower()}"
        self.check_key(
            ip_key,
            max_requests=cfg.AUTH_EMAIL_PER_IP_LIMIT,
            window_seconds=cfg.AUTH_EMAIL_WINDOW_SECONDS,
        )
        self.check_key(
            acct_key,
            max_requests=cfg.AUTH_EMAIL_PER_ACCOUNT_LIMIT,
            window_seconds=cfg.AUTH_EMAIL_WINDOW_SECONDS,
        )

    def reset(self) -> None:
        """Clear stored rate-limit counters (useful in test isolation)."""
        with self._lock:
            self._hits.clear()


def verify_captcha_if_enabled(
    *,
    captcha_token: str | None,
    remote_ip: str | None,
    settings: Settings | None = None,
) -> None:
    """Verify Cloudflare Turnstile token when CAPTCHA_ENABLED=true on the server."""
    cfg = settings or get_settings()
    if not cfg.CAPTCHA_ENABLED:
        return

    if not cfg.TURNSTILE_SECRET_KEY:
        raise AppException(
            message="Abuse verification is temporarily unavailable.",
            code="CAPTCHA_NOT_CONFIGURED",
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        )
    if not captcha_token or not captcha_token.strip():
        raise AppException(
            message="Please complete the verification challenge before continuing.",
            code="CAPTCHA_REQUIRED",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    try:
        resp = httpx.post(
            "https://challenges.cloudflare.com/turnstile/v0/siteverify",
            data={
                "secret": cfg.TURNSTILE_SECRET_KEY.get_secret_value(),
                "response": captcha_token.strip(),
                "remoteip": remote_ip or "",
            },
            timeout=5.0,
        )
        outcome = resp.json() if resp.status_code == 200 else {}
        if not outcome.get("success"):
            raise AppException(
                message="Verification challenge could not be validated. Please retry.",
                code="CAPTCHA_INVALID",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
    except AppException:
        raise
    except Exception as exc:
        logger.warning("Turnstile verification request failed (%s)", type(exc).__name__)
        raise AppException(
            message="Could not verify request challenge. Please try again.",
            code="CAPTCHA_UNAVAILABLE",
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        ) from exc


auth_rate_limiter = SlidingWindowRateLimiter(max_requests=30, window_seconds=60, scope="auth")
auth_email_rate_limiter = SlidingWindowRateLimiter(max_requests=15, window_seconds=900, scope="auth_email")
admin_rate_limiter = SlidingWindowRateLimiter(max_requests=60, window_seconds=60, scope="admin")
upload_rate_limiter = SlidingWindowRateLimiter(max_requests=20, window_seconds=60, scope="upload")
public_rate_limiter = SlidingWindowRateLimiter(max_requests=180, window_seconds=60, scope="public")
