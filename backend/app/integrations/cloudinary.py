"""Cloudinary media upload, private document security, and reconciliation helpers."""

from dataclasses import dataclass
import logging
from pathlib import Path
import re
import time
from typing import Any, Literal
import uuid

import cloudinary
import cloudinary.api
import cloudinary.uploader
import cloudinary.utils
from fastapi import status

from app.core.config import Settings, get_settings
from app.core.exceptions import AppException
from app.integrations.supabase import IntegrationHealthResult

logger = logging.getLogger("oorunodi.integrations.cloudinary")

AssetScope = Literal[
    "user_profile",
    "business_profile",
    "business_cover",
    "business_gallery",
    "business_document",
    "service_image",
    "service_cover",
    "service_gallery",
    "destination_image",
    "review_image",
]

DocumentType = Literal[
    "registration",
    "identity",
    "licence",
    "tax_registration",
    "permit",
    "safety_certificate",
    "other",
]

_IMAGE_MIME_TYPES = {"image/jpeg", "image/png", "image/webp"}
_DOCUMENT_MIME_TYPES = {"application/pdf", "image/jpeg", "image/png"}
_DANGEROUS_EXTENSIONS = {
    ".exe",
    ".bat",
    ".cmd",
    ".sh",
    ".ps1",
    ".js",
    ".mjs",
    ".html",
    ".htm",
    ".svg",
    ".php",
    ".py",
    ".dll",
    ".msi",
}
_SAFE_FILENAME_RE = re.compile(r"[^a-zA-Z0-9._-]+")


@dataclass(frozen=True)
class ValidatedUploadFile:
    """Sanitized and signature-verified file ready for Cloudinary upload."""

    sanitized_filename: str
    detected_mime: str
    resource_type: Literal["image", "raw"]
    size_bytes: int
    content: bytes


@dataclass(frozen=True)
class CloudinaryUploadResult:
    """Metadata returned by Cloudinary after a verified upload."""

    asset_id: str
    public_id: str
    resource_type: Literal["image", "raw"]
    delivery_type: Literal["upload", "authenticated", "private"]
    format: str | None
    bytes_size: int
    width: int | None
    height: int | None
    secure_url: str | None
    folder_path: str


