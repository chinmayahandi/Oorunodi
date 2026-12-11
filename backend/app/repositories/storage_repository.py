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

    def insert_business_document(self, payload: dict[str, Any]) -> dict[str, Any]:
        """Persist private business verification document metadata (never binary)."""
        res = self._service().table("business_documents").insert(payload).execute()
        rows = res.data or []
        if not rows:
            raise RuntimeError("Failed to persist business_documents record.")
        return dict(rows[0])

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
