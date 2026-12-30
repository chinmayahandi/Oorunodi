"""Public read-only tourism endpoints and rate-limited contact submission."""

from datetime import date

from fastapi import APIRouter, Depends, Query, Request, Response

from app.api.v1.trip_planner import get_optional_user_id
from app.core.rate_limit import SlidingWindowRateLimiter
from app.repositories.public_repository import PublicRepository
from app.schemas.public import (
    ContactInquiryRequest,
    ContactInquiryResponse,
    PaginatedData,
    PublicAttractionDetail,
    PublicAttractionSummary,
    PublicBusinessDetail,
    PublicBusinessSummary,
    PublicCategoryDetail,
    PublicCategoryItem,
    PublicCultureItem,
    PublicDestinationDetail,
    PublicDestinationSummary,
    PublicDistrictDetail,
    PublicDistrictSummary,
    PublicEventItem,
    PublicHomeData,
    PublicMapMarker,
    PublicSearchResultItem,
    PublicSearchSuggestion,
    PublicServiceDetail,
    PublicServiceSummary,
    PublicStateItem,
    PublicTalukItem,
    SmartRecommendationsResponse,
)
from app.schemas.response import APIResponse
from app.utils.response import success_response

router = APIRouter(prefix="/public", tags=["Public Tourism"])

public_rate_limiter = SlidingWindowRateLimiter(max_requests=180, window_seconds=60, scope="public")
contact_rate_limiter = SlidingWindowRateLimiter(max_requests=5, window_seconds=300, scope="contact")


def get_public_repository() -> PublicRepository:
    """Dependency provider for PublicRepository."""
    return PublicRepository()


def _set_public_cache(response: Response, seconds: int = 300) -> None:
    response.headers["Cache-Control"] = f"public, s-maxage={seconds}, max-age={min(seconds, 120)}, stale-while-revalidate={seconds * 2}"


@router.get("/home", response_model=APIResponse[PublicHomeData])
def get_public_home(
    request: Request,
    response: Response,
    _: None = Depends(public_rate_limiter.check),
    repo: PublicRepository = Depends(get_public_repository),
) -> APIResponse[PublicHomeData]:
    _set_public_cache(response, 600)
    return success_response(request=request, data=repo.get_home_data(), message="Public homepage loaded.")


@router.get("/states", response_model=APIResponse[list[PublicStateItem]])
def get_public_states(
    request: Request,
    response: Response,
    _: None = Depends(public_rate_limiter.check),
    repo: PublicRepository = Depends(get_public_repository),
) -> APIResponse[list[PublicStateItem]]:
    _set_public_cache(response, 86400)
    return success_response(request=request, data=repo.list_states(), message="States retrieved.")


@router.get("/districts", response_model=APIResponse[PaginatedData[PublicDistrictSummary]])
def get_public_districts(
    request: Request,
    response: Response,
    _: None = Depends(public_rate_limiter.check),
    repo: PublicRepository = Depends(get_public_repository),
    q: str | None = Query(default=None, max_length=100),
    region: str | None = Query(default=None, max_length=80),
    tourism_type: str | None = Query(default=None, max_length=40),
    featured: bool | None = Query(default=None),
    sort: str = Query(default="featured", pattern="^(featured|alpha_asc|alpha_desc)$"),
    page: int = Query(default=1, ge=1, le=100),
    page_size: int = Query(default=12, ge=1, le=50),
) -> APIResponse[PaginatedData[PublicDistrictSummary]]:
    _set_public_cache(response, 86400 if not q else 120)
    data = repo.list_districts(
        q=q,
        region=region,
        tourism_type=tourism_type,
        featured=featured,
        sort=sort,
        page=page,
        page_size=page_size,
    )
    return success_response(request=request, data=data, message="Districts retrieved.")


@router.get("/districts/{slug}", response_model=APIResponse[PublicDistrictDetail])
def get_public_district_detail(
    slug: str,
    request: Request,
    response: Response,
    _: None = Depends(public_rate_limiter.check),
    repo: PublicRepository = Depends(get_public_repository),
) -> APIResponse[PublicDistrictDetail]:
    _set_public_cache(response, 3600)
    return success_response(
        request=request,
        data=repo.get_district_by_slug(slug),
        message="District details retrieved.",
    )


