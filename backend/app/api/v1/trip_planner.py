"""Database-driven Trip Planner & Tourist Saved Trip Plans endpoints (no AI)."""

from fastapi import APIRouter, Depends, Request, Response, status
from fastapi.security import HTTPAuthorizationCredentials

from app.core.permissions import (
    AuthenticatedUser,
    bearer_scheme,
    get_current_user,
    get_jwt_verifier,
    get_user_repository,
)
from app.core.rate_limit import public_rate_limiter
from app.core.security import SupabaseJWTVerifier
from app.repositories.user_repository import UserRepository
from app.schemas.response import APIResponse
from app.schemas.trip_planner import (
    GeneratedItineraryPayload,
    SaveItineraryRequest,
    SavedItineraryOut,
    TripPlannerRequest,
    UpdateItineraryRequest,
)
from app.services.trip_planner_service import TripPlannerService
from app.utils.response import success_response

router = APIRouter(tags=["Trip Planner"])


def get_trip_planner_service() -> TripPlannerService:
    """Dependency provider for database-driven TripPlannerService."""
    return TripPlannerService()


def get_optional_user_id(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    verifier: SupabaseJWTVerifier = Depends(get_jwt_verifier),
    user_repo: UserRepository = Depends(get_user_repository),
) -> str | None:
    """Resolve authenticated user ID when a valid Bearer token is present, otherwise None."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        return None
    try:
        claims = verifier.verify_access_token(credentials.credentials)
        ctx = user_repo.get_user_security_context(claims.user_id)
        return claims.user_id if ctx else None
    except Exception:
        return None


@router.post(
    "/trip-planner/generate",
    response_model=APIResponse[GeneratedItineraryPayload],
    summary="Generate Database-Driven Karnataka Itinerary",
)
def generate_trip_itinerary(
    payload: TripPlannerRequest,
    request: Request,
    _: None = Depends(public_rate_limiter.check),
    service: TripPlannerService = Depends(get_trip_planner_service),
) -> APIResponse[GeneratedItineraryPayload]:
    """Generate a day-wise Karnataka itinerary using published attractions, proximity, and live services."""
    data = service.generate_itinerary(payload=payload)
    return success_response(request=request, data=data, message="Trip itinerary generated.")


@router.get(
    "/itineraries",
    response_model=APIResponse[list[SavedItineraryOut]],
    summary="List My Saved Trip Plans",
)
def list_my_itineraries(
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: TripPlannerService = Depends(get_trip_planner_service),
) -> APIResponse[list[SavedItineraryOut]]:
    data = service.list_my_itineraries(current_user.user_id)
    return success_response(request=request, data=data, message="Saved trip plans loaded.")


@router.post(
    "/itineraries",
    response_model=APIResponse[SavedItineraryOut],
    status_code=status.HTTP_201_CREATED,
    summary="Save Trip Plan",
)
def save_itinerary(
    payload: SaveItineraryRequest,
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: TripPlannerService = Depends(get_trip_planner_service),
) -> APIResponse[SavedItineraryOut]:
    data = service.save_itinerary(user_id=current_user.user_id, payload=payload)
    return success_response(request=request, data=data, message="Trip plan saved.")


@router.get(
    "/itineraries/{itinerary_id}",
    response_model=APIResponse[SavedItineraryOut],
    summary="Get Saved Trip Plan",
)
def get_my_itinerary(
    itinerary_id: str,
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: TripPlannerService = Depends(get_trip_planner_service),
) -> APIResponse[SavedItineraryOut]:
    data = service.get_my_itinerary(itinerary_id, current_user.user_id)
    return success_response(request=request, data=data, message="Saved trip plan retrieved.")


@router.patch(
    "/itineraries/{itinerary_id}",
    response_model=APIResponse[SavedItineraryOut],
    summary="Update Saved Trip Plan",
)
def update_my_itinerary(
    itinerary_id: str,
    payload: UpdateItineraryRequest,
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: TripPlannerService = Depends(get_trip_planner_service),
) -> APIResponse[SavedItineraryOut]:
    data = service.update_itinerary(
        itinerary_id=itinerary_id,
        user_id=current_user.user_id,
        payload=payload,
    )
    return success_response(request=request, data=data, message="Saved trip plan updated.")


@router.delete(
    "/itineraries/{itinerary_id}",
    response_model=APIResponse[dict[str, bool]],
    summary="Delete Saved Trip Plan",
)
def delete_my_itinerary(
    itinerary_id: str,
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: TripPlannerService = Depends(get_trip_planner_service),
) -> APIResponse[dict[str, bool]]:
    service.delete_itinerary(itinerary_id=itinerary_id, user_id=current_user.user_id)
    return success_response(request=request, data={"deleted": True}, message="Trip plan deleted.")


@router.get(
    "/itineraries/{itinerary_id}/pdf",
    summary="Download Saved Trip Plan PDF",
)
def download_itinerary_pdf(
    itinerary_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    service: TripPlannerService = Depends(get_trip_planner_service),
) -> Response:
    filename, pdf_bytes = service.render_itinerary_pdf(
        itinerary_id=itinerary_id, user_id=current_user.user_id
    )
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
