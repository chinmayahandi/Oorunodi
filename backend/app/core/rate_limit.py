"""In-memory sliding-window rate limiter for auth, admin, and upload endpoints."""

from collections import defaultdict, deque
from threading import Lock
import time

from fastapi import Request, status

from app.core.exceptions import AppException


class SlidingWindowRateLimiter:
    """Thread-safe per-client rate limiter for sensitive API routes."""

    def __init__(self, max_requests: int, window_seconds: int, scope: str) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self.scope = scope
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def _client_key(self, request: Request) -> str:
        forwarded = request.headers.get("X-Forwarded-For", "").split(",")[0].strip()
        host = forwarded or (request.client.host if request.client else "unknown")
        return f"{self.scope}:{host}"

    def check(self, request: Request) -> None:
        """Record request hit and raise HTTP 429 when limit is exceeded."""
        key = self._client_key(request)
        now = time.monotonic()
        cutoff = now - self.window_seconds

        with self._lock:
            bucket = self._hits[key]
            while bucket and bucket[0] < cutoff:
                bucket.popleft()

            if len(bucket) >= self.max_requests:
                raise AppException(
                    message="Too many requests. Please wait before retrying.",
                    code="RATE_LIMITED",
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                )

            bucket.append(now)

    def reset(self) -> None:
        """Clear stored rate-limit counters (useful in test isolation)."""
        with self._lock:
            self._hits.clear()


auth_rate_limiter = SlidingWindowRateLimiter(max_requests=30, window_seconds=60, scope="auth")
admin_rate_limiter = SlidingWindowRateLimiter(max_requests=15, window_seconds=60, scope="admin")
upload_rate_limiter = SlidingWindowRateLimiter(max_requests=20, window_seconds=60, scope="upload")
