"""Pydantic schemas for Cloudinary media and private document storage."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class MediaAssetResponse(BaseModel):
    """Stored media asset metadata (omits public URL for private documents)."""

    id: str
    owner_user_id: str
    business_id: str | None = None
    asset_scope: str
    cloudinary_asset_id: str
    cloudinary_public_id: str
    resource_type: Literal["image", "raw"]
    delivery_type: Literal["upload", "authenticated", "private"]
    format: str | None = None
    bytes_size: int = Field(gt=0)
    width: int | None = None
    height: int | None = None
    original_filename: str
    folder_path: str
    secure_url: str | None = None
    is_private_document: bool
    created_at: datetime | None = None


class SignedAccessUrlRequest(BaseModel):
    """Request parameters for generating a short-lived private asset access URL."""

    ttl_seconds: int = Field(default=300, ge=60, le=900)


class SignedAccessUrlResponse(BaseModel):
    """Short-lived signed access URL response for authorized users/admins only."""

    asset_id: str
    access_url: str
    expires_at: int
    delivery_type: Literal["authenticated", "private"]
