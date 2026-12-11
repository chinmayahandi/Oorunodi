"""Repository for profiles, roles, tourist profiles, and preferences."""

import logging
import re
from typing import Any

from supabase import Client

from app.integrations.supabase import get_service_supabase_client, get_user_supabase_client

logger = logging.getLogger("oorunodi.repositories.user")
_PHONE_RE = re.compile(r"^\+?[0-9]{10,15}$")


class UserRepository:
    """Data access layer for user accounts and authorization roles."""

    def __init__(self, service_client: Client | None = None) -> None:
        self._service_client = service_client

    def _service(self) -> Client:
        return self._service_client or get_service_supabase_client()

    def get_user_security_context(self, user_id: str) -> dict[str, Any] | None:
        """Load profile status and active roles from PostgreSQL (never from client metadata)."""
        client = self._service()
        profile_res = (
            client.table("profiles")
            .select(
                "id, full_name, email, phone, avatar_url, preferred_language, "
                "account_status, deleted_at, created_at, updated_at"
            )
            .eq("id", user_id)
            .is_("deleted_at", "null")
            .limit(1)
            .execute()
        )
        rows = profile_res.data or []
        if not rows:
            return None

        profile = dict(rows[0])
        roles_res = (
            client.table("user_roles")
            .select("role")
            .eq("user_id", user_id)
            .eq("is_active", True)
            .execute()
        )
        profile["roles"] = [str(r["role"]) for r in (roles_res.data or [])]
        return profile

    def reconcile_missing_profile(self, user_id: str) -> dict[str, Any] | None:
        """Safely backfill profile and non-admin role for an existing verified auth.users record."""
        client = self._service()
        try:
            auth_res = client.auth.admin.get_user_by_id(user_id)
        except Exception:
            logger.warning("Could not query Supabase Auth admin API for profile reconciliation.")
            return None

        auth_user = getattr(auth_res, "user", None)
        if not auth_user or not getattr(auth_user, "id", None):
            return None

        metadata = getattr(auth_user, "user_metadata", None) or {}
        email = str(getattr(auth_user, "email", "") or "").strip().lower()
        if not email:
            email = f"{user_id}@no-email.local"

        raw_name = str(metadata.get("full_name") or "").strip()
        if len(raw_name) < 2:
            raw_name = email.split("@", 1)[0].strip()
        if len(raw_name) < 2:
            raw_name = "OoruNodi User"

        raw_phone = re.sub(r"[\s\-]+", "", str(metadata.get("phone") or ""))
        phone = raw_phone if _PHONE_RE.match(raw_phone) else None
        lang = "kn" if metadata.get("preferred_language") == "kn" else "en"

        # Never trust metadata to assign 'admin'
        requested_role = str(metadata.get("requested_role") or "tourist")
        resolved_role = "business_owner" if requested_role == "business_owner" else "tourist"
        confirmed_at = getattr(auth_user, "email_confirmed_at", None)
        account_status = "active" if confirmed_at else "pending_verification"

        client.table("profiles").upsert(
            {
                "id": user_id,
                "full_name": raw_name,
                "email": email,
                "phone": phone,
                "preferred_language": lang,
                "account_status": account_status,
            },
            on_conflict="id",
        ).execute()

        existing_roles = (
            client.table("user_roles")
            .select("role")
            .eq("user_id", user_id)
            .eq("is_active", True)
            .execute()
            .data
            or []
        )
        if not existing_roles:
            client.table("user_roles").upsert(
                {"user_id": user_id, "role": resolved_role, "is_active": True},
                on_conflict="user_id,role",
            ).execute()

        client.table("user_preferences").upsert(
            {"user_id": user_id, "preferred_language": lang},
            on_conflict="user_id",
        ).execute()

        if resolved_role == "tourist" and not existing_roles:
            client.table("tourist_profiles").upsert(
                {"user_id": user_id},
                on_conflict="user_id",
            ).execute()

        return self.get_user_security_context(user_id)

    def update_profile_and_preferences(
        self,
        *,
        access_token: str,
        full_name: str | None = None,
        phone: str | None = None,
        preferred_language: str | None = None,
    ) -> dict[str, Any] | None:
        """Atomically update profile and user preferences via user-scoped RLS RPC."""
        user_client = get_user_supabase_client(access_token)
        rpc_res = user_client.rpc(
            "update_own_profile_and_preferences",
            {
                "p_full_name": full_name,
                "p_phone": phone,
                "p_preferred_language": preferred_language,
            },
        ).execute()

        data = rpc_res.data
        if isinstance(data, list):
            return dict(data[0]) if data else None
        if isinstance(data, dict):
            return data
        return None

    def update_avatar_reference(
        self, *, user_id: str, avatar_url: str, avatar_public_id: str
    ) -> None:
        """Update user avatar metadata after verified Cloudinary upload."""
        (
            self._service()
            .table("profiles")
            .update({"avatar_url": avatar_url, "avatar_public_id": avatar_public_id})
            .eq("id", user_id)
            .execute()
        )

    def get_tourist_profile(self, user_id: str) -> dict[str, Any] | None:
        """Fetch tourist-specific profile record."""
        res = (
            self._service()
            .table("tourist_profiles")
            .select("*")
            .eq("user_id", user_id)
            .limit(1)
            .execute()
        )
        rows = res.data or []
        return dict(rows[0]) if rows else None

    def upsert_tourist_profile(
        self, user_id: str, updates: dict[str, Any]
    ) -> dict[str, Any] | None:
        """Update or initialize tourist profile fields."""
        payload = {"user_id": user_id, **updates}
        res = self._service().table("tourist_profiles").upsert(payload).execute()
        rows = res.data or []
        return dict(rows[0]) if rows else self.get_tourist_profile(user_id)
