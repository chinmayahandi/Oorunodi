"""Authorized Cloudinary media upload and private document access endpoints."""

from fastapi import APIRouter, Depends, File, Form, Request, UploadFile

from app.core.permissions import AuthenticatedUser, get_current_user
from app.core.rate_limit import upload_rate_limiter
from app.integrations.cloudinary import AssetScope, DocumentType
from app.schemas.response import APIResponse
from app.schemas.storage import (
    MediaAssetResponse,
    SignedAccessUrlRequest,
    SignedAccessUrlResponse,
)
from app.services.storage_service import StorageService
from app.utils.response import success_response

router = APIRouter(prefix="/storage", tags=["Storage"])


def get_storage_service() -> StorageService:
    """Dependency provider for StorageService."""
    return StorageService()


def _to_asset_response(asset: dict[str, object]) -> MediaAssetResponse:
    delivery_type = str(asset["delivery_type"])
    is_private = delivery_type in ("authenticated", "private") or (
        asset.get("asset_scope") == "business_document"
    )
    return MediaAssetResponse(
        id=str(asset["id"]),
        owner_user_id=str(asset["owner_user_id"]),
        business_id=str(asset["business_id"]) if asset.get("business_id") else None,
        asset_scope=str(asset["asset_scope"]),
        cloudinary_asset_id=str(asset["cloudinary_asset_id"]),
        cloudinary_public_id=str(asset["cloudinary_public_id"]),
        resource_type=asset["resource_type"],  # type: ignore[arg-type]
        delivery_type=delivery_type,  # type: ignore[arg-type]
        format=str(asset["format"]) if asset.get("format") else None,
        bytes_size=int(asset["bytes_size"]),  # type: ignore[arg-type]
        width=int(asset["width"]) if asset.get("width") is not None else None,  # type: ignore[arg-type]
        height=int(asset["height"]) if asset.get("height") is not None else None,  # type: ignore[arg-type]
        original_filename=str(asset["original_filename"]),
        folder_path=str(asset["folder_path"]),
        # Never expose URLs for private documents in metadata responses
        secure_url=None if is_private else (str(asset["secure_url"]) if asset.get("secure_url") else None),
        is_private_document=is_private,
        created_at=asset.get("created_at"),  # type: ignore[arg-type]
    )


@router.post(
    "/upload",
    response_model=APIResponse[MediaAssetResponse],
    summary="Authorized Media or Private Document Upload",
)
async def upload_media_asset(
    request: Request,
    _: None = Depends(upload_rate_limiter.check),
    current_user: AuthenticatedUser = Depends(get_current_user),
    storage_service: StorageService = Depends(get_storage_service),
    file: UploadFile = File(...),
    scope: AssetScope = Form(...),
    business_id: str | None = Form(default=None),
    service_id: str | None = Form(default=None),
    destination_id: str | None = Form(default=None),
    district_id: str | None = Form(default=None),
    document_type: DocumentType = Form(default="registration"),
    category_id: str | None = Form(default=None),
    document_label: str | None = Form(default=None),
    alt_text: str | None = Form(default=None),
) -> APIResponse[MediaAssetResponse]:
    """Validate permissions, file signature, and size, then upload to Cloudinary."""
    content = await file.read()
    asset = storage_service.upload_asset(
        user=current_user,
        scope=scope,
        filename=file.filename or "upload",
        content_type=file.content_type,
        content=content,
        business_id=business_id,
        service_id=service_id,
        destination_id=destination_id,
        district_id=district_id,
        document_type=document_type,
        category_id=category_id,
        document_label=document_label,
        alt_text=alt_text,
        request_id=getattr(request.state, "request_id", None),
    )
    return success_response(
        request=request,
        data=_to_asset_response(asset),
        message="Media asset uploaded and registered successfully.",
    )


@router.get(
    "/assets/{asset_id}",
    response_model=APIResponse[MediaAssetResponse],
    summary="Get Authorized Media Asset Metadata",
)
async def get_media_asset(
    request: Request,
    asset_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    storage_service: StorageService = Depends(get_storage_service),
) -> APIResponse[MediaAssetResponse]:
    """Retrieve stored asset metadata after verifying ownership or admin MFA."""
    asset = storage_service.get_asset(user=current_user, asset_id=asset_id)
    return success_response(
        request=request,
        data=_to_asset_response(asset),
        message="Media asset metadata retrieved.",
    )


@router.post(
    "/assets/{asset_id}/access-url",
    response_model=APIResponse[SignedAccessUrlResponse],
    summary="Generate Time-Limited Signed Access URL",
)
async def create_private_access_url(
    request: Request,
    asset_id: str,
    payload: SignedAccessUrlRequest | None = None,
    current_user: AuthenticatedUser = Depends(get_current_user),
    storage_service: StorageService = Depends(get_storage_service),
) -> APIResponse[SignedAccessUrlResponse]:
    """Issue a short-lived signed URL for an authorized business owner or MFA admin."""
    ttl = payload.ttl_seconds if payload else 300
    signed = storage_service.create_signed_access_url(
        user=current_user,
        asset_id=asset_id,
        ttl_seconds=ttl,
        request_id=getattr(request.state, "request_id", None),
    )
    return success_response(
        request=request,
        data=SignedAccessUrlResponse(**signed),
        message="Short-lived access URL generated.",
    )
