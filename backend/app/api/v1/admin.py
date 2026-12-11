"""MFA-protected administrator identity and access-check endpoints."""

from fastapi import APIRouter, Depends, Request

from app.core.permissions import AuthenticatedUser, require_admin_with_mfa
from app.core.rate_limit import admin_rate_limiter
from app.repositories.audit_repository import AuditRepository
from app.repositories.public_repository import invalidate_public_cache
from app.schemas.admin import AdminAccessSummary
from app.schemas.response import APIResponse
from app.utils.response import success_response

router = APIRouter(prefix="/admin", tags=["Administration"])


def get_audit_repository() -> AuditRepository:
    """Dependency provider for security audit logging."""
    return AuditRepository()


def _build_admin_summary(user: AuthenticatedUser) -> AdminAccessSummary:
    return AdminAccessSummary(
        user_id=user.user_id,
        email=user.email,
        full_name=user.full_name,
        roles=list(user.roles),
        aal=user.aal,
        mfa_verified=user.has_mfa,
        access_granted=True,
    )


@router.get(
    "/me",
    response_model=APIResponse[AdminAccessSummary],
    summary="Get Verified Administrator Identity",
)
async def get_admin_me(
    request: Request,
    _: None = Depends(admin_rate_limiter.check),
    current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
) -> APIResponse[AdminAccessSummary]:
    """Return administrator identity only after verifying admin role and MFA assurance."""
    return success_response(
        request=request,
        data=_build_admin_summary(current_admin),
        message="Administrator session verified with MFA.",
    )


@router.get(
    "/access-check",
    response_model=APIResponse[AdminAccessSummary],
    summary="Verify Administrator Access & Audit Event",
)
async def check_admin_access(
    request: Request,
    _: None = Depends(admin_rate_limiter.check),
    current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    audit_repo: AuditRepository = Depends(get_audit_repository),
) -> APIResponse[AdminAccessSummary]:
    """Verify MFA-backed administrator access and log the security check event."""
    audit_repo.record_event(
        actor_user_id=current_admin.user_id,
        actor_role="admin",
        event_type="admin_access_verified",
        resource_type="admin_console",
        request_id=getattr(request.state, "request_id", None),
        ip_address=request.client.host if request.client else None,
        metadata={"aal": current_admin.aal},
    )
    return success_response(
        request=request,
        data=_build_admin_summary(current_admin),
        message="Administrator access check passed.",
    )


@router.post(
    "/cache/invalidate",
    response_model=APIResponse[dict[str, str]],
    summary="Invalidate Public Tourism Caches",
)
async def clear_public_tourism_caches(
    request: Request,
    _: None = Depends(admin_rate_limiter.check),
    current_admin: AuthenticatedUser = Depends(require_admin_with_mfa),
    audit_repo: AuditRepository = Depends(get_audit_repository),
) -> APIResponse[dict[str, str]]:
    """Flush backend in-memory public lookup caches after moderation or unpublication."""
    invalidate_public_cache()
    audit_repo.record_event(
        actor_user_id=current_admin.user_id,
        actor_role="admin",
        event_type="public_cache_invalidated",
        resource_type="public_cache",
        request_id=getattr(request.state, "request_id", None),
        ip_address=request.client.host if request.client else None,
        metadata={"aal": current_admin.aal},
    )
    return success_response(
        request=request,
        data={"status": "invalidated"},
        message="Public lookup caches invalidated.",
    )
