"""Repository for security and administrative audit logs."""

import logging
from typing import Any

from supabase import Client

from app.integrations.supabase import get_service_supabase_client

logger = logging.getLogger("oorunodi.audit")


class AuditRepository:
    """Persist security and privileged access events to public.audit_logs."""

    def __init__(self, service_client: Client | None = None) -> None:
        self._service_client = service_client

    def _service(self) -> Client:
        return self._service_client or get_service_supabase_client()

    def record_event(
        self,
        *,
        actor_user_id: str | None,
        actor_role: str | None,
        event_type: str,
        resource_type: str,
        resource_id: str | None = None,
        request_id: str | None = None,
        ip_address: str | None = None,
        metadata: dict[str, Any] | None = None,
    ) -> None:
        """Write an immutable audit log entry safely without throwing on non-critical logging."""
        safe_metadata = {
            k: v
            for k, v in (metadata or {}).items()
            if not any(secret in k.lower() for secret in ("token", "secret", "password", "url"))
        }
        try:
            self._service().table("audit_logs").insert(
                {
                    "actor_user_id": actor_user_id,
                    "actor_role": actor_role,
                    "event_type": event_type,
                    "resource_type": resource_type,
                    "resource_id": resource_id,
                    "request_id": request_id,
                    "ip_address": ip_address,
                    "metadata": safe_metadata,
                }
            ).execute()
        except Exception:
            logger.warning("Audit log persistence skipped or failed for event=%s", event_type)
