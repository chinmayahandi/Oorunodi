"""Authenticated Business Owner endpoints for Phase 5 service management, pricing & availability."""

from fastapi import APIRouter, Depends, Query, Request, status

from app.core.permissions import AuthenticatedUser, require_roles
from app.core.rate_limit import auth_rate_limiter
from app.schemas.response import APIResponse
from app.schemas.service import (
    EligibleBusinessCategoryContext,
    PaginatedServiceListResponse,
    ServiceAvailabilityUpdateRequest,
    ServiceCreateRequest,
    ServiceDetailOut,
    ServiceImageManageRequest,
    ServicePricingUpdateRequest,
    ServiceStatusActionRequest,
    ServiceUpdateRequest,
)
from app.services.service_management_service import ServiceManagementService
from app.utils.response import success_response

router = APIRouter(prefix="/services", tags=["Business Services"])


def get_service_management_service() -> ServiceManagementService:
    """Dependency provider for ServiceManagementService."""
    return ServiceManagementService()


@router.get(
    "/eligible-contexts",
    response_model=APIResponse[list[EligibleBusinessCategoryContext]],
    summary="List Approved Businesses & Categories Eligible for Service Creation",
)
async def list_eligible_service_contexts(
    request: Request,
    _: None = Depends(auth_rate_limiter.check),
    current_owner: AuthenticatedUser = Depends(require_roles("business_owner")),
    service_mgr: ServiceManagementService = Depends(get_service_management_service),
) -> APIResponse[list[EligibleBusinessCategoryContext]]:
    data = service_mgr.list_eligible_contexts(current_owner)
    return success_response(
        request=request,
        data=data,
        message="Eligible business and category contexts retrieved.",
    )


@router.get(
    "/me",
    response_model=APIResponse[PaginatedServiceListResponse],
    summary="List Owned Tourism Services with Filters & Pagination",
)
async def list_my_services(
    request: Request,
    business_id: str | None = Query(default=None),
    category_slug: str | None = Query(default=None),
    publication_status: str | None = Query(default=None, alias="status"),
    q: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=50),
    _: None = Depends(auth_rate_limiter.check),
    current_owner: AuthenticatedUser = Depends(require_roles("business_owner")),
    service_mgr: ServiceManagementService = Depends(get_service_management_service),
) -> APIResponse[PaginatedServiceListResponse]:
    data = service_mgr.list_owner_services(
        owner=current_owner,
        business_id=business_id,
        category_slug=category_slug,
        publication_status=publication_status,
        q=q,
        page=page,
        page_size=page_size,
    )
    return success_response(
        request=request,
        data=data,
        message="Business services retrieved.",
    )


@router.post(
    "",
    response_model=APIResponse[ServiceDetailOut],
    status_code=status.HTTP_201_CREATED,
    summary="Create a New Category-Specific Tourism Service",
)
async def create_business_service(
    request: Request,
    payload: ServiceCreateRequest,
    _: None = Depends(auth_rate_limiter.check),
    current_owner: AuthenticatedUser = Depends(require_roles("business_owner")),
    service_mgr: ServiceManagementService = Depends(get_service_management_service),
) -> APIResponse[ServiceDetailOut]:
    detail = service_mgr.create_service(
        owner=current_owner,
        payload=payload,
        request_id=getattr(request.state, "request_id", None),
    )
    return success_response(
        request=request,
        data=detail,
        message="Service created as draft.",
    )


@router.get(
    "/{service_id}",
    response_model=APIResponse[ServiceDetailOut],
    summary="Get Owned Service Details, Pricing & Availability",
)
async def get_my_service_detail(
    request: Request,
    service_id: str,
    _: None = Depends(auth_rate_limiter.check),
    current_owner: AuthenticatedUser = Depends(require_roles("business_owner")),
    service_mgr: ServiceManagementService = Depends(get_service_management_service),
) -> APIResponse[ServiceDetailOut]:
    detail = service_mgr.get_owner_service(owner=current_owner, service_id=service_id)
    return success_response(
        request=request,
        data=detail,
        message="Service details retrieved.",
    )


