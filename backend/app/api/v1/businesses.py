"""Business owner account and Phase 2 onboarding status endpoints."""

from fastapi import APIRouter, Depends, Request

from app.core.permissions import AuthenticatedUser, require_roles
from app.repositories.business_repository import BusinessRepository
from app.schemas.business import BusinessOnboardingStatusResponse, BusinessSummary
from app.schemas.response import APIResponse
from app.utils.response import success_response

router = APIRouter(prefix="/businesses", tags=["Businesses"])


def get_business_repository() -> BusinessRepository:
    """Dependency provider for business repository."""
    return BusinessRepository()


@router.get(
    "/me",
    response_model=APIResponse[list[BusinessSummary]],
    summary="List Owned Businesses",
)
async def get_my_businesses(
    request: Request,
    current_user: AuthenticatedUser = Depends(require_roles("business_owner")),
    business_repo: BusinessRepository = Depends(get_business_repository),
) -> APIResponse[list[BusinessSummary]]:
    """Return businesses owned by the signed-in business owner."""
    rows = business_repo.get_owned_businesses(current_user.user_id)
    items = [BusinessSummary(**row) for row in rows]
    return success_response(request=request, data=items, message="Owned businesses retrieved.")


@router.get(
    "/onboarding-status",
    response_model=APIResponse[BusinessOnboardingStatusResponse],
    summary="Get Business Onboarding Status",
)
async def get_business_onboarding_status(
    request: Request,
    current_user: AuthenticatedUser = Depends(require_roles("business_owner")),
    business_repo: BusinessRepository = Depends(get_business_repository),
) -> APIResponse[BusinessOnboardingStatusResponse]:
    """Report whether the business owner still needs onboarding and verification (Phase 4)."""
    rows = business_repo.get_owned_businesses(current_user.user_id)
    businesses = [BusinessSummary(**row) for row in rows]
    approved_count = sum(1 for item in businesses if item.verification_status == "approved")
    pending_count = sum(1 for item in businesses if item.verification_status == "pending")

    if approved_count > 0:
        stage = "approved_active"
        onboarding_required = False
    elif pending_count > 0:
        stage = "verification_pending"
        onboarding_required = False
    elif businesses:
        stage = "action_required"
        onboarding_required = True
    else:
        stage = "business_profile_required"
        onboarding_required = True

    status_payload = BusinessOnboardingStatusResponse(
        user_id=current_user.user_id,
        account_status=current_user.account_status,
        onboarding_required=onboarding_required,
        onboarding_stage=stage,
        total_owned_businesses=len(businesses),
        approved_businesses=approved_count,
        businesses=businesses,
        next_phase_notice=(
            "Your business owner account is active. Complete business category registration and "
            "verification review are required before your listing appears publicly."
        ),
    )
    return success_response(
        request=request,
        data=status_payload,
        message="Business onboarding status verified.",
    )