@router.get("/districts/{slug}/destinations", response_model=APIResponse[PaginatedData[PublicDestinationSummary]])
def get_district_destinations(
    slug: str,
    request: Request,
    response: Response,
    _: None = Depends(public_rate_limiter.check),
    repo: PublicRepository = Depends(get_public_repository),
    page: int = Query(default=1, ge=1, le=100),
    page_size: int = Query(default=12, ge=1, le=50),
) -> APIResponse[PaginatedData[PublicDestinationSummary]]:
    _set_public_cache(response, 3600)
    data = repo.list_destinations(district_slug=slug, page=page, page_size=page_size)
    return success_response(request=request, data=data, message="District destinations retrieved.")


@router.get("/taluks", response_model=APIResponse[list[PublicTalukItem]])
def get_public_taluks(
    request: Request,
    response: Response,
    _: None = Depends(public_rate_limiter.check),
    repo: PublicRepository = Depends(get_public_repository),
    district_id: str | None = Query(default=None, max_length=60),
    district_slug: str | None = Query(default=None, max_length=80),
) -> APIResponse[list[PublicTalukItem]]:
    _set_public_cache(response, 86400)
    return success_response(
        request=request,
        data=repo.list_taluks(district_id=district_id, district_slug=district_slug),
        message="Taluks retrieved.",
    )


@router.get("/destinations", response_model=APIResponse[PaginatedData[PublicDestinationSummary]])
def get_public_destinations(
    request: Request,
    response: Response,
    _: None = Depends(public_rate_limiter.check),
    repo: PublicRepository = Depends(get_public_repository),
    q: str | None = Query(default=None, max_length=100),
    district: str | None = Query(default=None, max_length=80),
    taluk_id: str | None = Query(default=None, max_length=60),
    tourism_type: str | None = Query(default=None, max_length=40),
    featured: bool | None = Query(default=None),
    page: int = Query(default=1, ge=1, le=100),
    page_size: int = Query(default=12, ge=1, le=50),
) -> APIResponse[PaginatedData[PublicDestinationSummary]]:
    _set_public_cache(response, 3600 if not q else 120)
    data = repo.list_destinations(
        q=q,
        district_slug=district,
        taluk_id=taluk_id,
        tourism_type=tourism_type,
        featured=featured,
        page=page,
        page_size=page_size,
    )
    return success_response(request=request, data=data, message="Destinations retrieved.")


@router.get("/destinations/{slug}", response_model=APIResponse[PublicDestinationDetail])
def get_public_destination_detail(
    slug: str,
    request: Request,
    response: Response,
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    travelers: int | None = Query(default=None, ge=1, le=50),
    _: None = Depends(public_rate_limiter.check),
    repo: PublicRepository = Depends(get_public_repository),
) -> APIResponse[PublicDestinationDetail]:
    _set_public_cache(response, 300 if start_date else 3600)
    return success_response(
        request=request,
        data=repo.get_destination_by_slug(
            slug,
            start_date=start_date,
            end_date=end_date,
            travelers=travelers,
        ),
        message="Destination details retrieved.",
    )


@router.get("/attractions", response_model=APIResponse[PaginatedData[PublicAttractionSummary]])
def get_public_attractions(
    request: Request,
    response: Response,
    _: None = Depends(public_rate_limiter.check),
    repo: PublicRepository = Depends(get_public_repository),
    q: str | None = Query(default=None, max_length=100),
    district: str | None = Query(default=None, max_length=80),
    destination_id: str | None = Query(default=None, max_length=60),
    page: int = Query(default=1, ge=1, le=100),
    page_size: int = Query(default=20, ge=1, le=50),
) -> APIResponse[PaginatedData[PublicAttractionSummary]]:
    _set_public_cache(response, 1800 if not q else 120)
    return success_response(
        request=request,
        data=repo.list_attractions(
            destination_id=destination_id,
            district_slug=district,
            q=q,
            page=page,
            page_size=page_size,
        ),
        message="Tourist attractions retrieved.",
    )


@router.get("/attractions/{slug}", response_model=APIResponse[PublicAttractionDetail])
def get_public_attraction_detail(
    slug: str,
    request: Request,
    response: Response,
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    travelers: int | None = Query(default=None, ge=1, le=50),
    _: None = Depends(public_rate_limiter.check),
    repo: PublicRepository = Depends(get_public_repository),
) -> APIResponse[PublicAttractionDetail]:
    _set_public_cache(response, 300 if start_date else 1800)
    return success_response(
        request=request,
        data=repo.get_attraction_by_slug(
            slug,
            start_date=start_date,
            end_date=end_date,
            travelers=travelers,
        ),
        message="Tourist attraction details retrieved.",
    )


