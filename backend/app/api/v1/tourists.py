"""Tourist role profile endpoints."""

from fastapi import APIRouter, Depends, Request

from app.core.permissions import AuthenticatedUser, get_user_repository, require_roles
from app.repositories.user_repository import UserRepository
from app.schemas.response import APIResponse
from app.schemas.user import TouristProfileResponse, TouristProfileUpdateRequest
from app.utils.response import success_response

router = APIRouter(prefix="/tourists", tags=["Tourists"])


@router.get(
    "/me",
    response_model=APIResponse[TouristProfileResponse],
    summary="Get Current Tourist Profile",
)
async def get_my_tourist_profile(
    request: Request,
    current_user: AuthenticatedUser = Depends(require_roles("tourist")),
    user_repo: UserRepository = Depends(get_user_repository),
) -> APIResponse[TouristProfileResponse]:
    """Return tourist-specific preferences and details for the signed-in tourist."""
    row = user_repo.get_tourist_profile(current_user.user_id) or {}
    data = TouristProfileResponse(
        user_id=current_user.user_id,
        home_city=row.get("home_city"),
        home_state=row.get("home_state"),
        travel_interests=list(row.get("travel_interests") or []),
        emergency_contact_name=row.get("emergency_contact_name"),
        emergency_contact_phone=row.get("emergency_contact_phone"),
        accessibility_notes=row.get("accessibility_notes"),
        updated_at=row.get("updated_at"),
    )
    return success_response(request=request, data=data, message="Tourist profile loaded.")


@router.patch(
    "/me",
    response_model=APIResponse[TouristProfileResponse],
    summary="Update Current Tourist Profile",
)
async def update_my_tourist_profile(
    request: Request,
    payload: TouristProfileUpdateRequest,
    current_user: AuthenticatedUser = Depends(require_roles("tourist")),
    user_repo: UserRepository = Depends(get_user_repository),
) -> APIResponse[TouristProfileResponse]:
    """Update tourist-specific metadata for the signed-in tourist."""
    updates = payload.model_dump(exclude_none=True)
    row = (
        user_repo.upsert_tourist_profile(current_user.user_id, updates)
        if updates
        else user_repo.get_tourist_profile(current_user.user_id)
    ) or {}
    data = TouristProfileResponse(
        user_id=current_user.user_id,
        home_city=row.get("home_city"),
        home_state=row.get("home_state"),
        travel_interests=list(row.get("travel_interests") or []),
        emergency_contact_name=row.get("emergency_contact_name"),
        emergency_contact_phone=row.get("emergency_contact_phone"),
        accessibility_notes=row.get("accessibility_notes"),
        updated_at=row.get("updated_at"),
    )
    return success_response(request=request, data=data, message="Tourist profile updated.")
