"""Phase 8 API routes for verified booking-based reviews and ratings."""

from fastapi import APIRouter, Depends, Query, Request, status

from app.core.permissions import AuthenticatedUser, require_roles
from app.core.rate_limit import public_rate_limiter
from app.schemas.response import APIResponse
from app.schemas.review import (
    EligibleReviewBookingOut,
    PaginatedReviewsResponse,
    ReviewCreateRequest,
    ReviewOut,
    ReviewUpdateRequest,
)
from app.services.review_service import ReviewService
from app.utils.response import success_response

router = APIRouter(prefix="/reviews", tags=["Verified Reviews & Ratings"])


def get_review_service() -> ReviewService:
    """Dependency provider for verified review operations."""
    return ReviewService()


@router.get(
    "/services/{service_id}",
    response_model=APIResponse[PaginatedReviewsResponse],
    summary="List Published Reviews for a Service",
)
def get_service_reviews(
    service_id: str,
    request: Request,
    _: None = Depends(public_rate_limiter.check),
    rating: int | None = Query(default=None, ge=1, le=5),
    page: int = Query(default=1, ge=1, le=100),
    page_size: int = Query(default=10, ge=1, le=30),
    service: ReviewService = Depends(get_review_service),
) -> APIResponse[PaginatedReviewsResponse]:
    """Return paginated verified customer reviews, distribution, and genuine average rating."""
    data = service.list_public_reviews(
        service_id=service_id, rating=rating, page=page, page_size=page_size
    )
    return success_response(request=request, data=data, message="Service reviews retrieved.")


@router.get(
    "/businesses/{business_id}",
    response_model=APIResponse[PaginatedReviewsResponse],
    summary="List Published Reviews for a Business",
)
def get_business_reviews(
    business_id: str,
    request: Request,
    _: None = Depends(public_rate_limiter.check),
    rating: int | None = Query(default=None, ge=1, le=5),
    page: int = Query(default=1, ge=1, le=100),
    page_size: int = Query(default=10, ge=1, le=30),
    service: ReviewService = Depends(get_review_service),
) -> APIResponse[PaginatedReviewsResponse]:
    """Return paginated verified business-level reviews and rating breakdown."""
    data = service.list_public_reviews(
        business_id=business_id, rating=rating, page=page, page_size=page_size
    )
    return success_response(request=request, data=data, message="Business reviews retrieved.")


@router.get(
    "/eligible-bookings",
    response_model=APIResponse[list[EligibleReviewBookingOut]],
    summary="List Completed Bookings Eligible for Review",
)
def get_eligible_review_bookings(
    request: Request,
    current_user: AuthenticatedUser = Depends(require_roles("tourist")),
    service: ReviewService = Depends(get_review_service),
) -> APIResponse[list[EligibleReviewBookingOut]]:
    """Return completed paid bookings belonging to the signed-in tourist."""
    data = service.list_eligible_bookings(current_user.user_id)
    return success_response(request=request, data=data, message="Eligible review bookings loaded.")


@router.get(
    "/my",
    response_model=APIResponse[list[ReviewOut]],
    summary="List My Submitted Reviews",
)
def get_my_reviews(
    request: Request,
    current_user: AuthenticatedUser = Depends(require_roles("tourist")),
    service: ReviewService = Depends(get_review_service),
) -> APIResponse[list[ReviewOut]]:
    """Return reviews authored by the signed-in tourist."""
    data = service.list_my_reviews(current_user.user_id)
    return success_response(request=request, data=data, message="Your reviews loaded.")


@router.post(
    "",
    response_model=APIResponse[ReviewOut],
    status_code=status.HTTP_201_CREATED,
    summary="Submit Verified Booking Review",
)
def submit_review(
    payload: ReviewCreateRequest,
    request: Request,
    current_user: AuthenticatedUser = Depends(require_roles("tourist")),
    service: ReviewService = Depends(get_review_service),
) -> APIResponse[ReviewOut]:
    """Create a booking-verified review and recalculate service & business ratings."""
    data = service.create_review(tourist_user_id=current_user.user_id, payload=payload)
    return success_response(request=request, data=data, message="Review submitted.")


@router.patch(
    "/{review_id}",
    response_model=APIResponse[ReviewOut],
    summary="Edit Own Review",
)
def update_my_review(
    review_id: str,
    payload: ReviewUpdateRequest,
    request: Request,
    current_user: AuthenticatedUser = Depends(require_roles("tourist")),
    service: ReviewService = Depends(get_review_service),
) -> APIResponse[ReviewOut]:
    """Update a review authored by the signed-in tourist."""
    data = service.update_my_review(
        tourist_user_id=current_user.user_id, review_id=review_id, payload=payload
    )
    return success_response(request=request, data=data, message="Review updated.")


@router.delete(
    "/{review_id}",
    response_model=APIResponse[dict[str, bool]],
    summary="Delete Own Review",
)
def delete_my_review(
    review_id: str,
    request: Request,
    current_user: AuthenticatedUser = Depends(require_roles("tourist")),
    service: ReviewService = Depends(get_review_service),
) -> APIResponse[dict[str, bool]]:
    """Remove a review authored by the signed-in tourist and recalculate aggregates."""
    service.delete_my_review(tourist_user_id=current_user.user_id, review_id=review_id)
    return success_response(request=request, data={"deleted": True}, message="Review removed.")
