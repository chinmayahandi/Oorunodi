"""Supabase JWT verification and cryptographic token validation helpers."""

from dataclasses import dataclass
from typing import Any

from fastapi import status
import jwt
from jwt import InvalidTokenError, PyJWKClient

from app.core.config import Settings, get_settings
from app.core.exceptions import AppException


@dataclass(frozen=True)
class VerifiedTokenClaims:
    """Validated claims extracted from a Supabase access token."""

    user_id: str
    email: str | None
    aal: str
    amr_methods: tuple[str, ...]
    session_id: str | None
    issuer: str
    audience: str
    expires_at: int


class SupabaseJWTVerifier:
    """Verify Supabase Auth access tokens via JWKS (RS256/ES256) or optional HS256 secret."""

    def __init__(self, settings: Settings | None = None) -> None:
        self._settings = settings or get_settings()
        self._jwk_client: PyJWKClient | None = None

    @property
    def expected_issuer(self) -> str:
        """Return expected Supabase Auth issuer URL."""
        if not self._settings.SUPABASE_URL:
            return ""
        base = str(self._settings.SUPABASE_URL).rstrip("/")
        return f"{base}/auth/v1"

    def _get_jwk_client(self) -> PyJWKClient:
        if self._jwk_client is None:
            jwks_url = f"{self.expected_issuer}/.well-known/jwks.json"
            self._jwk_client = PyJWKClient(jwks_url, cache_keys=True, timeout=5)
        return self._jwk_client

    def verify_access_token(self, token: str) -> VerifiedTokenClaims:
        """Validate signature, issuer, audience, and expiration of a Supabase JWT."""
        if not token or not token.strip():
            raise AppException(
                message="Authentication token is missing.",
                code="MISSING_TOKEN",
                status_code=status.HTTP_401_UNAUTHORIZED,
            )

        if not self._settings.SUPABASE_URL and not self._settings.SUPABASE_JWT_SECRET:
            raise AppException(
                message="Authentication verification is not configured on the server.",
                code="AUTH_NOT_CONFIGURED",
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        try:
            header = jwt.get_unverified_header(token)
        except InvalidTokenError as exc:
            raise AppException(
                message="Malformed authentication token.",
                code="INVALID_TOKEN",
                status_code=status.HTTP_401_UNAUTHORIZED,
            ) from exc

        alg = header.get("alg", "")
        expected_iss = self.expected_issuer or None

        try:
            if alg in ("ES256", "RS256") and self._settings.SUPABASE_URL:
                signing_key = self._get_jwk_client().get_signing_key_from_jwt(token)
                payload: dict[str, Any] = jwt.decode(
                    token,
                    signing_key.key,
                    algorithms=[alg],
                    audience="authenticated",
                    issuer=expected_iss,
                    options={"require": ["sub", "exp", "aud", "iss"]},
                )
            elif alg == "HS256" and self._settings.SUPABASE_JWT_SECRET:
                decode_kwargs: dict[str, Any] = {
                    "algorithms": ["HS256"],
                    "audience": "authenticated",
                    "options": {"require": ["sub", "exp", "aud"]},
                }
                if expected_iss:
                    decode_kwargs["issuer"] = expected_iss
                payload = jwt.decode(
                    token,
                    self._settings.SUPABASE_JWT_SECRET.get_secret_value(),
                    **decode_kwargs,
                )
            else:
                raise AppException(
                    message="Unsupported or unverified token signing algorithm.",
                    code="INVALID_TOKEN_ALGORITHM",
                    status_code=status.HTTP_401_UNAUTHORIZED,
                )
        except jwt.ExpiredSignatureError as exc:
            raise AppException(
                message="Your session has expired. Please sign in again.",
                code="TOKEN_EXPIRED",
                status_code=status.HTTP_401_UNAUTHORIZED,
            ) from exc
        except AppException:
            raise
        except InvalidTokenError as exc:
            raise AppException(
                message="Invalid or untrusted authentication token.",
                code="INVALID_TOKEN",
                status_code=status.HTTP_401_UNAUTHORIZED,
            ) from exc

        raw_amr = payload.get("amr") or []
        amr_methods = tuple(
            str(entry.get("method"))
            for entry in raw_amr
            if isinstance(entry, dict) and entry.get("method")
        )

        return VerifiedTokenClaims(
            user_id=str(payload["sub"]),
            email=payload.get("email"),
            aal=str(payload.get("aal") or "aal1"),
            amr_methods=amr_methods,
            session_id=payload.get("session_id"),
            issuer=str(payload.get("iss") or ""),
            audience=str(payload.get("aud") or ""),
            expires_at=int(payload["exp"]),
        )