@router.get("/categories", response_model=APIResponse[list[PublicCategoryItem]])
def get_public_categories(
    request: Request,
    response: Response,
    _: None = Depends(public_rate_limiter.check),
    repo: PublicRepository = Depends(get_public_repository),
) -> APIResponse[list[PublicCategoryItem]]:
    _set_public_cache(response, 86400)
    return success_response(request=request, data=repo.list_categories(), message="Categories retrieved.")


@router.get("/categories/{slug}", response_model=APIResponse[PublicCategoryDetail])
def get_public_category_detail(
    slug: str,
    request: Request,
    response: Response,
    _: None = Depends(public_rate_limiter.check),
    repo: PublicRepository = Depends(get_public_repository),
    q: str | None = Query(default=None, max_length=100),
    district: str | None = Query(default=None, max_length=80),
    min_price_paise: int | None = Query(default=None, ge=0),
    max_price_paise: int | None = Query(default=None, ge=0),
    page: int = Query(default=1, ge=1, le=100),
    page_size: int = Query(default=12, ge=1, le=50),
) -> APIResponse[PublicCategoryDetail]:
    _set_public_cache(response, 180)
    data = repo.get_category_by_slug(
        slug,
        q=q,
        district_slug=district,
        min_price_paise=min_price_paise,
        max_price_paise=max_price_paise,
        page=page,
        page_size=page_size,
    )
    return success_response(request=request, data=data, message="Category services retrieved.")


@router.get("/services", response_model=APIResponse[PaginatedData[PublicServiceSummary]])
def get_public_services(
    request: Request,
    response: Response,
    _: None = Depends(public_rate_limiter.check),
    repo: PublicRepository = Depends(get_public_repository),
    category: str | None = Query(default=None, max_length=60),
    district: str | None = Query(default=None, max_length=80),
    q: str | None = Query(default=None, max_length=100),
    min_price_paise: int | None = Query(default=None, ge=0),
    max_price_paise: int | None = Query(default=None, ge=0),
    min_rating: float | None = Query(default=None, ge=1.0, le=5.0),
    available_date: date | None = Query(default=None),
    difficulty: str | None = Query(default=None, max_length=30),
    language: str | None = Query(default=None, max_length=20),
    capacity: int | None = Query(default=None, ge=1, le=500),
    page: int = Query(default=1, ge=1, le=100),
    page_size: int = Query(default=12, ge=1, le=50),
) -> APIResponse[PaginatedData[PublicServiceSummary]]:
    _set_public_cache(response, 180)
    data = repo.list_services(
        category_slug=category,
        district_slug=district,
        q=q,
        min_price_paise=min_price_paise,
        max_price_paise=max_price_paise,
        min_rating=min_rating,
        available_date=available_date,
        difficulty=difficulty,
        language=language,
        capacity=capacity,
        page=page,
        page_size=page_size,
    )
    return success_response(request=request, data=data, message="Published services retrieved.")


@router.get("/services/{slug}", response_model=APIResponse[PublicServiceDetail])
def get_public_service_detail(
    slug: str,
    request: Request,
    response: Response,
    _: None = Depends(public_rate_limiter.check),
    repo: PublicRepository = Depends(get_public_repository),
) -> APIResponse[PublicServiceDetail]:
    _set_public_cache(response, 180)
    return success_response(
        request=request,
        data=repo.get_service_by_slug(slug),
        message="Service details retrieved.",
    )


@router.get("/businesses", response_model=APIResponse[PaginatedData[PublicBusinessSummary]])
def get_public_businesses(
    request: Request,
    response: Response,
    _: None = Depends(public_rate_limiter.check),
    repo: PublicRepository = Depends(get_public_repository),
    q: str | None = Query(default=None, max_length=100),
    district: str | None = Query(default=None, max_length=80),
    category: str | None = Query(default=None, max_length=60),
    min_rating: float | None = Query(default=None, ge=1.0, le=5.0),
    page: int = Query(default=1, ge=1, le=100),
    page_size: int = Query(default=12, ge=1, le=50),
) -> APIResponse[PaginatedData[PublicBusinessSummary]]:
    _set_public_cache(response, 180)
    data = repo.list_businesses(
        q=q,
        district_slug=district,
        category_slug=category,
        min_rating=min_rating,
        page=page,
        page_size=page_size,
    )
    return success_response(request=request, data=data, message="Verified businesses retrieved.")


