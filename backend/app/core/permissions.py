"""Centralized authentication, account status, RBAC, and admin MFA dependencies."""

from dataclasses import dataclass
import logging
from typing import Callable

from fastapi import Depends, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.exceptions import AppException
from app.core.security import SupabaseJWTVerifier, VerifiedTokenClaims
from app.repositories.user_repository import UserRepository

bearer_scheme = HTTPBearer(auto_error=False)
logger = logging.getLogger("oorunodi.permissions")


@dataclass(frozen=True)
class AuthenticatedUser:
    """Trusted server-resolved identity, status, and database roles."""

    user_id: str
    email: str
    full_name: str
    phone: str | None
    avatar_url: str | None
    preferred_language: str
    account_status: str
    roles: tuple[str, ...]
    aal: str
    amr_methods: tuple[str, ...]
    access_token: str

    @property
    def has_mfa(self) -> bool:
        """Return True when the session completed multi-factor authentication (aal2)."""
        return self.aal == "aal2"

    def has_role(self, role: str) -> bool:
        """Check whether the user holds the specified active database role."""
        return role in self.roles


def get_jwt_verifier() -> SupabaseJWTVerifier:
    """Dependency provider for Supabase JWT verification."""
    return SupabaseJWTVerifier()


def get_user_repository() -> UserRepository:
    """Dependency provider for user/profile/role database queries."""
    return UserRepository()


def get_token_claims(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    verifier: SupabaseJWTVerifier = Depends(get_jwt_verifier),
) -> tuple[str, VerifiedTokenClaims]:
    """Extract and cryptographically validate the Bearer Supabase JWT."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise AppException(
            message="Authentication credentials were not provided.",
            code="UNAUTHENTICATED",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )
    claims = verifier.verify_access_token(credentials.credentials)
    return credentials.credentials, claims


def get_current_user(
    request: Request,
    token_and_claims: tuple[str, VerifiedTokenClaims] = Depends(get_token_claims),
    user_repo: UserRepository = Depends(get_user_repository),
) -> AuthenticatedUser:
    """Resolve authenticated user profile and active roles from Supabase PostgreSQL."""
    access_token, claims = token_and_claims
    try:
        record = user_repo.get_user_security_context(claims.user_id)
    except AppException:
        raise
    except Exception as exc:
        logger.warning("Database lookup failed in get_current_user (%s).", type(exc).__name__)
        raise AppException(
            message="Temporary database connection failure while verifying your account.",
            code="DATABASE_UNAVAILABLE",
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        ) from exc

    if record is None:
        # Controlled profile reconciliation for verified Auth users missing a profile row
        reconcile = getattr(user_repo, "reconcile_missing_profile", None)
        if callable(reconcile):
            try:
                record = reconcile(claims.user_id)
            except Exception as exc:
                logger.warning("Profile reconciliation failed (%s).", type(exc).__name__)
                record = None

    if record is None:
        raise AppException(
            message="Account profile setup is incomplete. Please contact support or verify your account.",
            code="PROFILE_NOT_FOUND",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    roles = tuple(record.get("roles") or ())
    if not roles:
        raise AppException(
            message="Account role setup is incomplete. No active application role assigned.",
            code="PROFILE_SETUP_INCOMPLETE",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    account_status = str(record["account_status"])
    if account_status in ("suspended", "deactivated"):
        raise AppException(
            message=f"Account access is restricted ({account_status}).",
            code="ACCOUNT_SUSPENDED" if account_status == "suspended" else "ACCOUNT_DEACTIVATED",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    user = AuthenticatedUser(
        user_id=claims.user_id,
        email=str(record.get("email") or claims.email or ""),
        full_name=str(record.get("full_name") or ""),
        phone=record.get("phone"),
        avatar_url=record.get("avatar_url"),
        preferred_language=str(record.get("preferred_language") or "en"),
        account_status=account_status,
        roles=roles,
        aal=claims.aal,
        amr_methods=claims.amr_methods,
        access_token=access_token,
    )
    request.state.user_id = user.user_id
    return user


def require_roles(*allowed_roles: str) -> Callable[[AuthenticatedUser], AuthenticatedUser]:
    """Enforce that the authenticated user holds at least one authorized role."""

    def dependency(current_user: AuthenticatedUser = Depends(get_current_user)) -> AuthenticatedUser:
        if not any(current_user.has_role(role) for role in allowed_roles):
            raise AppException(
                message="You do not have permission to access this resource.",
                code="FORBIDDEN_ROLE",
                status_code=status.HTTP_403_FORBIDDEN,
            )
        return current_user

    return dependency


def require_admin_with_mfa(
    current_user: AuthenticatedUser = Depends(require_roles("admin")),
) -> AuthenticatedUser:
    """Enforce verified admin role AND multi-factor authentication assurance (aal2)."""
    if not current_user.has_mfa:
        raise AppException(
            message="Multi-factor authentication (MFA) is required for administrator access.",
            code="MFA_REQUIRED",
            status_code=status.HTTP_403_FORBIDDEN,
        )
    return current_user
