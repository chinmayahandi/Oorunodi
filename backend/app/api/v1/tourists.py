"""Tourist role profile, overview, saved collections & notifications endpoints."""

from fastapi import APIRouter, Depends, Request

from app.core.permissions import AuthenticatedUser, get_user_repository, require_roles
from app.repositories.user_repository import UserRepository
from app.schemas.business import OwnerNotificationRecord
from app.schemas.dashboard import (
    SavedCollectionsResponse,
    SavedIdsResponse,
    TouristDashboardOverviewResponse,
)
from app.schemas.response import APIResponse
from app.schemas.user import TouristProfileResponse, TouristProfileUpdateRequest
from app.services.dashboard_service import DashboardService
from app.utils.response import success_response

router = APIRouter(prefix="/tourists", tags=["Tourists"])


def get_dashboard_service() -> DashboardService:
    """Dependency provider for tourist dashboard, favorites & notifications."""
    return DashboardService()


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


@router.get(
    "/dashboard",
    response_model=APIResponse[TouristDashboardOverviewResponse],
    summary="Get Current Tourist Dashboard Overview",
)
async def get_tourist_dashboard(
    request: Request,
    current_user: AuthenticatedUser = Depends(require_roles("tourist")),
    dashboard_service: DashboardService = Depends(get_dashboard_service),
) -> APIResponse[TouristDashboardOverviewResponse]:
    data = dashboard_service.get_tourist_dashboard_overview(current_user)
    return success_response(
        request=request,
        data=data,
        message="Tourist dashboard loaded.",
    )


@router.get(
    "/saved",
    response_model=APIResponse[SavedCollectionsResponse],
    summary="Get Tourist Saved Destinations & Services",
)
async def get_tourist_saved(
    request: Request,
    current_user: AuthenticatedUser = Depends(require_roles("tourist")),
    dashboard_service: DashboardService = Depends(get_dashboard_service),
) -> APIResponse[SavedCollectionsResponse]:
    data = dashboard_service.get_tourist_saved_collections(current_user.user_id)
    return success_response(
        request=request,
        data=data,
        message="Saved places and services loaded.",
    )


@router.get(
    "/saved/ids",
    response_model=APIResponse[SavedIdsResponse],
    summary="Get Lightweight Saved IDs for Authenticated Tourist",
)
async def get_tourist_saved_ids(
    request: Request,
    current_user: AuthenticatedUser = Depends(require_roles("tourist")),
    dashboard_service: DashboardService = Depends(get_dashboard_service),
) -> APIResponse[SavedIdsResponse]:
    data = dashboard_service.get_tourist_saved_ids(current_user.user_id)
    return success_response(
        request=request,
        data=data,
        message="Saved IDs loaded.",
    )


@router.post(
    "/saved/destinations/{destination_id}",
    response_model=APIResponse[SavedIdsResponse],
    summary="Save Destination to Tourist Favorites",
)
async def save_tourist_destination(
    request: Request,
    destination_id: str,
    current_user: AuthenticatedUser = Depends(require_roles("tourist")),
    dashboard_service: DashboardService = Depends(get_dashboard_service),
) -> APIResponse[SavedIdsResponse]:
    data = dashboard_service.save_tourist_destination(
        user_id=current_user.user_id,
        destination_id=destination_id,
    )
    return success_response(request=request, data=data, message="Destination saved.")


@router.delete(
    "/saved/destinations/{destination_id}",
    response_model=APIResponse[SavedIdsResponse],
    summary="Remove Destination from Tourist Favorites",
)
async def remove_tourist_destination(
    request: Request,
    destination_id: str,
    current_user: AuthenticatedUser = Depends(require_roles("tourist")),
    dashboard_service: DashboardService = Depends(get_dashboard_service),
) -> APIResponse[SavedIdsResponse]:
    data = dashboard_service.remove_tourist_destination(
        user_id=current_user.user_id,
        destination_id=destination_id,
    )
    return success_response(request=request, data=data, message="Destination removed from saved.")


@router.post(
    "/saved/services/{service_id}",
    response_model=APIResponse[SavedIdsResponse],
    summary="Save Service to Tourist Favorites",
)
async def save_tourist_service(
    request: Request,
    service_id: str,
    current_user: AuthenticatedUser = Depends(require_roles("tourist")),
    dashboard_service: DashboardService = Depends(get_dashboard_service),
) -> APIResponse[SavedIdsResponse]:
    data = dashboard_service.save_tourist_service(
        user_id=current_user.user_id,
        service_id=service_id,
    )
    return success_response(request=request, data=data, message="Service saved.")


@router.delete(
    "/saved/services/{service_id}",
    response_model=APIResponse[SavedIdsResponse],
    summary="Remove Service from Tourist Favorites",
)
async def remove_tourist_service(
    request: Request,
    service_id: str,
    current_user: AuthenticatedUser = Depends(require_roles("tourist")),
    dashboard_service: DashboardService = Depends(get_dashboard_service),
) -> APIResponse[SavedIdsResponse]:
    data = dashboard_service.remove_tourist_service(
        user_id=current_user.user_id,
        service_id=service_id,
    )
    return success_response(request=request, data=data, message="Service removed from saved.")


@router.get(
    "/notifications",
    response_model=APIResponse[list[OwnerNotificationRecord]],
    summary="List Tourist Account Notifications",
)
async def list_tourist_notifications(
    request: Request,
    current_user: AuthenticatedUser = Depends(require_roles("tourist")),
    dashboard_service: DashboardService = Depends(get_dashboard_service),
) -> APIResponse[list[OwnerNotificationRecord]]:
    data = dashboard_service.list_tourist_notifications(current_user.user_id)
    return success_response(request=request, data=data, message="Notifications retrieved.")


@router.post(
    "/notifications/{notification_id}/read",
    response_model=APIResponse[dict[str, bool]],
    summary="Mark Tourist Notification Read",
)
async def mark_tourist_notification_read(
    request: Request,
    notification_id: str,
    current_user: AuthenticatedUser = Depends(require_roles("tourist")),
    dashboard_service: DashboardService = Depends(get_dashboard_service),
) -> APIResponse[dict[str, bool]]:
    dashboard_service.mark_tourist_notification_read(
        user_id=current_user.user_id,
        notification_id=notification_id,
    )
    return success_response(request=request, data={"read": True}, message="Notification marked read.")


@router.post(
    "/notifications/read-all",
    response_model=APIResponse[dict[str, int]],
    summary="Mark All Tourist Notifications Read",
)
async def mark_all_tourist_notifications_read(
    request: Request,
    current_user: AuthenticatedUser = Depends(require_roles("tourist")),
    dashboard_service: DashboardService = Depends(get_dashboard_service),
) -> APIResponse[dict[str, int]]:
    updated = dashboard_service.mark_all_tourist_notifications_read(user_id=current_user.user_id)
    return success_response(
        request=request,
        data={"updated_count": updated},
        message="All notifications marked read.",
    )