@router.get("/businesses/{slug}", response_model=APIResponse[PublicBusinessDetail])
def get_public_business_detail(
    slug: str,
    request: Request,
    response: Response,
    _: None = Depends(public_rate_limiter.check),
    repo: PublicRepository = Depends(get_public_repository),
) -> APIResponse[PublicBusinessDetail]:
    _set_public_cache(response, 180)
    return success_response(
        request=request,
        data=repo.get_business_by_slug(slug),
        message="Business details retrieved.",
    )


@router.get("/businesses/{slug}/services", response_model=APIResponse[PaginatedData[PublicServiceSummary]])
def get_public_business_services(
    slug: str,
    request: Request,
    response: Response,
    _: None = Depends(public_rate_limiter.check),
    repo: PublicRepository = Depends(get_public_repository),
    page: int = Query(default=1, ge=1, le=100),
    page_size: int = Query(default=12, ge=1, le=50),
) -> APIResponse[PaginatedData[PublicServiceSummary]]:
    _set_public_cache(response, 180)
    repo.get_business_by_slug(slug)
    data = repo.list_services(business_slug=slug, page=page, page_size=page_size)
    return success_response(request=request, data=data, message="Business services retrieved.")


@router.get("/culture", response_model=APIResponse[PaginatedData[PublicCultureItem]])
def get_public_culture(
    request: Request,
    response: Response,
    _: None = Depends(public_rate_limiter.check),
    repo: PublicRepository = Depends(get_public_repository),
    category: str | None = Query(default=None, max_length=60),
    region: str | None = Query(default=None, max_length=80),
    district: str | None = Query(default=None, max_length=80),
    q: str | None = Query(default=None, max_length=100),
    page: int = Query(default=1, ge=1, le=100),
    page_size: int = Query(default=12, ge=1, le=50),
) -> APIResponse[PaginatedData[PublicCultureItem]]:
    _set_public_cache(response, 3600)
    data = repo.list_culture(
        category=category,
        region=region,
        district_slug=district,
        q=q,
        page=page,
        page_size=page_size,
    )
    return success_response(request=request, data=data, message="Cultural highlights retrieved.")


@router.get("/culture/{slug}", response_model=APIResponse[PublicCultureItem])
def get_public_culture_detail(
    slug: str,
    request: Request,
    response: Response,
    _: None = Depends(public_rate_limiter.check),
    repo: PublicRepository = Depends(get_public_repository),
) -> APIResponse[PublicCultureItem]:
    _set_public_cache(response, 3600)
    return success_response(
        request=request,
        data=repo.get_culture_by_slug(slug),
        message="Cultural highlight details retrieved.",
    )


@router.get("/events", response_model=APIResponse[PaginatedData[PublicEventItem]])
def get_public_events(
    request: Request,
    response: Response,
    _: None = Depends(public_rate_limiter.check),
    repo: PublicRepository = Depends(get_public_repository),
    district: str | None = Query(default=None, max_length=80),
    event_type: str | None = Query(default=None, max_length=60),
    timeframe: str = Query(default="all", pattern="^(all|upcoming|past|tba)$"),
    q: str | None = Query(default=None, max_length=100),
    page: int = Query(default=1, ge=1, le=100),
    page_size: int = Query(default=12, ge=1, le=50),
) -> APIResponse[PaginatedData[PublicEventItem]]:
    _set_public_cache(response, 600)
    data = repo.list_events(
        district_slug=district,
        event_type=event_type,
        timeframe=timeframe,
        q=q,
        page=page,
        page_size=page_size,
    )
    return success_response(request=request, data=data, message="Cultural events retrieved.")


@router.get("/events/{slug}", response_model=APIResponse[PublicEventItem])
def get_public_event_detail(
    slug: str,
    request: Request,
    response: Response,
    _: None = Depends(public_rate_limiter.check),
    repo: PublicRepository = Depends(get_public_repository),
) -> APIResponse[PublicEventItem]:
    _set_public_cache(response, 600)
    return success_response(
        request=request,
        data=repo.get_event_by_slug(slug),
        message="Event details retrieved.",
    )


