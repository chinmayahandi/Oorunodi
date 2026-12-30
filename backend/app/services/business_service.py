"""Application service for Phase 4 business registration, validation, verification workflow & notifications."""

import logging
from typing import Any

from fastapi import BackgroundTasks, status

from app.core.exceptions import AppException
from app.core.permissions import AuthenticatedUser
from app.repositories.audit_repository import AuditRepository
from app.repositories.business_repository import BusinessRepository
from app.repositories.public_repository import invalidate_public_cache
from app.schemas.business import (
    AdminBusinessDecisionRequest,
    AdminBusinessDetail,
    AdminBusinessListResponse,
    AdminCategoryDecisionRequest,
    AdminDocumentDecisionRequest,
    BusinessDraftCreateRequest,
    BusinessDraftUpdateRequest,
    BusinessOwnerDetail,
    BusinessPublicProfileUpdateRequest,
    BusinessSubmitRequest,
    validate_category_details_for_slug,
)
from app.services.email_service import EmailService

logger = logging.getLogger("oorunodi.services.business")

_ADMIN_TRANSITIONS: dict[str, tuple[set[str], str, str, str]] = {
    # action -> (allowed_prev_app_statuses, new_app_status, new_ver_status, new_pub_status)
    "start_review": ({"submitted"}, "under_review", "pending", "draft"),
    "request_correction": ({"under_review"}, "correction_required", "pending", "draft"),
    "approve": ({"under_review"}, "approved", "approved", "published"),
    "reject": ({"under_review"}, "rejected", "rejected", "unpublished"),
    "suspend": ({"approved"}, "suspended", "suspended", "unpublished"),
    "reinstate": ({"suspended"}, "approved", "approved", "published"),
}


