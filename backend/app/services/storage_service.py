"""Application service orchestrating authorized media uploads and private document URLs."""

import logging
from typing import Any

from fastapi import status

from app.core.exceptions import AppException
from app.core.permissions import AuthenticatedUser
from app.integrations.cloudinary import (
    AssetScope,
    DocumentType,
    build_cloudinary_folder,
    generate_private_access_url,
    reconcile_unlinked_upload,
    upload_to_cloudinary,
    validate_upload_payload,
)
from app.repositories.audit_repository import AuditRepository
from app.repositories.business_repository import BusinessRepository
from app.repositories.public_repository import invalidate_public_cache
from app.repositories.storage_repository import StorageRepository
from app.repositories.user_repository import UserRepository

logger = logging.getLogger("oorunodi.services.storage")


class StorageService:
    """Enforce upload permissions, file validation, Cloudinary storage, and DB reconciliation."""

    def __init__(
        self,
        storage_repo: StorageRepository | None = None,
        business_repo: BusinessRepository | None = None,
        user_repo: UserRepository | None = None,
        audit_repo: AuditRepository | None = None,
    ) -> None:
        self.storage_repo = storage_repo or StorageRepository()
        self.business_repo = business_repo or BusinessRepository()
        self.user_repo = user_repo or UserRepository()
        self.audit_repo = audit_repo or AuditRepository()

    def _authorize_upload_scope(
        self,
        *,
        user: AuthenticatedUser,
        scope: AssetScope,
        business_id: str | None,
    ) -> None:
        is_verified_admin = user.has_role("admin") and user.has_mfa

        if scope in ("user_profile", "review_image"):
            return

        if scope == "destination_image":
            if not is_verified_admin:
                raise AppException(
                    message="Only MFA-verified administrators can upload destination images.",
                    code="FORBIDDEN_UPLOAD_SCOPE",
                    status_code=status.HTTP_403_FORBIDDEN,
                )
            return

        if not business_id:
            raise AppException(
                message="business_id is required for business or service media.",
                code="MISSING_BUSINESS_ID",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        if is_verified_admin:
            return

        if not user.has_role("business_owner"):
            raise AppException(
                message="Business owner permissions are required for business uploads.",
                code="FORBIDDEN_UPLOAD_SCOPE",
                status_code=status.HTTP_403_FORBIDDEN,
            )

        if not self.business_repo.user_owns_business(
            owner_user_id=user.user_id, business_id=business_id
        ):
            raise AppException(
                message="You do not own the target business.",
                code="FORBIDDEN_BUSINESS_ACCESS",
                status_code=status.HTTP_403_FORBIDDEN,
            )

    def upload_asset(
        self,
        *,
        user: AuthenticatedUser,
        scope: AssetScope,
        filename: str,
        content_type: str | None,
        content: bytes,
        business_id: str | None = None,
        service_id: str | None = None,
        destination_id: str | None = None,
        district_id: str | None = None,
        document_type: DocumentType = "registration",
        category_id: str | None = None,
        document_label: str | None = None,
        alt_text: str | None = None,
        request_id: str | None = None,
    ) -> dict[str, Any]:
        """Validate, authorize, upload to Cloudinary, and store metadata in Supabase."""
        self._authorize_upload_scope(user=user, scope=scope, business_id=business_id)

        validated = validate_upload_payload(
            filename=filename,
            content_type=content_type,
            content=content,
            scope=scope,
        )
        if scope == "destination_image" and destination_id and not district_id:
            try:
                rows = (
                    self.storage_repo._service()
                    .table("destinations")
                    .select("district_id")
                    .eq("id", destination_id)
                    .limit(1)
                    .execute()
                    .data
                    or []
                )
                if rows and rows[0].get("district_id"):
                    district_id = str(rows[0]["district_id"])
            except Exception:
                pass

        folder_path = build_cloudinary_folder(
            scope=scope,
            user_id=user.user_id,
            business_id=business_id,
            service_id=service_id,
            destination_id=destination_id,
            district_id=district_id,
            document_type=document_type,
        )
        uploaded = upload_to_cloudinary(
            validated=validated,
            folder_path=folder_path,
            scope=scope,
        )

        db_asset_scope = (
            "service_image"
            if scope in ("service_cover", "service_gallery")
            else scope
        )

        try:
            asset_record = self.storage_repo.insert_media_asset(
                {
                    "owner_user_id": user.user_id,
                    "business_id": business_id,
                    "asset_scope": db_asset_scope,
                    "cloudinary_asset_id": uploaded.asset_id,
                    "cloudinary_public_id": uploaded.public_id,
                    "resource_type": uploaded.resource_type,
                    "delivery_type": uploaded.delivery_type,
                    "format": uploaded.format,
                    "bytes_size": uploaded.bytes_size,
                    "width": uploaded.width,
                    "height": uploaded.height,
                    "original_filename": validated.sanitized_filename,
                    "folder_path": uploaded.folder_path,
                    "secure_url": uploaded.secure_url,
                    "metadata": {"mime": validated.detected_mime, "upload_scope": scope},
                    "reconciliation_status": "linked",
                }
            )

            if scope == "business_document" and business_id:
                version_number = (
                    self.storage_repo.next_document_version(
                        business_id=business_id,
                        document_type=document_type,
                    )
                    if hasattr(self.storage_repo, "next_document_version")
                    else 1
                )
                doc_payload: dict[str, Any] = {
                    "business_id": business_id,
                    "uploaded_by": user.user_id,
                    "document_type": document_type,
                    "cloudinary_asset_id": uploaded.asset_id,
                    "cloudinary_public_id": uploaded.public_id,
                    "resource_type": uploaded.resource_type,
                    "delivery_type": uploaded.delivery_type,
                    "file_metadata": {
                        "filename": validated.sanitized_filename,
                        "mime": validated.detected_mime,
                        "bytes": uploaded.bytes_size,
                    },
                }
                if asset_record.get("id") and hasattr(self.storage_repo, "next_document_version"):
                    doc_payload["media_asset_id"] = str(asset_record["id"])
                    doc_payload["version_number"] = version_number
                if category_id:
                    doc_payload["category_id"] = category_id
                if document_label:
                    doc_payload["document_label"] = document_label.strip()[:120]
                self.storage_repo.insert_business_document(doc_payload)
            elif (
                scope in ("business_profile", "business_cover", "business_gallery")
                and business_id
                and uploaded.secure_url
                and hasattr(self.storage_repo, "sync_business_image")
            ):
                role_map = {
                    "business_profile": "profile",
                    "business_cover": "cover",
                    "business_gallery": "gallery",
                }
                self.storage_repo.sync_business_image(
                    business_id=business_id,
                    image_role=role_map[scope],
                    cloudinary_asset_id=uploaded.asset_id,
                    cloudinary_public_id=uploaded.public_id,
                    secure_url=uploaded.secure_url,
                    alt_text=alt_text or validated.sanitized_filename,
                )
            elif (
                scope in ("service_cover", "service_gallery", "service_image")
                and service_id
                and uploaded.secure_url
                and hasattr(self.storage_repo, "sync_service_image")
            ):
                role = "cover" if scope == "service_cover" else "gallery"
                self.storage_repo.sync_service_image(
                    service_id=service_id,
                    image_role=role,
                    cloudinary_asset_id=uploaded.asset_id,
                    cloudinary_public_id=uploaded.public_id,
                    secure_url=uploaded.secure_url,
                    alt_text=alt_text or validated.sanitized_filename,
                )
                invalidate_public_cache()
            elif (
                scope == "destination_image"
                and destination_id
                and uploaded.secure_url
                and hasattr(self.storage_repo, "sync_destination_image")
            ):
                self.storage_repo.sync_destination_image(
                    destination_id=destination_id,
                    cloudinary_asset_id=uploaded.asset_id,
                    cloudinary_public_id=uploaded.public_id,
                    secure_url=uploaded.secure_url,
                    alt_text=alt_text or validated.sanitized_filename,
                )
                invalidate_public_cache()
            elif scope == "user_profile" and uploaded.secure_url:
                self.user_repo.update_avatar_reference(
                    user_id=user.user_id,
                    avatar_url=uploaded.secure_url,
                    avatar_public_id=uploaded.public_id,
                )
        except Exception as exc:
            logger.warning(
                "Media metadata persistence failed for scope=%s (%s: %s)",
                scope,
                type(exc).__name__,
                exc,
            )
            # Reconcile only this newly uploaded unlinked asset; never delete existing assets
            reconcile_unlinked_upload(
                public_id=uploaded.public_id,
                resource_type=uploaded.resource_type,
                delivery_type=uploaded.delivery_type,
            )
            raise AppException(
                message="Could not save uploaded media metadata. The unlinked upload has been rolled back.",
                code="MEDIA_METADATA_PERSISTENCE_FAILED",
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            ) from exc

        self.audit_repo.record_event(
            actor_user_id=user.user_id,
            actor_role=",".join(user.roles),
            event_type="media_asset_uploaded",
            resource_type="media_asset",
            resource_id=str(asset_record["id"]),
            request_id=request_id,
            metadata={"scope": scope, "delivery_type": uploaded.delivery_type},
        )
        return asset_record

    def _authorize_asset_read(self, *, user: AuthenticatedUser, asset: dict[str, Any]) -> None:
        is_verified_admin = user.has_role("admin") and user.has_mfa
        if is_verified_admin:
            return

        if asset.get("owner_user_id") == user.user_id:
            return

        business_id = asset.get("business_id")
        if business_id and self.business_repo.user_owns_business(
            owner_user_id=user.user_id, business_id=str(business_id)
        ):
            return

        raise AppException(
            message="You are not authorized to access this media asset.",
            code="FORBIDDEN_ASSET_ACCESS",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    def get_asset(self, *, user: AuthenticatedUser, asset_id: str) -> dict[str, Any]:
        """Retrieve asset metadata if authorized."""
        asset = self.storage_repo.get_media_asset_by_id(asset_id)
        if not asset:
            raise AppException(
                message="Media asset not found.",
                code="ASSET_NOT_FOUND",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        self._authorize_asset_read(user=user, asset=asset)
        return asset

    def create_signed_access_url(
        self,
        *,
        user: AuthenticatedUser,
        asset_id: str,
        ttl_seconds: int = 300,
        request_id: str | None = None,
    ) -> dict[str, Any]:
        """Generate a short-lived signed access URL for private/authenticated assets."""
        asset = self.get_asset(user=user, asset_id=asset_id)
        delivery_type = str(asset["delivery_type"])
        if delivery_type not in ("authenticated", "private"):
            raise AppException(
                message="Signed private access URLs are only issued for private authenticated documents.",
                code="NOT_A_PRIVATE_DOCUMENT",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        access_url, expires_at = generate_private_access_url(
            public_id=str(asset["cloudinary_public_id"]),
            resource_type=asset["resource_type"],
            delivery_type=delivery_type,  # type: ignore[arg-type]
            format_ext=asset.get("format"),
            ttl_seconds=ttl_seconds,
        )

        self.audit_repo.record_event(
            actor_user_id=user.user_id,
            actor_role=",".join(user.roles),
            event_type="private_document_url_issued",
            resource_type="media_asset",
            resource_id=asset_id,
            request_id=request_id,
            metadata={"ttl_seconds": ttl_seconds},
        )
        return {
            "asset_id": asset_id,
            "access_url": access_url,
            "expires_at": expires_at,
            "delivery_type": delivery_type,
        }
