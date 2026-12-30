"""Supabase PostgreSQL repository for tourist saved trip plans (never creates bookings)."""

from datetime import datetime, timezone
from typing import Any

from supabase import Client

from app.integrations.supabase import get_service_supabase_client


class ItineraryRepository:
    """Data access layer for tourist-owned saved trip plans (`saved_itineraries`)."""

    def __init__(self, service_client: Client | None = None) -> None:
        self._service_client = service_client

    def _service(self) -> Client:
        return self._service_client or get_service_supabase_client()

    def list_saved_itineraries(self, user_id: str) -> list[dict[str, Any]]:
        return (
            self._service()
            .table("saved_itineraries")
            .select("*")
            .eq("user_id", user_id)
            .is_("deleted_at", "null")
            .order("created_at", desc=True)
            .limit(40)
            .execute()
            .data
            or []
        )

    def get_saved_itinerary(self, itinerary_id: str, user_id: str) -> dict[str, Any] | None:
        rows = (
            self._service()
            .table("saved_itineraries")
            .select("*")
            .eq("id", itinerary_id)
            .eq("user_id", user_id)
            .is_("deleted_at", "null")
            .limit(1)
            .execute()
            .data
            or []
        )
        return dict(rows[0]) if rows else None

    def insert_saved_itinerary(self, row: dict[str, Any]) -> dict[str, Any]:
        res = self._service().table("saved_itineraries").insert(row).execute()
        return dict((res.data or [row])[0])

    def update_saved_itinerary(
        self, itinerary_id: str, user_id: str, patch: dict[str, Any]
    ) -> dict[str, Any] | None:
        existing = self.get_saved_itinerary(itinerary_id, user_id)
        if not existing:
            return None
        res = (
            self._service()
            .table("saved_itineraries")
            .update(patch)
            .eq("id", itinerary_id)
            .eq("user_id", user_id)
            .execute()
        )
        return dict((res.data or [{**existing, **patch}])[0])

    def soft_delete_itinerary(self, itinerary_id: str, user_id: str) -> bool:
        existing = self.get_saved_itinerary(itinerary_id, user_id)
        if not existing:
            return False
        now_iso = datetime.now(timezone.utc).isoformat()
        (
            self._service()
            .table("saved_itineraries")
            .update({"deleted_at": now_iso})
            .eq("id", itinerary_id)
            .eq("user_id", user_id)
            .execute()
        )
        return True
