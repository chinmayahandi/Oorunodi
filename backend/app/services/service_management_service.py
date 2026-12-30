"""Application service for Phase 5 category-specific tourism service management, pricing, availability & moderation."""

from datetime import datetime, timezone
import math
from typing import Any

from fastapi import status

from app.core.exceptions import AppException
from app.core.permissions import AuthenticatedUser
from app.repositories.audit_repository import AuditRepository
from app.repositories.public_repository import invalidate_public_cache
from app.repositories.service_repository import ServiceRepository
from app.schemas.service import (
    CATEGORY_ALLOWED_PRICING_UNITS,
    CATEGORY_DEFAULT_AVAILABILITY_MODE,
    AdminServiceModerationRequest,
    EligibleBusinessCategoryContext,
    PaginatedServiceListResponse,
    ServiceAvailabilityUpdateRequest,
    ServiceCreateRequest,
    ServiceDetailOut,
    ServiceImageManageRequest,
    ServicePricingTierInput,
    ServicePricingUpdateRequest,
    ServiceStatusActionRequest,
    ServiceUpdateRequest,
    _clean_str_list,
    validate_service_category_details,
)


class ServiceManagementService:
    """Enforces ownership, approved business/category eligibility, pricing/availability validation & moderation."""

    def __init__(
        self,
        *,
        service_repo: ServiceRepository | None = None,
        audit_repo: AuditRepository | None = None,
    ) -> None:
        self.repo = service_repo or ServiceRepository()
        self.audit = audit_repo or AuditRepository()

    def _validate_pricing_units(
        self, category_slug: str, pricing: list[ServicePricingTierInput]
    ) -> None:
        allowed = CATEGORY_ALLOWED_PRICING_UNITS.get(category_slug, set())
        for tier in pricing:
            if tier.unit_type not in allowed:
                raise AppException(
                    message=(
                        f"Pricing unit '{tier.unit_type.replace('_', ' ')}' is not supported for {category_slug}. "
                        f"Allowed units: {', '.join(sorted(u.replace('_', ' ') for u in allowed))}."
                    ),
                    code="INVALID_PRICING_UNIT",
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                )

    def _serialize_pricing_rows(self, pricing: list[ServicePricingTierInput]) -> list[dict[str, Any]]:
        return [
            {
                "pricing_label": p.pricing_label.strip(),
                "unit_type": p.unit_type,
                "base_amount_paise": p.base_amount_paise,
                "discounted_amount_paise": p.discounted_amount_paise,
                "min_participants": p.min_participants,
                "max_participants": p.max_participants,
                "tax_rate_bps": p.tax_rate_bps,
                "is_active": p.is_active,
            }
            for p in pricing
        ]

    def _serialize_seasonal_rows(
        self, rules: list[Any]
    ) -> list[dict[str, Any]]:
        return [
            {
                "season_name": r.season_name.strip(),
                "start_date": r.start_date.isoformat(),
                "end_date": r.end_date.isoformat(),
                "price_paise": r.price_paise,
                "discounted_amount_paise": r.discounted_amount_paise,
                "priority": r.priority,
                "is_active": r.is_active,
            }
            for r in rules
        ]

    def _serialize_availability(
        self,
        category_slug: str,
        payload: ServiceAvailabilityUpdateRequest,
    ) -> tuple[dict[str, Any], list[dict[str, Any]]]:
        mode = payload.availability_mode or CATEGORY_DEFAULT_AVAILABILITY_MODE[category_slug]
        schedule_data = {
            "availability_mode": mode,
            "timezone": "Asia/Kolkata",
            "available_weekdays": payload.available_weekdays,
            "operating_start_time": payload.operating_start_time,
            "operating_end_time": payload.operating_end_time,
            "time_slots": [s.model_dump() for s in payload.time_slots],
            "default_capacity": payload.default_capacity,
            "is_temporarily_unavailable": payload.is_temporarily_unavailable,
            "unavailability_reason": (
                payload.unavailability_reason.strip() if payload.unavailability_reason else None
            ),
        }
        override_rows = [
            {
                "available_date": ov.available_date.isoformat(),
                "total_capacity": ov.total_capacity,
                "is_blocked": ov.is_blocked,
                "start_time": ov.start_time,
                "end_time": ov.end_time,
                "notes": ov.notes.strip() if ov.notes else None,
            }
            for ov in payload.date_overrides
        ]
        return schedule_data, override_rows

    def _require_owned_eligible_context(
        self,
        *,
        owner_user_id: str,
        business_id: str,
        category_slug: str,
        require_published_business: bool = False,
    ) -> dict[str, Any]:
        ctx = self.repo.get_business_category_eligibility(
            business_id=business_id,
            category_slug=category_slug,
        )
        if not ctx or str(ctx["business"]["owner_user_id"]) != owner_user_id:
            raise AppException(
                message="Selected business was not found under your account.",
                code="FORBIDDEN_BUSINESS_ACCESS",
                status_code=status.HTTP_403_FORBIDDEN,
            )
        biz = ctx["business"]
        if str(biz.get("verification_status")) != "approved":
            raise AppException(
                message="Only administrator-approved businesses can create or publish services.",
                code="BUSINESS_NOT_APPROVED",
                status_code=status.HTTP_403_FORBIDDEN,
            )
        if require_published_business and str(biz.get("publication_status")) != "published":
            raise AppException(
                message="Business must be actively published before publishing services.",
                code="BUSINESS_NOT_PUBLISHED",
                status_code=status.HTTP_409_CONFLICT,
            )
        if str(ctx.get("category_verification_status")) != "approved":
            raise AppException(
                message=(
                    f"The category '{ctx['category']['name']}' is not approved for this business. "
                    "Services can only be managed for approved categories."
                ),
                code="CATEGORY_NOT_APPROVED",
                status_code=status.HTTP_403_FORBIDDEN,
            )
        return ctx

    def _require_owned_bundle(self, *, owner_user_id: str, service_id: str) -> dict[str, Any]:
        bundle = self.repo.get_service_bundle(service_id)
        if not bundle or str(bundle.get("owner_user_id")) != owner_user_id:
            raise AppException(
                message="Service not found.",
                code="SERVICE_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        return bundle

    # -----------------------------------------------------------------------
    # Owner Operations
    # -----------------------------------------------------------------------

    def list_eligible_contexts(self, owner: AuthenticatedUser) -> list[EligibleBusinessCategoryContext]:
        rows = self.repo.get_eligible_owner_contexts(owner.user_id)
        return [EligibleBusinessCategoryContext(**r) for r in rows]

    def list_owner_services(
        self,
        *,
        owner: AuthenticatedUser,
        business_id: str | None,
        category_slug: str | None,
        publication_status: str | None,
        q: str | None,
        page: int,
        page_size: int,
    ) -> PaginatedServiceListResponse:
        res = self.repo.list_services_paginated(
            owner_user_id=owner.user_id,
            business_id=business_id,
            category_slug=category_slug,
            publication_status=publication_status,
            q=q,
            page=page,
            page_size=page_size,
        )
        total = int(res["total"])
        return PaginatedServiceListResponse(
            items=res["items"],
            total=total,
            page=page,
            page_size=page_size,
            total_pages=max(1, math.ceil(total / page_size)) if total > 0 else 1,
            status_counts=res["status_counts"],
        )

    def get_owner_service(self, *, owner: AuthenticatedUser, service_id: str) -> ServiceDetailOut:
        bundle = self._require_owned_bundle(owner_user_id=owner.user_id, service_id=service_id)
        return ServiceDetailOut(**bundle)

    def create_service(
        self,
        *,
        owner: AuthenticatedUser,
        payload: ServiceCreateRequest,
        request_id: str | None = None,
    ) -> ServiceDetailOut:
        slug = payload.category_slug.strip().lower()
        ctx = self._require_owned_eligible_context(
            owner_user_id=owner.user_id,
            business_id=payload.business_id,
            category_slug=slug,
        )
        biz = ctx["business"]
        cat = ctx["category"]

        if self.repo.check_duplicate_service_title(
            business_id=str(biz["id"]),
            category_id=str(cat["id"]),
            title=payload.title,
        ):
            raise AppException(
                message="A service with this name already exists under this business and category.",
                code="DUPLICATE_SERVICE_NAME",
                status_code=status.HTTP_409_CONFLICT,
            )

        try:
            clean_details = validate_service_category_details(
                slug, payload.category_details, strict=False
            )
        except Exception as exc:
            raise AppException(
                message=f"Invalid category details: {exc}",
                code="INVALID_SERVICE_DETAILS",
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            ) from exc

        if payload.pricing:
            self._validate_pricing_units(slug, payload.pricing)
            # Run deterministic seasonal check cleanly via ServicePricingUpdateRequest
            try:
                ServicePricingUpdateRequest(
                    pricing=payload.pricing, seasonal_pricing=payload.seasonal_pricing
                )
            except Exception as exc:
                raise AppException(
                    message=str(exc),
                    code="INVALID_PRICING_CONFIG",
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                ) from exc

        schedule_data: dict[str, Any] | None = None
        override_rows: list[dict[str, Any]] = []
        if payload.availability is not None:
            schedule_data, override_rows = self._serialize_availability(slug, payload.availability)
        else:
            schedule_data = {
                "availability_mode": CATEGORY_DEFAULT_AVAILABILITY_MODE[slug],
                "timezone": "Asia/Kolkata",
                "available_weekdays": [1, 2, 3, 4, 5, 6, 7],
                "operating_start_time": "08:00",
                "operating_end_time": "20:00",
                "time_slots": [],
                "default_capacity": 1,
                "is_temporarily_unavailable": False,
                "unavailability_reason": None,
            }

        service_id = self.repo.create_service(
            business_id=str(biz["id"]),
            category_id=str(cat["id"]),
            category_slug=slug,
            service_data={
                "title": payload.title.strip(),
                "summary": payload.summary.strip() if payload.summary else None,
                "description": payload.description.strip() if payload.description else None,
                "district_id": payload.district_id or biz.get("district_id"),
                "locality": (payload.locality or biz.get("locality") or None),
                "location_label": payload.location_label.strip() if payload.location_label else None,
                "latitude": payload.latitude,
                "longitude": payload.longitude,
                "included_items": payload.included_items,
                "excluded_items": payload.excluded_items,
            },
            category_details=clean_details,
            pricing_rows=self._serialize_pricing_rows(payload.pricing),
            seasonal_rows=self._serialize_seasonal_rows(payload.seasonal_pricing),
            schedule_data=schedule_data,
            override_rows=override_rows,
        )

        self.audit.record_event(
            actor_user_id=owner.user_id,
            actor_role="business_owner",
            event_type="service_created",
            resource_type="services",
            resource_id=service_id,
            request_id=request_id,
            metadata={"business_id": str(biz["id"]), "category_slug": slug},
        )
        bundle = self.repo.get_service_bundle(service_id)
        assert bundle is not None
        return ServiceDetailOut(**bundle)

    def update_service(
        self,
        *,
        owner: AuthenticatedUser,
        service_id: str,
        payload: ServiceUpdateRequest,
        request_id: str | None = None,
    ) -> ServiceDetailOut:
        bundle = self._require_owned_bundle(owner_user_id=owner.user_id, service_id=service_id)
        if bundle["publication_status"] == "archived":
            raise AppException(
                message="Archived services must be restored to draft before editing.",
                code="INVALID_EDIT_STATE",
                status_code=status.HTTP_409_CONFLICT,
            )

        slug = str(bundle["category_slug"])
        core_patch: dict[str, Any] = {}
        if payload.title is not None:
            if self.repo.check_duplicate_service_title(
                business_id=str(bundle["business_id"]),
                category_id=str(bundle["category_id"]),
                title=payload.title,
                exclude_service_id=service_id,
            ):
                raise AppException(
                    message="Another service under this business and category already uses this name.",
                    code="DUPLICATE_SERVICE_NAME",
                    status_code=status.HTTP_409_CONFLICT,
                )
            core_patch["title"] = payload.title.strip()
        if payload.summary is not None:
            core_patch["summary"] = payload.summary.strip()
        if payload.description is not None:
            core_patch["description"] = payload.description.strip()
        if payload.district_id is not None:
            core_patch["district_id"] = payload.district_id or None
        if payload.locality is not None:
            core_patch["locality"] = payload.locality.strip()
        if payload.location_label is not None:
            core_patch["location_label"] = payload.location_label.strip()
        if payload.latitude is not None:
            core_patch["latitude"] = payload.latitude
        if payload.longitude is not None:
            core_patch["longitude"] = payload.longitude
        if payload.included_items is not None:
            core_patch["included_items"] = payload.included_items
        if payload.excluded_items is not None:
            core_patch["excluded_items"] = payload.excluded_items

        clean_details: dict[str, Any] | None = None
        if payload.category_details is not None:
            merged = {**(bundle.get("category_details") or {}), **payload.category_details}
            is_strict = bundle["publication_status"] == "published"
            try:
                clean_details = validate_service_category_details(slug, merged, strict=is_strict)
            except Exception as exc:
                raise AppException(
                    message=f"Invalid details for {bundle.get('category_name') or slug}: {exc}",
                    code="INVALID_SERVICE_DETAILS",
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                ) from exc

        self.repo.update_service_core_and_details(
            service_id=service_id,
            category_slug=slug,
            core_patch=core_patch,
            category_details=clean_details,
        )
        if bundle["publication_status"] == "published":
            invalidate_public_cache()

        self.audit.record_event(
            actor_user_id=owner.user_id,
            actor_role="business_owner",
            event_type="service_updated",
            resource_type="services",
            resource_id=service_id,
            request_id=request_id,
        )
        updated = self.repo.get_service_bundle(service_id)
        assert updated is not None
        return ServiceDetailOut(**updated)

    def update_pricing(
        self,
        *,
        owner: AuthenticatedUser,
        service_id: str,
        payload: ServicePricingUpdateRequest,
        request_id: str | None = None,
    ) -> ServiceDetailOut:
        bundle = self._require_owned_bundle(owner_user_id=owner.user_id, service_id=service_id)
        if bundle["publication_status"] == "archived":
            raise AppException(
                message="Restore archived service before modifying pricing.",
                code="INVALID_EDIT_STATE",
                status_code=status.HTTP_409_CONFLICT,
            )

        slug = str(bundle["category_slug"])
        self._validate_pricing_units(slug, payload.pricing)
        self.repo.replace_service_pricing(
            service_id=service_id,
            pricing_rows=self._serialize_pricing_rows(payload.pricing),
            seasonal_rows=self._serialize_seasonal_rows(payload.seasonal_pricing),
        )
        if bundle["publication_status"] == "published":
            invalidate_public_cache()

        self.audit.record_event(
            actor_user_id=owner.user_id,
            actor_role="business_owner",
            event_type="service_pricing_updated",
            resource_type="services",
            resource_id=service_id,
            request_id=request_id,
        )
        updated = self.repo.get_service_bundle(service_id)
        assert updated is not None
        return ServiceDetailOut(**updated)

    def update_availability(
        self,
        *,
        owner: AuthenticatedUser,
        service_id: str,
        payload: ServiceAvailabilityUpdateRequest,
        request_id: str | None = None,
    ) -> ServiceDetailOut:
        bundle = self._require_owned_bundle(owner_user_id=owner.user_id, service_id=service_id)
        if bundle["publication_status"] == "archived":
            raise AppException(
                message="Restore archived service before modifying availability.",
                code="INVALID_EDIT_STATE",
                status_code=status.HTTP_409_CONFLICT,
            )

        slug = str(bundle["category_slug"])
        schedule_data, override_rows = self._serialize_availability(slug, payload)

        # Prevent reducing inventory or blocking dates that conflict with active bookings/holds
        reserved_rows = (
            self.repo.list_reserved_date_rows(service_id)
            if hasattr(self.repo, "list_reserved_date_rows")
            else []
        )
        if reserved_rows:
            override_by_date = {str(r["available_date"]): r for r in override_rows}
            new_default_cap = int(schedule_data.get("default_capacity") or 0)
            for rr in reserved_rows:
                d_iso = str(rr["available_date"])
                res_cap = int(rr.get("reserved_capacity") or 0)
                ov = override_by_date.get(d_iso)
                if ov:
                    if ov.get("is_blocked"):
                        raise AppException(
                            message=f"Date {d_iso} already has {res_cap} active booking(s) or hold(s) and cannot be blocked.",
                            code="INVENTORY_CONFLICT_WITH_BOOKINGS",
                            status_code=status.HTTP_409_CONFLICT,
                        )
                    if int(ov.get("total_capacity") or 0) < res_cap:
                        raise AppException(
                            message=f"Capacity on {d_iso} cannot be reduced below {res_cap} active booking(s) or hold(s).",
                            code="INVENTORY_CONFLICT_WITH_BOOKINGS",
                            status_code=status.HTTP_409_CONFLICT,
                        )
                elif new_default_cap < res_cap:
                    raise AppException(
                        message=f"Default capacity ({new_default_cap}) conflicts with {res_cap} active reservation(s) on {d_iso}.",
                        code="INVENTORY_CONFLICT_WITH_BOOKINGS",
                        status_code=status.HTTP_409_CONFLICT,
                    )

        self.repo.replace_service_availability(
            service_id=service_id,
            schedule_data=schedule_data,
            override_rows=override_rows,
        )
        if bundle["publication_status"] == "published":
            invalidate_public_cache()

        self.audit.record_event(
            actor_user_id=owner.user_id,
            actor_role="business_owner",
            event_type="service_availability_updated",
            resource_type="services",
            resource_id=service_id,
            request_id=request_id,
        )
        updated = self.repo.get_service_bundle(service_id)
        assert updated is not None
        return ServiceDetailOut(**updated)

    def manage_images(
        self,
        *,
        owner: AuthenticatedUser,
        service_id: str,
        payload: ServiceImageManageRequest,
        request_id: str | None = None,
    ) -> ServiceDetailOut:
        bundle = self._require_owned_bundle(owner_user_id=owner.user_id, service_id=service_id)
        if bundle["publication_status"] == "archived":
            raise AppException(
                message="Restore archived service before editing photos.",
                code="INVALID_EDIT_STATE",
                status_code=status.HTTP_409_CONFLICT,
            )
        self.repo.manage_service_images(
            service_id=service_id,
            cover_image_id=payload.cover_image_id,
            ordered_image_ids=payload.ordered_image_ids,
            remove_image_id=payload.remove_image_id,
        )
        if bundle["publication_status"] == "published":
            invalidate_public_cache()
        self.audit.record_event(
            actor_user_id=owner.user_id,
            actor_role="business_owner",
            event_type="service_images_updated",
            resource_type="services",
            resource_id=service_id,
            request_id=request_id,
        )
        updated = self.repo.get_service_bundle(service_id)
        assert updated is not None
        return ServiceDetailOut(**updated)

    def transition_owner_status(
        self,
        *,
        owner: AuthenticatedUser,
        service_id: str,
        payload: ServiceStatusActionRequest,
        request_id: str | None = None,
    ) -> ServiceDetailOut:
        bundle = self._require_owned_bundle(owner_user_id=owner.user_id, service_id=service_id)
        prev = str(bundle["publication_status"])
        action = payload.action
        now_iso = datetime.now(timezone.utc).isoformat()

        transition_map: dict[str, tuple[set[str], str, dict[str, Any]]] = {
            "publish": ({"draft", "unpublished"}, "published", {"published_at": now_iso, "moderation_reason": None}),
            "unpublish": ({"published"}, "unpublished", {}),
            "archive": ({"draft", "published", "unpublished"}, "archived", {"archived_at": now_iso, "is_active": False}),
            "restore_draft": ({"archived"}, "draft", {"archived_at": None, "is_active": True}),
        }
        allowed_prev, new_status, patch = transition_map[action]
        if prev not in allowed_prev:
            raise AppException(
                message=f"Cannot run '{action.replace('_', ' ')}' when service status is '{prev}'.",
                code="INVALID_STATUS_TRANSITION",
                status_code=status.HTTP_409_CONFLICT,
            )

        if action == "publish":
            self._require_owned_eligible_context(
                owner_user_id=owner.user_id,
                business_id=str(bundle["business_id"]),
                category_slug=str(bundle["category_slug"]),
                require_published_business=True,
            )
            if not (bundle.get("pricing") or []):
                raise AppException(
                    message="Configure at least one INR pricing tier before publishing this service.",
                    code="PRICING_REQUIRED",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            if not bundle.get("availability_schedule"):
                raise AppException(
                    message="Configure availability schedule and capacity before publishing.",
                    code="AVAILABILITY_REQUIRED",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            if not (bundle.get("description") or bundle.get("summary")):
                raise AppException(
                    message="Provide a service summary or description before publishing.",
                    code="DESCRIPTION_REQUIRED",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            details_payload = dict(bundle.get("category_details") or {})
            if (
                str(bundle["category_slug"]) == "tourist-guides"
                and not _clean_str_list(details_payload.get("destinations_covered"))
            ):
                fallback_locs = _clean_str_list(
                    [
                        str(bundle.get("locality") or ""),
                        str(details_payload.get("meeting_location") or ""),
                        str(bundle.get("district_name") or ""),
                    ]
                )
                if fallback_locs:
                    details_payload["destinations_covered"] = fallback_locs
                    self.repo.update_service_core_and_details(
                        service_id=service_id,
                        category_slug="tourist-guides",
                        core_patch={},
                        category_details=details_payload,
                    )
            try:
                validate_service_category_details(
                    str(bundle["category_slug"]),
                    details_payload,
                    strict=True,
                )
            except Exception as exc:
                errors_fn = getattr(exc, "errors", None)
                if callable(errors_fn):
                    parts = []
                    for err_item in errors_fn():
                        loc = ".".join(str(p) for p in err_item.get("loc", [])) or "field"
                        label = loc.replace("_", " ").title()
                        msg_text = str(err_item.get("msg") or "invalid value")
                        if "at least 1 item" in msg_text:
                            msg_text = "please add at least one entry"
                        parts.append(f"{label} ({msg_text})")
                    detail_msg = "; ".join(parts)
                else:
                    detail_msg = str(exc)
                raise AppException(
                    message=f"Complete required category details in Step 2 before publishing: {detail_msg}",
                    code="INCOMPLETE_CATEGORY_DETAILS",
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                ) from exc

        try:
            self.repo.transition_service_status(
                service_id=service_id,
                prev_status=prev,
                new_status=new_status,
                patch=patch,
            )
        except RuntimeError as exc:
            if str(exc) == "STATUS_CONFLICT":
                raise AppException(
                    message="Service status changed concurrently. Refresh and retry.",
                    code="INVALID_STATUS_TRANSITION",
                    status_code=status.HTTP_409_CONFLICT,
                ) from exc
            raise

        invalidate_public_cache()
        self.audit.record_event(
            actor_user_id=owner.user_id,
            actor_role="business_owner",
            event_type=f"service_status_{action}",
            resource_type="services",
            resource_id=service_id,
            request_id=request_id,
            metadata={"previous_status": prev, "new_status": new_status},
        )
        updated = self.repo.get_service_bundle(service_id)
        assert updated is not None
        return ServiceDetailOut(**updated)

    # -----------------------------------------------------------------------
    # Administrator Moderation Operations
    # -----------------------------------------------------------------------

    def admin_list_services(
        self,
        *,
        business_id: str | None,
        category_slug: str | None,
        publication_status: str | None,
        q: str | None,
        page: int,
        page_size: int,
    ) -> PaginatedServiceListResponse:
        res = self.repo.list_services_paginated(
            owner_user_id=None,
            business_id=business_id,
            category_slug=category_slug,
            publication_status=publication_status,
            q=q,
            page=page,
            page_size=page_size,
        )
        total = int(res["total"])
        return PaginatedServiceListResponse(
            items=res["items"],
            total=total,
            page=page,
            page_size=page_size,
            total_pages=max(1, math.ceil(total / page_size)) if total > 0 else 1,
            status_counts=res["status_counts"],
        )

    def admin_get_service(self, service_id: str) -> ServiceDetailOut:
        bundle = self.repo.get_service_bundle(service_id)
        if not bundle:
            raise AppException(
                message="Service not found.",
                code="SERVICE_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        return ServiceDetailOut(**bundle)

    def admin_moderate_service(
        self,
        *,
        admin: AuthenticatedUser,
        service_id: str,
        payload: AdminServiceModerationRequest,
        request_id: str | None = None,
    ) -> ServiceDetailOut:
        bundle = self.repo.get_service_bundle(service_id)
        if not bundle:
            raise AppException(
                message="Service not found.",
                code="SERVICE_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        prev = str(bundle["publication_status"])
        action = payload.action
        reason = payload.reason.strip() if payload.reason else None
        now_iso = datetime.now(timezone.utc).isoformat()

        if action in ("unpublish", "archive") and not reason:
            raise AppException(
                message="Provide a moderation reason when unpublishing or archiving a service.",
                code="REASON_REQUIRED",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        if action == "unpublish":
            if prev != "published":
                raise AppException(
                    message="Only currently published services can be unpublished.",
                    code="INVALID_STATUS_TRANSITION",
                    status_code=status.HTTP_409_CONFLICT,
                )
            new_status = "unpublished"
            patch = {"moderation_reason": reason, "moderated_by": admin.user_id, "moderated_at": now_iso}
        elif action == "archive":
            if prev == "archived":
                raise AppException(
                    message="Service is already archived.",
                    code="INVALID_STATUS_TRANSITION",
                    status_code=status.HTTP_409_CONFLICT,
                )
            new_status = "archived"
            patch = {
                "archived_at": now_iso,
                "is_active": False,
                "moderation_reason": reason,
                "moderated_by": admin.user_id,
                "moderated_at": now_iso,
            }
        else:
            # restore: require BOTH business AND category to be currently eligible & approved!
            if prev not in ("unpublished", "archived"):
                raise AppException(
                    message="Only unpublished or archived services can be restored.",
                    code="INVALID_STATUS_TRANSITION",
                    status_code=status.HTTP_409_CONFLICT,
                )
            if (
                str(bundle.get("business_verification_status")) != "approved"
                or str(bundle.get("business_publication_status")) != "published"
                or str(bundle.get("category_verification_status")) != "approved"
            ):
                raise AppException(
                    message="Cannot restore service because its business or category is not currently approved and published.",
                    code="INELIGIBLE_FOR_RESTORE",
                    status_code=status.HTTP_409_CONFLICT,
                )
            new_status = "unpublished"
            patch = {
                "archived_at": None,
                "is_active": True,
                "moderation_reason": reason,
                "moderated_by": admin.user_id,
                "moderated_at": now_iso,
            }

        try:
            self.repo.transition_service_status(
                service_id=service_id,
                prev_status=prev,
                new_status=new_status,
                patch=patch,
            )
        except RuntimeError as exc:
            if str(exc) == "STATUS_CONFLICT":
                raise AppException(
                    message="Service status changed concurrently. Refresh and retry.",
                    code="INVALID_STATUS_TRANSITION",
                    status_code=status.HTTP_409_CONFLICT,
                ) from exc
            raise

        self.repo.record_moderation_log(
            service_id=service_id,
            moderator_admin_id=admin.user_id,
            action=action,
            previous_status=prev,
            new_status=new_status,
            reason=reason,
        )
        invalidate_public_cache()
        self.audit.record_event(
            actor_user_id=admin.user_id,
            actor_role="admin",
            event_type=f"admin_service_{action}",
            resource_type="services",
            resource_id=service_id,
            request_id=request_id,
            metadata={"previous_status": prev, "new_status": new_status, "reason": reason},
        )
        updated = self.repo.get_service_bundle(service_id)
        assert updated is not None
        return ServiceDetailOut(**updated)
