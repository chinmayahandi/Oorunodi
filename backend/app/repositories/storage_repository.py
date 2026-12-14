"""Repository for Cloudinary media asset metadata and business documents."""

from typing import Any

from supabase import Client

from app.integrations.supabase import get_service_supabase_client


class StorageRepository:
    """Data access layer for media_assets and business_documents tables."""

    def __init__(self, service_client: Client | None = None) -> None:
        self._service_client = service_client

    def _service(self) -> Client:
        return self._service_client or get_service_supabase_client()

    def insert_media_asset(self, payload: dict[str, Any]) -> dict[str, Any]:
        """Persist Cloudinary asset metadata in PostgreSQL."""
        res = self._service().table("media_assets").insert(payload).execute()
        rows = res.data or []
        if not rows:
            raise RuntimeError("Failed to persist media_assets record.")
        return dict(rows[0])

    def next_document_version(self, *, business_id: str, document_type: str) -> int:
        """Compute next version number for a business document type without deleting old versions."""
        try:
            res = (
                self._service()
                .table("business_documents")
                .select("version_number")
                .eq("business_id", business_id)
                .eq("document_type", document_type)
                .order("version_number", desc=True)
                .limit(1)
                .execute()
            )
            rows = res.data or []
            if rows and rows[0].get("version_number") is not None:
                return int(rows[0]["version_number"]) + 1
        except Exception:
            pass
        return 1

    def insert_business_document(self, payload: dict[str, Any]) -> dict[str, Any]:
        """Persist private business verification document metadata (never binary)."""
        res = self._service().table("business_documents").insert(payload).execute()
        rows = res.data or []
        if not rows:
            raise RuntimeError("Failed to persist business_documents record.")
        return dict(rows[0])

    def sync_business_image(
        self,
        *,
        business_id: str,
        image_role: str,
        cloudinary_asset_id: str,
        cloudinary_public_id: str,
        secure_url: str,
        alt_text: str | None = None,
    ) -> dict[str, Any]:
        """Register logo, cover, or gallery photo in business_images preserving prior assets."""
        client = self._service()
        if image_role in ("profile", "cover"):
            (
                client.table("business_images")
                .update({"is_active": False})
                .eq("business_id", business_id)
                .eq("image_role", image_role)
                .eq("is_active", True)
                .execute()
            )
            sort_order = 0
        else:
            existing = (
                client.table("business_images")
                .select("sort_order")
                .eq("business_id", business_id)
                .eq("image_role", "gallery")
                .eq("is_active", True)
                .order("sort_order", desc=True)
                .limit(1)
                .execute()
                .data
                or []
            )
            sort_order = (int(existing[0]["sort_order"]) + 1) if existing else 0

        res = (
            client.table("business_images")
            .insert(
                {
                    "business_id": business_id,
                    "image_role": image_role,
                    "cloudinary_asset_id": cloudinary_asset_id,
                    "cloudinary_public_id": cloudinary_public_id,
                    "secure_url": secure_url,
                    "alt_text": alt_text,
                    "sort_order": sort_order,
                    "is_active": True,
                }
            )
            .execute()
        )
        rows = res.data or []
        return dict(rows[0]) if rows else {}

    def sync_service_image(
        self,
        *,
        service_id: str,
        image_role: str,
        cloudinary_asset_id: str,
        cloudinary_public_id: str,
        secure_url: str,
        alt_text: str | None = None,
    ) -> dict[str, Any]:
        """Register cover or gallery photo in service_images while preserving prior assets."""
        client = self._service()
        is_primary = image_role == "cover"
        if is_primary:
            (
                client.table("service_images")
                .update({"is_primary": False, "is_active": False})
                .eq("service_id", service_id)
                .eq("image_role", "cover")
                .eq("is_active", True)
                .execute()
            )
            sort_order = 0
        else:
            existing = (
                client.table("service_images")
                .select("sort_order")
                .eq("service_id", service_id)
                .eq("image_role", "gallery")
                .eq("is_active", True)
                .order("sort_order", desc=True)
                .limit(1)
                .execute()
                .data
                or []
            )
            sort_order = (int(existing[0]["sort_order"]) + 1) if existing else 0

        res = (
            client.table("service_images")
            .insert(
                {
                    "service_id": service_id,
                    "image_role": image_role,
                    "is_primary": is_primary,
                    "is_active": True,
                    "cloudinary_asset_id": cloudinary_asset_id,
                    "cloudinary_public_id": cloudinary_public_id,
                    "secure_url": secure_url,
                    "alt_text": alt_text,
                    "sort_order": sort_order,
                }
            )
            .execute()
        )
        rows = res.data or []
        return dict(rows[0]) if rows else {}

    def sync_destination_image(
        self,
        *,
        destination_id: str,
        cloudinary_asset_id: str,
        cloudinary_public_id: str,
        secure_url: str,
        alt_text: str | None = None,
        is_primary: bool = False,
    ) -> dict[str, Any]:
        """Register a destination image in destination_images while preserving prior assets."""
        client = self._service()
        existing = (
            client.table("destination_images")
            .select("id, is_primary, sort_order")
            .eq("destination_id", destination_id)
            .order("sort_order", desc=True)
            .execute()
            .data
            or []
        )
        has_primary = any(bool(row.get("is_primary")) for row in existing)
        should_be_primary = is_primary or not has_primary
        if should_be_primary and existing:
            (
                client.table("destination_images")
                .update({"is_primary": False})
                .eq("destination_id", destination_id)
                .eq("is_primary", True)
                .execute()
            )
        sort_order = (int(existing[0]["sort_order"]) + 1) if existing else 0
        res = (
            client.table("destination_images")
            .upsert(
                {
                    "destination_id": destination_id,
                    "cloudinary_asset_id": cloudinary_asset_id,
                    "cloudinary_public_id": cloudinary_public_id,
                    "secure_url": secure_url,
                    "alt_text": alt_text,
                    "is_primary": should_be_primary,
                    "sort_order": sort_order,
                },
                on_conflict="destination_id,cloudinary_public_id",
            )
            .execute()
        )
        rows = res.data or []
        return dict(rows[0]) if rows else {}

    def get_media_asset_by_id(self, asset_id: str) -> dict[str, Any] | None:
        """Fetch a media asset record by UUID."""
        res = (
            self._service()
            .table("media_assets")
            .select("*")
            .eq("id", asset_id)
            .limit(1)
            .execute()
        )
        rows = res.data or []
        return dict(rows[0]) if rows else None
