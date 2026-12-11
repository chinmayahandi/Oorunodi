"""Authentication session and current identity endpoints."""

from fastapi import APIRouter, Depends, Request

from app.core.permissions import AuthenticatedUser, get_current_user
from app.core.rate_limit import auth_rate_limiter
from app.schemas.response import APIResponse
from app.schemas.user import AuthSessionSummary, UserProfileResponse
from app.utils.response import success_response

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _to_profile_response(user: AuthenticatedUser) -> UserProfileResponse:
    lang = "kn" if user.preferred_language == "kn" else "en"
    return UserProfileResponse(
        id=user.user_id,
        full_name=user.full_name,
        email=user.email,
        phone=user.phone,
        avatar_url=user.avatar_url,
        preferred_language=lang,
        account_status=user.account_status,
        roles=list(user.roles),
    )


@router.get(
    "/me",
    response_model=APIResponse[UserProfileResponse],
    summary="Get Authenticated User",
)
async def get_auth_me(
    request: Request,
    _: None = Depends(auth_rate_limiter.check),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> APIResponse[UserProfileResponse]:
    """Return current authenticated user identity and active PostgreSQL roles."""
    return success_response(
        request=request,
        data=_to_profile_response(current_user),
        message="Authenticated user verified.",
    )


@router.get(
    "/session",
    response_model=APIResponse[AuthSessionSummary],
    summary="Get Session Assurance Summary",
)
async def get_auth_session(
    request: Request,
    _: None = Depends(auth_rate_limiter.check),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> APIResponse[AuthSessionSummary]:
    """Validate Supabase JWT session and return assurance level (AAL) and roles."""
    lang = "kn" if current_user.preferred_language == "kn" else "en"
    summary = AuthSessionSummary(
        user_id=current_user.user_id,
        email=current_user.email,
        roles=list(current_user.roles),
        account_status=current_user.account_status,
        aal=current_user.aal,
        has_mfa=current_user.has_mfa,
        preferred_language=lang,
    )
    return success_response(
        request=request,
        data=summary,
        message="Session is active and verified.",
    )
