"""Supabase JWT verification and cryptographic token validation helpers."""

from dataclasses import dataclass
import logging
import time
from typing import Any

from fastapi import status
import jwt
from jwt import InvalidTokenError, PyJWKClient, PyJWKClientConnectionError, PyJWKClientError

from app.core.config import Settings, get_settings
from app.core.exceptions import AppException
from app.integrations.supabase import get_user_supabase_client

logger = logging.getLogger("oorunodi.security")

_ALLOWED_ASYMMETRIC_ALGS = ("ES256", "RS256")
_CLOCK_SKEW_LEEWAY_SECONDS = 30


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
    """Verify Supabase Auth access tokens via JWKS (ES256/RS256) or Supabase Auth fallback."""

    _shared_jwk_clients: dict[str, PyJWKClient] = {}

    def __init__(self, settings: Settings | None = None) -> None:
        self._settings = settings or get_settings()

    @property
    def expected_issuer(self) -> str:
        """Return expected Supabase Auth issuer URL."""
        if not self._settings.SUPABASE_URL:
            return ""
        base = str(self._settings.SUPABASE_URL).rstrip("/")
        return f"{base}/auth/v1"

    def _get_jwk_client(self, *, force_refresh: bool = False) -> PyJWKClient:
        jwks_url = f"{self.expected_issuer}/.well-known/jwks.json"
        if force_refresh or jwks_url not in self._shared_jwk_clients:
            self._shared_jwk_clients[jwks_url] = PyJWKClient(
                jwks_url,
                cache_keys=True,
                lifespan=3600,
                timeout=10,
            )
        return self._shared_jwk_clients[jwks_url]

    def _decode_asymmetric_jwt(self, token: str, alg: str) -> dict[str, Any]:
        expected_iss = self.expected_issuer
        try:
            signing_key = self._get_jwk_client().get_signing_key_from_jwt(token)
        except PyJWKClientConnectionError as exc:
            time.sleep(0.2)
            try:
                signing_key = self._get_jwk_client(force_refresh=True).get_signing_key_from_jwt(
                    token
                )
            except PyJWKClientConnectionError as retry_exc:
                logger.warning("Failed to reach Supabase JWKS endpoint after retry.")
                raise AppException(
                    message="Temporary authentication provider connection failure. Please retry.",
                    code="AUTH_PROVIDER_UNAVAILABLE",
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                ) from retry_exc
            except PyJWKClientError as retry_err:
                raise AppException(
                    message="Invalid or untrusted authentication token.",
                    code="INVALID_TOKEN",
                    status_code=status.HTTP_401_UNAUTHORIZED,
                ) from retry_err
        except PyJWKClientError:
            # Handle key rotation: refresh JWKS cache once before rejecting
            try:
                signing_key = self._get_jwk_client(force_refresh=True).get_signing_key_from_jwt(
                    token
                )
            except PyJWKClientConnectionError as exc:
                raise AppException(
                    message="Temporary authentication provider connection failure. Please retry.",
                    code="AUTH_PROVIDER_UNAVAILABLE",
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                ) from exc
            except PyJWKClientError as exc:
                raise AppException(
                    message="Invalid or untrusted authentication token.",
                    code="INVALID_TOKEN",
                    status_code=status.HTTP_401_UNAUTHORIZED,
                ) from exc

        return jwt.decode(
            token,
            signing_key.key,
            algorithms=[alg],
            audience="authenticated",
            issuer=expected_iss,
            leeway=_CLOCK_SKEW_LEEWAY_SECONDS,
            options={"require": ["sub", "exp", "aud", "iss"]},
        )

    def _verify_legacy_hs256_via_auth_server(self, token: str) -> dict[str, Any]:
        """Verify HS256 tokens via Supabase Auth get_user when shared secret is not configured."""
        if not self._settings.SUPABASE_URL or not self._settings.SUPABASE_PUBLISHABLE_KEY:
            raise AppException(
                message="Unsupported or unverified token signing algorithm.",
                code="INVALID_TOKEN_ALGORITHM",
                status_code=status.HTTP_401_UNAUTHORIZED,
            )
        try:
            client = get_user_supabase_client(token, self._settings)
            user_res = client.auth.get_user(token)
        except Exception as exc:
            logger.warning("Supabase Auth get_user verification failed (%s).", type(exc).__name__)
            raise AppException(
                message="Invalid or expired authentication token.",
                code="INVALID_TOKEN",
                status_code=status.HTTP_401_UNAUTHORIZED,
            ) from exc

        user = getattr(user_res, "user", None)
        if not user or not getattr(user, "id", None):
            raise AppException(
                message="Invalid or expired authentication token.",
                code="INVALID_TOKEN",
                status_code=status.HTTP_401_UNAUTHORIZED,
            )

        # Decode claims only to extract aal/amr/exp AFTER Supabase Auth confirmed token authenticity
        claims = jwt.decode(token, options={"verify_signature": False})
        if str(claims.get("sub") or "") != str(user.id):
            raise AppException(
                message="Token subject mismatch.",
                code="INVALID_TOKEN",
                status_code=status.HTTP_401_UNAUTHORIZED,
            )
        return claims

    def verify_access_token(self, token: str) -> VerifiedTokenClaims:
        """Validate signature, issuer, audience, and expiration of a Supabase JWT."""
        clean_token = token.strip() if token else ""
        if clean_token.lower().startswith("bearer "):
            clean_token = clean_token[7:].strip()

        if not clean_token:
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
            header = jwt.get_unverified_header(clean_token)
        except InvalidTokenError as exc:
            raise AppException(
                message="Malformed authentication token.",
                code="INVALID_TOKEN",
                status_code=status.HTTP_401_UNAUTHORIZED,
            ) from exc

        alg = str(header.get("alg") or "")
        expected_iss = self.expected_issuer or None

        try:
            if alg in _ALLOWED_ASYMMETRIC_ALGS and self._settings.SUPABASE_URL:
                payload = self._decode_asymmetric_jwt(clean_token, alg)
            elif alg == "HS256" and self._settings.SUPABASE_JWT_SECRET:
                decode_kwargs: dict[str, Any] = {
                    "algorithms": ["HS256"],
                    "audience": "authenticated",
                    "leeway": _CLOCK_SKEW_LEEWAY_SECONDS,
                    "options": {"require": ["sub", "exp", "aud"]},
                }
                if expected_iss:
                    decode_kwargs["issuer"] = expected_iss
                payload = jwt.decode(
                    clean_token,
                    self._settings.SUPABASE_JWT_SECRET.get_secret_value(),
                    **decode_kwargs,
                )
            elif alg == "HS256" and self._settings.SUPABASE_URL:
                payload = self._verify_legacy_hs256_via_auth_server(clean_token)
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
        except jwt.ImmatureSignatureError as exc:
            logger.warning("JWT rejected due to future iat/nbf beyond clock-skew tolerance.")
            raise AppException(
                message="Authentication token timestamp is invalid. Check system clock synchronization.",
                code="TOKEN_CLOCK_SKEW",
                status_code=status.HTTP_401_UNAUTHORIZED,
            ) from exc
        except AppException:
            raise
        except InvalidTokenError as exc:
            logger.warning("JWT validation failed (%s).", type(exc).__name__)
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
