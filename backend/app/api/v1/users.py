"""Authenticated user profile endpoints."""

from fastapi import APIRouter, Depends, Request

from app.core.permissions import AuthenticatedUser, get_current_user, get_user_repository
from app.repositories.user_repository import UserRepository
from app.schemas.response import APIResponse
from app.schemas.user import UserProfileResponse, UserProfileUpdateRequest
from app.utils.response import success_response

router = APIRouter(prefix="/users", tags=["Users"])


@router.get(
    "/me",
    response_model=APIResponse[UserProfileResponse],
    summary="Get Current User Profile",
)
async def get_my_profile(
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    user_repo: UserRepository = Depends(get_user_repository),
) -> APIResponse[UserProfileResponse]:
    """Return the signed-in user's profile and active roles."""
    ctx = user_repo.get_user_security_context(current_user.user_id) or {}
    lang = "kn" if str(ctx.get("preferred_language", current_user.preferred_language)) == "kn" else "en"
    profile = UserProfileResponse(
        id=current_user.user_id,
        full_name=str(ctx.get("full_name", current_user.full_name)),
        email=str(ctx.get("email", current_user.email)),
        phone=ctx.get("phone"),
        avatar_url=ctx.get("avatar_url"),
        preferred_language=lang,
        account_status=str(ctx.get("account_status", current_user.account_status)),
        roles=list(ctx.get("roles", current_user.roles)),
        created_at=ctx.get("created_at"),
        updated_at=ctx.get("updated_at"),
    )
    return success_response(request=request, data=profile, message="User profile loaded.")


@router.patch(
    "/me",
    response_model=APIResponse[UserProfileResponse],
    summary="Update Current User Profile",
)
async def update_my_profile(
    request: Request,
    payload: UserProfileUpdateRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    user_repo: UserRepository = Depends(get_user_repository),
) -> APIResponse[UserProfileResponse]:
    """Atomically update permitted profile fields (never modifies roles or status)."""
    updated = user_repo.update_profile_and_preferences(
        access_token=current_user.access_token,
        full_name=payload.full_name,
        phone=payload.phone,
        preferred_language=payload.preferred_language,
    )
    refreshed = user_repo.get_user_security_context(current_user.user_id) or updated or {}
    lang = "kn" if str(refreshed.get("preferred_language", current_user.preferred_language)) == "kn" else "en"
    profile = UserProfileResponse(
        id=current_user.user_id,
        full_name=str(refreshed.get("full_name", current_user.full_name)),
        email=str(refreshed.get("email", current_user.email)),
        phone=refreshed.get("phone"),
        avatar_url=refreshed.get("avatar_url"),
        preferred_language=lang,
        account_status=str(refreshed.get("account_status", current_user.account_status)),
        roles=list(refreshed.get("roles", current_user.roles)),
        created_at=refreshed.get("created_at"),
        updated_at=refreshed.get("updated_at"),
    )
    return success_response(request=request, data=profile, message="User profile updated.")