def configure_cloudinary(settings: Settings | None = None) -> Settings:
    """Configure the official Cloudinary Python SDK with server credentials."""
    cfg = settings or get_settings()
    if not cfg.cloudinary_configured:
        raise AppException(
            message="Cloudinary storage is not configured on the server.",
            code="CLOUDINARY_NOT_CONFIGURED",
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    cloudinary.config(
        cloud_name=cfg.CLOUDINARY_CLOUD_NAME,
        api_key=cfg.CLOUDINARY_API_KEY.get_secret_value() if cfg.CLOUDINARY_API_KEY else None,
        api_secret=(
            cfg.CLOUDINARY_API_SECRET.get_secret_value() if cfg.CLOUDINARY_API_SECRET else None
        ),
        secure=True,
    )
    return cfg


def sanitize_filename(raw_filename: str) -> str:
    """Strip directory traversal and unsafe characters from uploaded filenames."""
    base = Path(raw_filename or "upload").name
    cleaned = _SAFE_FILENAME_RE.sub("-", base).strip("-.")
    return cleaned[:100] or "asset"


def detect_file_signature(content: bytes) -> str | None:
    """Inspect magic bytes to determine real file MIME type independently of client headers."""
    if len(content) < 4:
        return None
    if content.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if content.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if len(content) >= 12 and content[:4] == b"RIFF" and content[8:12] == b"WEBP":
        return "image/webp"
    if content.startswith(b"%PDF-"):
        return "application/pdf"
    return None


def max_bytes_for_scope(scope: AssetScope, settings: Settings | None = None) -> int:
    """Return configured byte limit for the requested asset scope."""
    cfg = settings or get_settings()
    if scope == "user_profile":
        return cfg.MAX_PROFILE_IMAGE_SIZE_MB * 1024 * 1024
    if scope == "business_document":
        return cfg.MAX_DOCUMENT_SIZE_MB * 1024 * 1024
    return cfg.MAX_SERVICE_IMAGE_SIZE_MB * 1024 * 1024


def validate_upload_payload(
    *,
    filename: str,
    content_type: str | None,
    content: bytes,
    scope: AssetScope,
    settings: Settings | None = None,
) -> ValidatedUploadFile:
    """Enforce extension blocklist, magic-byte validation, and per-scope size limits."""
    cfg = settings or get_settings()
    ext = Path(filename or "").suffix.lower()
    if ext in _DANGEROUS_EXTENSIONS:
        raise AppException(
            message="Executable, script, and SVG file formats are not permitted.",
            code="UNSAFE_FILE_TYPE",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    size_bytes = len(content)
    if size_bytes == 0:
        raise AppException(
            message="Uploaded file is empty.",
            code="EMPTY_FILE",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    limit_bytes = max_bytes_for_scope(scope, cfg)
    if size_bytes > limit_bytes:
        limit_mb = limit_bytes // (1024 * 1024)
        raise AppException(
            message=f"File exceeds the {limit_mb} MB limit for {scope}.",
            code="FILE_TOO_LARGE",
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
        )

    detected_mime = detect_file_signature(content)
    allowed_mimes = _DOCUMENT_MIME_TYPES if scope == "business_document" else _IMAGE_MIME_TYPES
    if detected_mime not in allowed_mimes:
        raise AppException(
            message=(
                "Unsupported or mismatched file content. Allowed formats: "
                + ("PDF, JPEG, PNG." if scope == "business_document" else "JPEG, PNG, WEBP.")
            ),
            code="INVALID_FILE_SIGNATURE",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    if content_type and content_type.lower() not in allowed_mimes:
        # Reject suspicious declared MIME mismatches while allowing generic octet-stream from curl/tests
        if content_type.lower() != "application/octet-stream":
            raise AppException(
                message="Declared Content-Type does not match allowed file formats.",
                code="INVALID_CONTENT_TYPE",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

    resource_type: Literal["image", "raw"] = "raw" if detected_mime == "application/pdf" else "image"
    return ValidatedUploadFile(
        sanitized_filename=sanitize_filename(filename),
        detected_mime=detected_mime,
        resource_type=resource_type,
        size_bytes=size_bytes,
        content=content,
    )


def build_cloudinary_folder(
    *,
    scope: AssetScope,
    user_id: str,
    business_id: str | None = None,
    service_id: str | None = None,
    destination_id: str | None = None,
    district_id: str | None = None,
    document_type: DocumentType = "registration",
    settings: Settings | None = None,
) -> str:
    """Build UUID-based Cloudinary folder paths without personal data."""
    cfg = settings or get_settings()
    root = cfg.CLOUDINARY_ROOT_FOLDER

    if scope == "user_profile":
        return f"{root}/users/{user_id}/profile"

    if scope in ("business_profile", "business_cover", "business_gallery", "business_document"):
        if not business_id:
            raise AppException(
                message="business_id is required for business media uploads.",
                code="MISSING_BUSINESS_ID",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        if scope == "business_profile":
            return f"{root}/businesses/{business_id}/profile/logo"
        if scope == "business_cover":
            return f"{root}/businesses/{business_id}/profile/cover"
        if scope == "business_gallery":
            return f"{root}/businesses/{business_id}/gallery"
        doc_sub_map = {
            "registration": "registration",
            "identity": "identity",
            "licence": "licences",
            "tax_registration": "tax_registration",
            "permit": "permits",
            "safety_certificate": "safety",
            "other": "other",
        }
        doc_sub = doc_sub_map.get(document_type, "other")
        return f"{root}/businesses/{business_id}/documents/{doc_sub}"

    if scope in ("service_image", "service_cover", "service_gallery"):
        if not business_id or not service_id:
            raise AppException(
                message="business_id and service_id are required for service images.",
                code="MISSING_SERVICE_CONTEXT",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        if scope == "service_cover":
            return f"{root}/businesses/{business_id}/services/{service_id}/cover"
        if scope == "service_gallery":
            return f"{root}/businesses/{business_id}/services/{service_id}/gallery"
        return f"{root}/businesses/{business_id}/services/{service_id}/images"

    if scope == "review_image":
        return f"{root}/reviews/{user_id}/images"

    if not district_id or not destination_id:
        raise AppException(
            message="district_id and destination_id are required for destination images.",
            code="MISSING_DESTINATION_CONTEXT",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    return f"{root}/destinations/{district_id}/{destination_id}/images"


def upload_to_cloudinary(
    *,
    validated: ValidatedUploadFile,
    folder_path: str,
    scope: AssetScope,
    settings: Settings | None = None,
) -> CloudinaryUploadResult:
    """Upload a validated file to Cloudinary with strict public vs private delivery."""
    cfg = configure_cloudinary(settings)
    is_private_doc = scope == "business_document"
    delivery_type: Literal["upload", "authenticated"] = (
        "authenticated" if is_private_doc else "upload"
    )
    unique_id = uuid.uuid4().hex

    upload_options: dict[str, Any] = {
        "folder": folder_path,
        "public_id": unique_id,
        "unique_filename": False,
        "overwrite": False,
        "resource_type": validated.resource_type,
        "type": delivery_type,
        "use_filename": False,
    }
    if not is_private_doc:
        # Optimize public photography automatically without distorting dimensions
        upload_options["transformation"] = [{"quality": "auto", "fetch_format": "auto"}]

    try:
        result = cloudinary.uploader.upload(validated.content, **upload_options)
    except Exception as exc:
        logger.warning("Cloudinary upload failed for scope=%s", scope)
        if is_private_doc:
            # Never fall back to public storage for verification documents
            raise AppException(
                message="Private document storage failed or authenticated delivery is unavailable on the configured Cloudinary account.",
                code="PRIVATE_STORAGE_BLOCKED",
                status_code=status.HTTP_502_BAD_GATEWAY,
            ) from exc
        raise AppException(
            message="Media upload to Cloudinary failed.",
            code="CLOUDINARY_UPLOAD_FAILED",
            status_code=status.HTTP_502_BAD_GATEWAY,
        ) from exc

    returned_type = str(result.get("type") or delivery_type)
    if is_private_doc and returned_type not in ("authenticated", "private"):
        # Safety guard: destroy immediately if account downgraded delivery to public
        try:
            cloudinary.uploader.destroy(
                result["public_id"],
                resource_type=validated.resource_type,
                type=returned_type,
                invalidate=True,
            )
        except Exception:
            logger.error("Failed to roll back unexpectedly public document upload.")
        raise AppException(
            message="Cloudinary account did not enforce authenticated private delivery for this document.",
            code="PRIVATE_DELIVERY_NOT_ENFORCED",
            status_code=status.HTTP_502_BAD_GATEWAY,
        )

    return CloudinaryUploadResult(
        asset_id=str(result.get("asset_id") or unique_id),
        public_id=str(result["public_id"]),
        resource_type=validated.resource_type,
        delivery_type=returned_type,  # type: ignore[arg-type]
        format=result.get("format"),
        bytes_size=int(result.get("bytes") or validated.size_bytes),
        width=result.get("width"),
        height=result.get("height"),
        secure_url=None if is_private_doc else result.get("secure_url"),
        folder_path=folder_path,
    )


def generate_private_access_url(
    *,
    public_id: str,
    resource_type: Literal["image", "raw"],
    delivery_type: Literal["authenticated", "private"] = "authenticated",
    format_ext: str | None = None,
    ttl_seconds: int = 300,
    settings: Settings | None = None,
) -> tuple[str, int]:
    """Generate a short-lived signed Cloudinary URL for authorized private document review."""
    configure_cloudinary(settings)
    expires_at = int(time.time()) + max(60, min(ttl_seconds, 900))

    if resource_type == "raw" or format_ext == "pdf":
        url = cloudinary.utils.private_download_url(
            public_id,
            format_ext or "pdf",
            resource_type=resource_type,
            type=delivery_type,
            expires_at=expires_at,
        )
        return url, expires_at

    url, _opts = cloudinary.utils.cloudinary_url(
        public_id,
        resource_type=resource_type,
        type=delivery_type,
        sign_url=True,
        secure=True,
        expires_at=expires_at,
    )
    return url, expires_at


def reconcile_unlinked_upload(
    *,
    public_id: str,
    resource_type: Literal["image", "raw"],
    delivery_type: Literal["upload", "authenticated", "private"],
    settings: Settings | None = None,
) -> bool:
    """Clean up a newly uploaded unlinked asset when DB metadata persistence fails."""
    try:
        configure_cloudinary(settings)
        res = cloudinary.uploader.destroy(
            public_id,
            resource_type=resource_type,
            type=delivery_type,
            invalidate=True,
        )
        return res.get("result") in ("ok", "not found")
    except Exception:
        logger.warning("Could not reconcile unlinked Cloudinary asset immediately.")
        return False


def check_cloudinary_health(settings: Settings | None = None) -> IntegrationHealthResult:
    """Verify Cloudinary API connectivity without exposing API keys or secrets."""
    cfg = settings or get_settings()
    if not cfg.cloudinary_configured:
        return IntegrationHealthResult(
            configured=False,
            connected=False,
            status="not_configured",
        )

    try:
        configure_cloudinary(cfg)
        cloudinary.api.ping(timeout=3)
        return IntegrationHealthResult(
            configured=True,
            connected=True,
            status="connected",
        )
    except Exception:
        logger.warning("Cloudinary connectivity ping failed.")
        return IntegrationHealthResult(
            configured=True,
            connected=False,
            status="unreachable",
        )
