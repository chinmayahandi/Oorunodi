"""Repository for business ownership queries and Phase 2 onboarding status."""

from typing import Any

from supabase import Client

from app.integrations.supabase import get_service_supabase_client


class BusinessRepository:
    """Data access layer for business owner accounts and ownership verification."""

    def __init__(self, service_client: Client | None = None) -> None:
        self._service_client = service_client

    def _service(self) -> Client:
        return self._service_client or get_service_supabase_client()

    def get_owned_businesses(self, owner_user_id: str) -> list[dict[str, Any]]:
        """List non-deleted businesses owned by the specified user."""
        res = (
            self._service()
            .table("businesses")
            .select(
                "id, registration_ref, business_name, verification_status, "
                "publication_status, onboarding_completed, registered_at"
            )
            .eq("owner_user_id", owner_user_id)
            .is_("deleted_at", "null")
            .order("created_at", desc=True)
            .execute()
        )
        return [dict(row) for row in (res.data or [])]

    def user_owns_business(self, *, owner_user_id: str, business_id: str) -> bool:
        """Verify ownership of a specific business UUID."""
        res = (
            self._service()
            .table("businesses")
            .select("id")
            .eq("id", business_id)
            .eq("owner_user_id", owner_user_id)
            .is_("deleted_at", "null")
            .limit(1)
            .execute()
        )
        return bool(res.data)