class BusinessService:
    """Enforces ownership, category/document completeness, state transitions, cache invalidation, and Resend alerts."""

    def __init__(
        self,
        *,
        business_repo: BusinessRepository | None = None,
        audit_repo: AuditRepository | None = None,
        email_service: EmailService | None = None,
    ) -> None:
        self.repo = business_repo or BusinessRepository()
        self.audit = audit_repo or AuditRepository()
        self.email = email_service or EmailService()

    def _validate_categories_payload(
        self,
        categories_input: list[Any],
        *,
        strict: bool,
    ) -> list[dict[str, Any]]:
        slugs = [c.category_slug.strip().lower() for c in categories_input]
        if len(set(slugs)) != len(slugs):
            raise AppException(
                message="Duplicate service categories cannot be selected for the same business.",
                code="DUPLICATE_CATEGORY",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        cat_map = self.repo.get_categories_by_slugs(slugs)
        if len(cat_map) != len(slugs):
            raise AppException(
                message="One or more selected categories are invalid or inactive.",
                code="INVALID_CATEGORY",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        prepared: list[dict[str, Any]] = []
        for idx, entry in enumerate(categories_input):
            slug = entry.category_slug.strip().lower()
            try:
                clean_details = validate_category_details_for_slug(
                    slug, entry.details, strict=strict
                )
            except Exception as exc:
                raise AppException(
                    message=f"Invalid details for {cat_map[slug]['name']}: {exc}",
                    code="INVALID_CATEGORY_DETAILS",
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                ) from exc
            prepared.append(
                {
                    "category_id": str(cat_map[slug]["id"]),
                    "category_slug": slug,
                    "is_primary": bool(entry.is_primary or idx == 0),
                    "details": clean_details,
                }
            )
        return prepared

    def _check_required_documents_satisfied(
        self,
        *,
        bundle: dict[str, Any],
        target_category_ids: set[str] | None = None,
    ) -> None:
        """Ensure every required document type for the selected/approved categories exists and is not rejected."""
        docs = bundle.get("documents") or []
        valid_docs = [d for d in docs if d.get("verification_status") != "rejected"]
        available_types = {str(d.get("document_type")) for d in valid_docs}
        cats = bundle.get("categories") or []
        reqs = bundle.get("document_requirements") or []

        relevant_cat_ids = (
            target_category_ids
            if target_category_ids is not None
            else {str(c["category_id"]) for c in cats}
        )
        missing_labels: list[str] = []
        seen_keys: set[str] = set()
        for req in reqs:
            if str(req.get("category_id")) not in relevant_cat_ids:
                continue
            if not req.get("is_required"):
                continue
            req_type = str(req.get("document_type"))
            req_label = str(req.get("label") or req_type)
            if req_type not in available_types and req_label not in seen_keys:
                seen_keys.add(req_label)
                missing_labels.append(req_label)

        if missing_labels:
            raise AppException(
                message=(
                    "Required verification documents are missing or rejected: "
                    + "; ".join(missing_labels)
                ),
                code="MISSING_REQUIRED_DOCUMENTS",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

    def _notify_and_email_owner(
        self,
        *,
        bundle: dict[str, Any],
        event_type: str,
        title: str,
        body: str,
        reason: str | None = None,
        version_number: int | None = None,
    ) -> None:
        owner_id = str(bundle["owner_user_id"])
        reg_ref = str(bundle["registration_ref"])
        biz_name = str(bundle["business_name"])
        ver = version_number or int(bundle.get("current_version") or 1)

        self.repo.create_notification(
            user_id=owner_id,
            notification_type=event_type,
            title=title,
            body=body,
            metadata={"business_id": str(bundle["id"]), "registration_ref": reg_ref},
        )

        self._dispatch_owner_email(
            bundle=bundle,
            event_type=event_type,
            reason=reason,
            version_number=ver,
        )

    def _send_owner_email_only(
        self,
        *,
        owner_id: str,
        owner_email: str,
        owner_name: str,
        business_id: str,
        biz_name: str,
        reg_ref: str,
        event_type: str,
        reason: str | None,
        ver: int,
        idem: str,
    ) -> None:
        if not owner_email:
            return
        try:
            if event_type == "business_submitted":
                self.email.send_business_submitted_email(
                    user_id=owner_id,
                    recipient_email=owner_email,
                    owner_name=owner_name,
                    business_name=biz_name,
                    registration_ref=reg_ref,
                    idempotency_key=idem,
                )
            elif event_type == "business_under_review":
                self.email.send_business_under_review_email(
                    user_id=owner_id,
                    recipient_email=owner_email,
                    owner_name=owner_name,
                    business_name=biz_name,
                    registration_ref=reg_ref,
                    idempotency_key=idem,
                )
            elif event_type == "business_correction_required":
                self.email.send_business_correction_required_email(
                    user_id=owner_id,
                    recipient_email=owner_email,
                    owner_name=owner_name,
                    business_name=biz_name,
                    registration_ref=reg_ref,
                    reason=reason or "Updates requested during verification review.",
                    idempotency_key=idem,
                )
            elif event_type == "business_resubmitted":
                self.email.send_business_resubmitted_email(
                    user_id=owner_id,
                    recipient_email=owner_email,
                    owner_name=owner_name,
                    business_name=biz_name,
                    registration_ref=reg_ref,
                    version_number=ver,
                    idempotency_key=idem,
                )
            elif event_type == "business_approved":
                self.email.send_business_approved_email(
                    user_id=owner_id,
                    recipient_email=owner_email,
                    owner_name=owner_name,
                    business_name=biz_name,
                    registration_ref=reg_ref,
                    idempotency_key=idem,
                )
            elif event_type == "business_rejected":
                self.email.send_business_rejected_email(
                    user_id=owner_id,
                    recipient_email=owner_email,
                    owner_name=owner_name,
                    business_name=biz_name,
                    reason=reason or "Application could not be approved.",
                    idempotency_key=idem,
                )
            elif event_type == "business_suspended":
                self.email.send_business_suspended_email(
                    user_id=owner_id,
                    recipient_email=owner_email,
                    owner_name=owner_name,
                    business_name=biz_name,
                    registration_ref=reg_ref,
                    reason=reason or "Listing suspended pending verification compliance.",
                    idempotency_key=idem,
                )
            elif event_type == "business_reinstated":
                self.email.send_business_reinstated_email(
                    user_id=owner_id,
                    recipient_email=owner_email,
                    owner_name=owner_name,
                    business_name=biz_name,
                    registration_ref=reg_ref,
                    reason=reason,
                    idempotency_key=idem,
                )
        except Exception as exc:
            logger.warning(
                "Business email dispatch failed non-fatally for business=%s (%s)",
                business_id,
                type(exc).__name__,
            )

    def _dispatch_owner_email(
        self,
        *,
        bundle: dict[str, Any],
        event_type: str,
        reason: str | None = None,
        version_number: int | None = None,
        background_tasks: BackgroundTasks | None = None,
    ) -> None:
        owner_id = str(bundle["owner_user_id"])
        reg_ref = str(bundle["registration_ref"])
        biz_name = str(bundle["business_name"])
        owner_email = str(bundle.get("owner_email") or "").strip()
        if not owner_email:
            return
        owner_name = str(bundle.get("owner_name") or "Business Partner").strip()
        ver = version_number or int(bundle.get("current_version") or 1)
        # Version-scoped idempotency prevents duplicate approval/rejection emails on retries or double-clicks
        if event_type in ("business_suspended", "business_reinstated"):
            idem = f"biz:{bundle['id']}:{event_type}:v{ver}:{len(bundle.get('verification_history') or [])}"
        else:
            idem = f"biz:{bundle['id']}:{event_type}:v{ver}"

        kwargs = {
            "owner_id": owner_id,
            "owner_email": owner_email,
            "owner_name": owner_name,
            "business_id": str(bundle["id"]),
            "biz_name": biz_name,
            "reg_ref": reg_ref,
            "event_type": event_type,
            "reason": reason,
            "ver": ver,
            "idem": idem,
        }
        if background_tasks is not None:
            background_tasks.add_task(self._send_owner_email_only, **kwargs)
        else:
            self._send_owner_email_only(**kwargs)

    # -----------------------------------------------------------------------
    # Owner Operations
    # -----------------------------------------------------------------------

    def create_draft(
        self,
        *,
        owner: AuthenticatedUser,
        payload: BusinessDraftCreateRequest,
        request_id: str | None = None,
    ) -> BusinessOwnerDetail:
        if not self.repo.validate_district_taluk(payload.location.district_id, payload.location.taluk_id):
            raise AppException(
                message="Selected Karnataka district or taluk is invalid.",
                code="INVALID_LOCATION",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        categories = self._validate_categories_payload(payload.categories, strict=False)
        biz_id = self.repo.create_business_draft(
            owner_user_id=owner.user_id,
            business_data={
                "business_name": payload.business_name.strip(),
                "ownership_type": payload.ownership_type,
                "description": payload.description.strip() if payload.description else None,
                "contact_email": str(payload.contact_email or owner.email).strip().lower(),
                "contact_phone": payload.contact_phone,
                "alternate_phone": payload.alternate_phone,
                "website_url": payload.website_url.strip() if payload.website_url else None,
            },
            location_data=payload.location.model_dump(),
            category_entries=categories,
        )
        self.audit.record_event(
            actor_user_id=owner.user_id,
            actor_role="business_owner",
            event_type="business_draft_created",
            resource_type="businesses",
            resource_id=biz_id,
            request_id=request_id,
        )
        bundle = self.repo.get_business_bundle(business_id=biz_id, include_admin_notes=False)
        assert bundle is not None
        return BusinessOwnerDetail(**bundle)

    def get_owned_detail(self, *, owner: AuthenticatedUser, business_id: str) -> BusinessOwnerDetail:
        bundle = self.repo.get_business_bundle(business_id=business_id, include_admin_notes=False)
        if not bundle or str(bundle["owner_user_id"]) != owner.user_id:
            raise AppException(
                message="Business application not found.",
                code="BUSINESS_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        return BusinessOwnerDetail(**bundle)

    def update_draft(
        self,
        *,
        owner: AuthenticatedUser,
        business_id: str,
        payload: BusinessDraftUpdateRequest,
        request_id: str | None = None,
    ) -> BusinessOwnerDetail:
        existing = self.repo.get_business_bundle(business_id=business_id, include_admin_notes=False)
        if not existing or str(existing["owner_user_id"]) != owner.user_id:
            raise AppException(
                message="Business application not found.",
                code="BUSINESS_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        app_status = str(existing["application_status"])
        if app_status not in ("draft", "correction_required"):
            raise AppException(
                message=f"Application cannot be edited while in '{app_status.replace('_', ' ')}' status.",
                code="INVALID_EDIT_STATE",
                status_code=status.HTTP_409_CONFLICT,
            )

        if payload.location is not None and not self.repo.validate_district_taluk(
            payload.location.district_id, payload.location.taluk_id
        ):
            raise AppException(
                message="Selected Karnataka district or taluk is invalid.",
                code="INVALID_LOCATION",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        patch: dict[str, Any] = {}
        if payload.business_name is not None:
            patch["business_name"] = payload.business_name.strip()
        if payload.ownership_type is not None:
            patch["ownership_type"] = payload.ownership_type
        if payload.description is not None:
            patch["description"] = payload.description.strip()
        if payload.contact_email is not None:
            patch["contact_email"] = str(payload.contact_email).strip().lower()
        if payload.contact_phone is not None:
            patch["contact_phone"] = payload.contact_phone
        if payload.alternate_phone is not None:
            patch["alternate_phone"] = payload.alternate_phone
        if payload.website_url is not None:
            patch["website_url"] = payload.website_url.strip() or None

        cats = (
            self._validate_categories_payload(payload.categories, strict=False)
            if payload.categories is not None
            else None
        )
        self.repo.update_business_draft(
            business_id=business_id,
            business_patch=patch,
            location_data=payload.location.model_dump() if payload.location is not None else None,
            category_entries=cats,
        )
        self.audit.record_event(
            actor_user_id=owner.user_id,
            actor_role="business_owner",
            event_type="business_draft_updated",
            resource_type="businesses",
            resource_id=business_id,
            request_id=request_id,
        )
        updated = self.repo.get_business_bundle(business_id=business_id, include_admin_notes=False)
        assert updated is not None
        return BusinessOwnerDetail(**updated)

    def update_public_profile(
        self,
        *,
        owner: AuthenticatedUser,
        business_id: str,
        payload: BusinessPublicProfileUpdateRequest,
        request_id: str | None = None,
    ) -> BusinessOwnerDetail:
        existing = self.repo.get_business_bundle(business_id=business_id, include_admin_notes=False)
        if not existing or str(existing["owner_user_id"]) != owner.user_id:
            raise AppException(
                message="Business not found.",
                code="BUSINESS_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        app_status = str(existing["application_status"])
        if app_status in ("rejected", "suspended"):
            raise AppException(
                message=f"Business profile cannot be updated while '{app_status}'.",
                code="INVALID_EDIT_STATE",
                status_code=status.HTTP_409_CONFLICT,
            )

        biz_patch: dict[str, Any] = {}
        addr_patch: dict[str, Any] = {}
        if payload.description is not None:
            biz_patch["description"] = payload.description.strip() or None
        if payload.contact_email is not None:
            biz_patch["contact_email"] = str(payload.contact_email).strip().lower()
        if payload.contact_phone is not None:
            biz_patch["contact_phone"] = payload.contact_phone
        if payload.alternate_phone is not None:
            biz_patch["alternate_phone"] = payload.alternate_phone
        if payload.website_url is not None:
            biz_patch["website_url"] = payload.website_url.strip() or None
        if payload.locality is not None:
            cleaned_loc = payload.locality.strip() or None
            biz_patch["locality"] = cleaned_loc
            if cleaned_loc is not None:
                addr_patch["locality"] = cleaned_loc
        if payload.address_line_1 is not None and payload.address_line_1.strip():
            addr_patch["address_line_1"] = payload.address_line_1.strip()
        if payload.address_line_2 is not None:
            addr_patch["address_line_2"] = payload.address_line_2.strip() or None
        if payload.postal_code is not None:
            addr_patch["postal_code"] = payload.postal_code
        if payload.latitude is not None:
            addr_patch["latitude"] = payload.latitude
        if payload.longitude is not None:
            addr_patch["longitude"] = payload.longitude

        self.repo.update_approved_public_profile(
            business_id=business_id,
            business_patch=biz_patch,
            address_patch=addr_patch,
        )
        if app_status == "approved":
            invalidate_public_cache()

        self.audit.record_event(
            actor_user_id=owner.user_id,
            actor_role="business_owner",
            event_type="business_public_profile_updated",
            resource_type="businesses",
            resource_id=business_id,
            request_id=request_id,
        )
        updated = self.repo.get_business_bundle(business_id=business_id, include_admin_notes=False)
        assert updated is not None
        return BusinessOwnerDetail(**updated)

    def submit_application(
        self,
        *,
        owner: AuthenticatedUser,
        business_id: str,
        payload: BusinessSubmitRequest,
        request_id: str | None = None,
    ) -> BusinessOwnerDetail:
        bundle = self.repo.get_business_bundle(business_id=business_id, include_admin_notes=False)
        if not bundle or str(bundle["owner_user_id"]) != owner.user_id:
            raise AppException(
                message="Business application not found.",
                code="BUSINESS_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )

        app_status = str(bundle["application_status"])
        if app_status not in ("draft", "correction_required"):
            raise AppException(
                message=(
                    "Application has already been submitted or is not awaiting submission."
                    if app_status == "submitted"
                    else f"Cannot submit an application in '{app_status}' status."
                ),
                code="INVALID_SUBMISSION_STATE",
                status_code=status.HTTP_409_CONFLICT,
            )

        # Strict completeness validation prior to submission
        missing_fields: list[str] = []
        if not bundle.get("ownership_type"):
            missing_fields.append("Ownership type")
        if not bundle.get("description") or len(str(bundle.get("description") or "").strip()) < 20:
            missing_fields.append("Business description (at least 20 characters)")
        if not bundle.get("contact_email"):
            missing_fields.append("Contact email")
        if not bundle.get("contact_phone"):
            missing_fields.append("Contact phone")

        loc = bundle.get("location") or {}
        if not loc.get("district_id"):
            missing_fields.append("Karnataka district")
        if not str(loc.get("locality") or "").strip():
            missing_fields.append("Locality / Town")
        if not str(loc.get("address_line_1") or "").strip():
            missing_fields.append("Street / Building address")
        if not str(loc.get("postal_code") or "").strip():
            missing_fields.append("6-digit Karnataka PIN code")

        if missing_fields:
            raise AppException(
                message="Complete all required business details before submitting: " + ", ".join(missing_fields),
                code="INCOMPLETE_APPLICATION",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        cats = bundle.get("categories") or []
        if not cats:
            raise AppException(
                message="Select at least one service category before submitting.",
                code="CATEGORY_REQUIRED",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        # Independently strictly validate each selected category's dynamic fields
        for c in cats:
            try:
                validate_category_details_for_slug(
                    str(c["category_slug"]), c.get("details") or {}, strict=True
                )
            except Exception as exc:
                raise AppException(
                    message=f"Complete required fields for {c['category_name']}: {exc}",
                    code="INCOMPLETE_CATEGORY_DETAILS",
                    status_code=status.HTTP_400_BAD_REQUEST,
                ) from exc

        # Ensure required category documents exist and are not rejected
        self._check_required_documents_satisfied(bundle=bundle)

        is_resubmit = app_status == "correction_required"
        next_version = int(bundle.get("current_version") or 1) + (1 if is_resubmit else 0)
        if not is_resubmit and bundle.get("versions"):
            next_version = int(bundle.get("current_version") or 1) + 1

        snapshot = {
            "business_name": bundle["business_name"],
            "ownership_type": bundle.get("ownership_type"),
            "description": bundle.get("description"),
            "contact_email": bundle.get("contact_email"),
            "contact_phone": bundle.get("contact_phone"),
            "location": loc,
            "categories": [
                {
                    "category_slug": c["category_slug"],
                    "category_name": c["category_name"],
                    "details": c.get("details") or {},
                }
                for c in cats
            ],
            "image_ids": [img["id"] for img in (bundle.get("images") or [])],
            "document_ids": [doc["id"] for doc in (bundle.get("documents") or [])],
        }

        self.repo.record_application_submission(
            business_id=business_id,
            actor_user_id=owner.user_id,
            prev_ver_status=str(bundle["verification_status"]),
            prev_app_status=app_status,
            next_version=next_version,
            is_resubmission=is_resubmit,
            submission_notes=payload.submission_notes,
            snapshot_data=snapshot,
        )

        self.audit.record_event(
            actor_user_id=owner.user_id,
            actor_role="business_owner",
            event_type="business_application_resubmitted" if is_resubmit else "business_application_submitted",
            resource_type="businesses",
            resource_id=business_id,
            request_id=request_id,
            metadata={"version": next_version},
        )

        updated = self.repo.get_business_bundle(business_id=business_id, include_admin_notes=False)
        assert updated is not None
        event_name = "business_resubmitted" if is_resubmit else "business_submitted"
        self._notify_and_email_owner(
            bundle=updated,
            event_type=event_name,
            title=(
                f"Resubmission received for {updated['business_name']}"
                if is_resubmit
                else f"Application submitted for {updated['business_name']}"
            ),
            body=(
                f"Your application ({updated['registration_ref']}, v{next_version}) is queued for administrator verification."
            ),
            version_number=next_version,
        )
        return BusinessOwnerDetail(**updated)

    # -----------------------------------------------------------------------
    # Administrator Operations
    # -----------------------------------------------------------------------

    def admin_list_applications(
        self,
        *,
        status_filter: str | None = None,
        q: str | None = None,
        district_id: str | None = None,
        category_slug: str | None = None,
        page: int = 1,
        page_size: int = 12,
    ) -> AdminBusinessListResponse:
        res = self.repo.list_admin_businesses(
            status_filter=status_filter,
            q=q,
            district_id=district_id,
            category_slug=category_slug,
            page=page,
            page_size=page_size,
        )
        total = int(res["total"])
        total_pages = (total + page_size - 1) // page_size if total > 0 else 0
        return AdminBusinessListResponse(
            items=res["items"],
            page=page,
            page_size=page_size,
            total=total,
            total_pages=total_pages,
            status_counts=res["status_counts"],
        )

    def admin_get_detail(self, business_id: str) -> AdminBusinessDetail:
        bundle = self.repo.get_business_bundle(business_id=business_id, include_admin_notes=True)
        if not bundle:
            raise AppException(
                message="Business application not found.",
                code="BUSINESS_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        return AdminBusinessDetail(**bundle)

    def admin_decide_document(
        self,
        *,
        admin: AuthenticatedUser,
        business_id: str,
        document_id: str,
        payload: AdminDocumentDecisionRequest,
        request_id: str | None = None,
    ) -> AdminBusinessDetail:
        bundle = self.repo.get_business_bundle(business_id=business_id, include_admin_notes=True)
        if not bundle:
            raise AppException(
                message="Business not found.",
                code="BUSINESS_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        if str(bundle["application_status"]) == "draft":
            raise AppException(
                message="Draft applications cannot be modified by administrators.",
                code="INVALID_STATUS_TRANSITION",
                status_code=status.HTTP_409_CONFLICT,
            )
        target_doc = next((d for d in (bundle.get("documents") or []) if str(d["id"]) == document_id), None)
        if not target_doc:
            raise AppException(
                message="Verification document not found for this business.",
                code="DOCUMENT_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        if str(target_doc.get("verification_status")) == payload.decision:
            raise AppException(
                message=f"Document is already marked as '{payload.decision}'.",
                code="INVALID_STATUS_TRANSITION",
                status_code=status.HTTP_409_CONFLICT,
            )
        if payload.decision == "rejected" and not (payload.rejection_reason or "").strip():
            raise AppException(
                message="A rejection reason is required when rejecting a verification document.",
                code="REASON_REQUIRED",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        try:
            self.repo.update_document_decision(
                business_id=business_id,
                document_id=document_id,
                admin_user_id=admin.user_id,
                decision=payload.decision,
                rejection_reason=payload.rejection_reason.strip() if payload.rejection_reason else None,
                internal_note=payload.internal_note,
                current_ver_status=str(bundle["verification_status"]),
                current_app_status=str(bundle["application_status"]),
            )
        except RuntimeError as exc:
            raise AppException(
                message="Verification document not found for this business.",
                code="DOCUMENT_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            ) from exc

        self.audit.record_event(
            actor_user_id=admin.user_id,
            actor_role="admin",
            event_type=f"admin_document_{payload.decision}",
            resource_type="business_documents",
            resource_id=document_id,
            request_id=request_id,
            metadata={"business_id": business_id},
        )
        return self.admin_get_detail(business_id)

    def admin_decide_category(
        self,
        *,
        admin: AuthenticatedUser,
        business_id: str,
        category_id: str,
        payload: AdminCategoryDecisionRequest,
        request_id: str | None = None,
    ) -> AdminBusinessDetail:
        bundle = self.repo.get_business_bundle(business_id=business_id, include_admin_notes=True)
        if not bundle:
            raise AppException(
                message="Business not found.",
                code="BUSINESS_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        if str(bundle["application_status"]) == "draft":
            raise AppException(
                message="Draft applications cannot be modified by administrators.",
                code="INVALID_STATUS_TRANSITION",
                status_code=status.HTTP_409_CONFLICT,
            )
        target_cat = next(
            (c for c in (bundle.get("categories") or []) if str(c["category_id"]) == category_id),
            None,
        )
        if not target_cat:
            raise AppException(
                message="Selected category is not linked to this business.",
                code="CATEGORY_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        if str(target_cat.get("verification_status")) == payload.decision:
            raise AppException(
                message=f"Category is already marked as '{payload.decision.replace('_', ' ')}'.",
                code="INVALID_STATUS_TRANSITION",
                status_code=status.HTTP_409_CONFLICT,
            )
        if payload.decision in ("correction_required", "rejected", "suspended") and not (
            payload.reason or ""
        ).strip():
            raise AppException(
                message="A reason is required for category rejection, correction, or suspension.",
                code="REASON_REQUIRED",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        if payload.decision == "approved":
            self._check_required_documents_satisfied(bundle=bundle, target_category_ids={category_id})

        try:
            self.repo.update_category_decision(
                business_id=business_id,
                category_id=category_id,
                admin_user_id=admin.user_id,
                decision=payload.decision,
                reason=payload.reason.strip() if payload.reason else None,
                internal_note=payload.internal_note,
                current_ver_status=str(bundle["verification_status"]),
                current_app_status=str(bundle["application_status"]),
            )
        except RuntimeError as exc:
            raise AppException(
                message="Selected category is not linked to this business.",
                code="CATEGORY_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            ) from exc

        invalidate_public_cache()
        self.audit.record_event(
            actor_user_id=admin.user_id,
            actor_role="admin",
            event_type=f"admin_category_{payload.decision}",
            resource_type="business_category_mappings",
            resource_id=category_id,
            request_id=request_id,
            metadata={"business_id": business_id},
        )
        return self.admin_get_detail(business_id)

    def admin_transition_business(
        self,
        *,
        admin: AuthenticatedUser,
        business_id: str,
        payload: AdminBusinessDecisionRequest,
        request_id: str | None = None,
        background_tasks: BackgroundTasks | None = None,
    ) -> AdminBusinessDetail:
        bundle = self.repo.get_business_bundle(business_id=business_id, include_admin_notes=True)
        if not bundle:
            raise AppException(
                message="Business application not found.",
                code="BUSINESS_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )

        spec = _ADMIN_TRANSITIONS.get(payload.action)
        if not spec:
            raise AppException(
                message="Unsupported verification decision action.",
                code="INVALID_ACTION",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        allowed_prev, new_app_status, new_ver_status, new_pub_status = spec
        prev_app_status = str(bundle["application_status"])
        if prev_app_status not in allowed_prev:
            raise AppException(
                message=f"Cannot run '{payload.action}' when application status is '{prev_app_status}'.",
                code="INVALID_STATUS_TRANSITION",
                status_code=status.HTTP_409_CONFLICT,
            )

        reason = payload.reason.strip() if payload.reason else None
        if payload.action in ("request_correction", "reject", "suspend") and not reason:
            raise AppException(
                message="A detailed reason is required for correction requests, rejections, and suspensions.",
                code="REASON_REQUIRED",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        if payload.action == "approve":
            cat_ids_to_approve = (
                set(payload.approved_category_ids)
                if payload.approved_category_ids
                else {str(c["category_id"]) for c in (bundle.get("categories") or [])}
            )
            if not cat_ids_to_approve:
                raise AppException(
                    message="At least one category must be eligible before approving a business.",
                    code="CATEGORY_REQUIRED",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            self._check_required_documents_satisfied(
                bundle=bundle, target_category_ids=cat_ids_to_approve
            )

        try:
            self.repo.apply_admin_business_transition(
                business_id=business_id,
                admin_user_id=admin.user_id,
                action=payload.action,
                prev_ver_status=str(bundle["verification_status"]),
                new_ver_status=new_ver_status,
                prev_app_status=prev_app_status,
                new_app_status=new_app_status,
                new_pub_status=new_pub_status,
                reason=reason,
                internal_note=payload.internal_note,
                current_version=int(bundle.get("current_version") or 1),
                approved_category_ids=payload.approved_category_ids,
            )
        except RuntimeError as exc:
            if str(exc) == "STATUS_CONFLICT":
                raise AppException(
                    message="This business application was already updated. Refresh to view the latest status.",
                    code="INVALID_STATUS_TRANSITION",
                    status_code=status.HTTP_409_CONFLICT,
                ) from exc
            raise

        # Immediately invalidate public directory/category/search caches whenever public visibility may change
        if payload.action in ("approve", "reject", "suspend", "reinstate"):
            invalidate_public_cache()

        self.audit.record_event(
            actor_user_id=admin.user_id,
            actor_role="admin",
            event_type=f"admin_business_{payload.action}",
            resource_type="businesses",
            resource_id=business_id,
            request_id=request_id,
            metadata={"previous_status": prev_app_status, "new_status": new_app_status},
        )

        updated = self.repo.get_business_bundle(business_id=business_id, include_admin_notes=True)
        assert updated is not None

        notification_map = {
            "start_review": (
                "business_under_review",
                f"{updated['business_name']} is now under review",
                f"An administrator has started reviewing application {updated['registration_ref']}.",
            ),
            "request_correction": (
                "business_correction_required",
                f"Updates requested for {updated['business_name']}",
                f"Please address reviewer feedback and resubmit ({updated['registration_ref']}): {reason}",
            ),
            "approve": (
                "business_approved",
                f"{updated['business_name']} has been approved!",
                f"Your business ({updated['registration_ref']}) is verified and published on OoruNodi.",
            ),
            "reject": (
                "business_rejected",
                f"Update on {updated['business_name']} application",
                f"Application {updated['registration_ref']} was not approved: {reason}",
            ),
            "suspend": (
                "business_suspended",
                f"{updated['business_name']} has been suspended",
                f"Public visibility for {updated['registration_ref']} is suspended: {reason}",
            ),
            "reinstate": (
                "business_reinstated",
                f"{updated['business_name']} has been reinstated",
                f"Your business ({updated['registration_ref']}) is active and published on OoruNodi again.",
            ),
        }
        ev_type, title, body = notification_map[payload.action]
        self.repo.create_notification(
            user_id=str(updated["owner_user_id"]),
            notification_type=ev_type,
            title=title,
            body=body,
            metadata={
                "business_id": str(updated["id"]),
                "registration_ref": str(updated["registration_ref"]),
            },
        )
        self._dispatch_owner_email(
            bundle=updated,
            event_type=ev_type,
            reason=reason,
            background_tasks=background_tasks,
        )
        return AdminBusinessDetail(**updated)