@router.patch(
    "/{service_id}",
    response_model=APIResponse[ServiceDetailOut],
    summary="Update Service Core & Category-Specific Details",
)
async def update_my_service(
    request: Request,
    service_id: str,
    payload: ServiceUpdateRequest,
    _: None = Depends(auth_rate_limiter.check),
    current_owner: AuthenticatedUser = Depends(require_roles("business_owner")),
    service_mgr: ServiceManagementService = Depends(get_service_management_service),
) -> APIResponse[ServiceDetailOut]:
    detail = service_mgr.update_service(
        owner=current_owner,
        service_id=service_id,
        payload=payload,
        request_id=getattr(request.state, "request_id", None),
    )
    return success_response(
        request=request,
        data=detail,
        message="Service details updated.",
    )


@router.put(
    "/{service_id}/pricing",
    response_model=APIResponse[ServiceDetailOut],
    summary="Configure Service INR Pricing Tiers & Seasonal Rules",
)
async def update_my_service_pricing(
    request: Request,
    service_id: str,
    payload: ServicePricingUpdateRequest,
    _: None = Depends(auth_rate_limiter.check),
    current_owner: AuthenticatedUser = Depends(require_roles("business_owner")),
    service_mgr: ServiceManagementService = Depends(get_service_management_service),
) -> APIResponse[ServiceDetailOut]:
    detail = service_mgr.update_pricing(
        owner=current_owner,
        service_id=service_id,
        payload=payload,
        request_id=getattr(request.state, "request_id", None),
    )
    return success_response(
        request=request,
        data=detail,
        message="Service pricing updated.",
    )


@router.put(
    "/{service_id}/availability",
    response_model=APIResponse[ServiceDetailOut],
    summary="Configure Service Asia/Kolkata Availability & Blocked Dates",
)
async def update_my_service_availability(
    request: Request,
    service_id: str,
    payload: ServiceAvailabilityUpdateRequest,
    _: None = Depends(auth_rate_limiter.check),
    current_owner: AuthenticatedUser = Depends(require_roles("business_owner")),
    service_mgr: ServiceManagementService = Depends(get_service_management_service),
) -> APIResponse[ServiceDetailOut]:
    detail = service_mgr.update_availability(
        owner=current_owner,
        service_id=service_id,
        payload=payload,
        request_id=getattr(request.state, "request_id", None),
    )
    return success_response(
        request=request,
        data=detail,
        message="Service availability updated.",
    )


@router.patch(
    "/{service_id}/images",
    response_model=APIResponse[ServiceDetailOut],
    summary="Reorder, Set Cover, or Deactivate Service Photos",
)
async def manage_my_service_images(
    request: Request,
    service_id: str,
    payload: ServiceImageManageRequest,
    _: None = Depends(auth_rate_limiter.check),
    current_owner: AuthenticatedUser = Depends(require_roles("business_owner")),
    service_mgr: ServiceManagementService = Depends(get_service_management_service),
) -> APIResponse[ServiceDetailOut]:
    detail = service_mgr.manage_images(
        owner=current_owner,
        service_id=service_id,
        payload=payload,
        request_id=getattr(request.state, "request_id", None),
    )
    return success_response(
        request=request,
        data=detail,
        message="Service photographs updated.",
    )


@router.post(
    "/{service_id}/status",
    response_model=APIResponse[ServiceDetailOut],
    summary="Publish, Unpublish, Archive or Restore a Service",
)
async def transition_my_service_status(
    request: Request,
    service_id: str,
    payload: ServiceStatusActionRequest,
    _: None = Depends(auth_rate_limiter.check),
    current_owner: AuthenticatedUser = Depends(require_roles("business_owner")),
    service_mgr: ServiceManagementService = Depends(get_service_management_service),
) -> APIResponse[ServiceDetailOut]:
    detail = service_mgr.transition_owner_status(
        owner=current_owner,
        service_id=service_id,
        payload=payload,
        request_id=getattr(request.state, "request_id", None),
    )
    return success_response(
        request=request,
        data=detail,
        message=f"Service status updated to {detail.publication_status}.",
    )