@router.get("/search", response_model=APIResponse[PaginatedData[PublicSearchResultItem]])
def search_public_content(
    request: Request,
    response: Response,
    _: None = Depends(public_rate_limiter.check),
    repo: PublicRepository = Depends(get_public_repository),
    q: str = Query(default="", max_length=100),
    entity_type: str | None = Query(
        default=None,
        pattern="^(all|district|destination|service|business|culture|event)$",
    ),
    district: str | None = Query(default=None, max_length=80),
    category: str | None = Query(default=None, max_length=60),
    min_price_paise: int | None = Query(default=None, ge=0),
    max_price_paise: int | None = Query(default=None, ge=0),
    min_rating: float | None = Query(default=None, ge=1.0, le=5.0),
    available_date: date | None = Query(default=None),
    capacity: int | None = Query(default=None, ge=1, le=500),
    sort: str = Query(default="relevance", pattern="^(relevance|alpha_asc|alpha_desc|title)$"),
    page: int = Query(default=1, ge=1, le=100),
    page_size: int = Query(default=12, ge=1, le=50),
) -> APIResponse[PaginatedData[PublicSearchResultItem]]:
    _set_public_cache(response, 120)
    normalized_sort = "alpha_asc" if sort == "title" else sort
    data = repo.search_public(
        q=q,
        entity_type=entity_type,
        district_slug=district,
        category_slug=category,
        min_price_paise=min_price_paise,
        max_price_paise=max_price_paise,
        min_rating=min_rating,
        available_date=available_date,
        capacity=capacity,
        sort=normalized_sort,
        page=page,
        page_size=page_size,
    )
    return success_response(request=request, data=data, message="Search results retrieved.")


@router.get("/search/suggestions", response_model=APIResponse[list[PublicSearchSuggestion]])
def get_search_suggestions(
    request: Request,
    response: Response,
    _: None = Depends(public_rate_limiter.check),
    repo: PublicRepository = Depends(get_public_repository),
    q: str = Query(default="", max_length=100),
    limit: int = Query(default=8, ge=1, le=15),
) -> APIResponse[list[PublicSearchSuggestion]]:
    _set_public_cache(response, 60)
    return success_response(
        request=request,
        data=repo.search_suggestions(q=q, limit=limit),
        message="Search suggestions retrieved.",
    )


@router.get("/map/locations", response_model=APIResponse[list[PublicMapMarker]])
def get_public_map_locations(
    request: Request,
    response: Response,
    _: None = Depends(public_rate_limiter.check),
    repo: PublicRepository = Depends(get_public_repository),
    district: str | None = Query(default=None, max_length=80),
    category: str | None = Query(default=None, max_length=60),
    marker_type: str | None = Query(
        default=None,
        pattern="^(all|destination|business|service)$",
    ),
) -> APIResponse[list[PublicMapMarker]]:
    _set_public_cache(response, 300)
    return success_response(
        request=request,
        data=repo.get_map_locations(
            district_slug=district,
            category_slug=category,
            marker_type=marker_type,
        ),
        message="Map markers retrieved.",
    )


@router.get("/recommendations", response_model=APIResponse[SmartRecommendationsResponse])
def get_public_recommendations(
    request: Request,
    response: Response,
    _: None = Depends(public_rate_limiter.check),
    repo: PublicRepository = Depends(get_public_repository),
    district: str | None = Query(default=None, max_length=80),
    category: str | None = Query(default=None, max_length=60),
    exclude_service_slug: str | None = Query(default=None, max_length=120),
    latitude: float | None = Query(default=None, ge=-90.0, le=90.0),
    longitude: float | None = Query(default=None, ge=-180.0, le=180.0),
    user_id: str | None = Depends(get_optional_user_id),
) -> APIResponse[SmartRecommendationsResponse]:
    if not user_id and latitude is None and longitude is None:
        _set_public_cache(response, 180)
    else:
        response.headers["Cache-Control"] = "private, no-store"
    data = repo.get_smart_recommendations(
        user_id=user_id,
        district_slug=district,
        category_slug=category,
        exclude_service_slug=exclude_service_slug,
        latitude=latitude,
        longitude=longitude,
    )
    return success_response(
        request=request,
        data=data,
        message="Smart recommendations retrieved.",
    )


@router.post("/contact", response_model=APIResponse[ContactInquiryResponse])
def submit_contact_inquiry(
    request: Request,
    payload: ContactInquiryRequest,
    _: None = Depends(contact_rate_limiter.check),
    repo: PublicRepository = Depends(get_public_repository),
) -> APIResponse[ContactInquiryResponse]:
    result = repo.create_contact_inquiry(
        payload, ip_address=request.client.host if request.client else None
    )
    return success_response(request=request, data=result, message=result.message)
