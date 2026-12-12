"""FastAPI orchestration for Supabase Auth Admin generate_link() and Resend delivery."""

import hashlib
import logging
import time
from typing import Any
from urllib.parse import urlencode

from fastapi import status
from supabase import Client

from app.core.config import Settings, get_settings
from app.core.exceptions import AppException
from app.integrations.supabase import get_service_supabase_client
from app.repositories.audit_repository import AuditRepository
from app.schemas.auth import PublicRegisterRequest, PublicRegisterResponse
from app.services.email_service import EmailService

logger = logging.getLogger("oorunodi.services.auth_email")


def _safe_next_path(raw_next: str, fallback: str) -> str:
    cleaned = (raw_next or "").strip()
    if not cleaned.startswith("/") or cleaned.startswith("//") or "\\" in cleaned:
        return fallback
    return cleaned


def build_callback_url(
    *,
    app_public_url: str,
    hashed_token: str,
    verification_type: str,
    next_path: str,
) -> str:
    """Build an allowlisted OoruNodi callback URL carrying Supabase's hashed_token."""
    base = app_public_url.strip().rstrip("/")
    if not (base.startswith("http://") or base.startswith("https://")):
        raise AppException(
            message="Application callback URL is not properly configured.",
            code="CONFIG_ERROR",
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )
    safe_next = _safe_next_path(next_path, "/login")
    query = urlencode(
        {
            "token_hash": hashed_token,
            "type": verification_type,
            "next": safe_next,
        }
    )
    return f"{base}/auth/callback?{query}"


class AuthEmailService:
    """Centralizes Supabase Auth link generation + Resend email dispatch (zero Supabase SMTP/hooks)."""

    def __init__(
        self,
        *,
        settings: Settings | None = None,
        service_client: Client | None = None,
        email_service: EmailService | None = None,
        audit_repo: AuditRepository | None = None,
    ) -> None:
        self._settings = settings or get_settings()
        self._service_client = service_client
        self._email_service = email_service or EmailService(settings=self._settings)
        self._audit = audit_repo

    def _service(self) -> Client:
        return self._service_client or get_service_supabase_client(self._settings)

    def _audit_repo(self) -> AuditRepository:
        return self._audit or AuditRepository(service_client=self._service())

    def _find_profile_by_email(self, email: str) -> dict[str, Any] | None:
        res = (
            self._service()
            .table("profiles")
            .select("id, full_name, email, account_status, deleted_at")
            .eq("email", email)
            .is_("deleted_at", "null")
            .limit(1)
            .execute()
        )
        rows = res.data or []
        return dict(rows[0]) if rows else None

    def _generate_link_with_retry(self, params: dict[str, Any]) -> Any:
        """Call Supabase Auth Admin generate_link with a single retry on transient transport errors."""
        try:
            return self._service().auth.admin.generate_link(params)
        except Exception as exc:
            if "retry" in type(exc).__name__.lower() or "timeout" in str(exc).lower():
                time.sleep(0.35)
                return self._service().auth.admin.generate_link(params)
            raise

    def register_user_with_verification(
        self,
        *,
        payload: PublicRegisterRequest,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> PublicRegisterResponse:
        """Create an unconfirmed Supabase Auth user via generate_link() and send verification via Resend."""
        normalized_email = str(payload.email).strip().lower()
        existing = self._find_profile_by_email(normalized_email)
        if existing:
            if existing.get("account_status") == "pending_verification":
                raise AppException(
                    message=(
                        "An unverified account with this email already exists. "
                        "Use Resend Verification Email to receive a new confirmation link."
                    ),
                    code="USER_PENDING_VERIFICATION",
                    status_code=status.HTTP_409_CONFLICT,
                )
            raise AppException(
                message="An account with this email address already exists.",
                code="USER_ALREADY_EXISTS",
                status_code=status.HTTP_409_CONFLICT,
            )

        app_base = self._settings.APP_PUBLIC_URL.rstrip("/")
        try:
            generated = self._generate_link_with_retry(
                {
                    "type": "signup",
                    "email": normalized_email,
                    "password": payload.password,
                    "options": {
                        "redirect_to": f"{app_base}/auth/callback?next=/login",
                        "data": {
                            "full_name": payload.full_name,
                            "phone": payload.phone,
                            "preferred_language": "en",
                            "requested_role": payload.role,
                        },
                    },
                }
            )
        except Exception as exc:
            err_lower = str(exc).lower()
            if "already" in err_lower or "exists" in err_lower or "registered" in err_lower:
                raise AppException(
                    message="An account with this email address already exists.",
                    code="USER_ALREADY_EXISTS",
                    status_code=status.HTTP_409_CONFLICT,
                ) from exc
            logger.warning("Supabase generate_link(signup) failed (%s)", type(exc).__name__)
            raise AppException(
                message="Registration could not be initialized. Please try again shortly.",
                code="REGISTRATION_FAILED",
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            ) from exc

        auth_user = getattr(generated, "user", None)
        props = getattr(generated, "properties", None)
        user_id = str(getattr(auth_user, "id", "") or "")
        hashed_token = str(getattr(props, "hashed_token", "") or "")
        verification_type = str(getattr(props, "verification_type", "signup") or "signup")
        if not user_id or not hashed_token:
            raise AppException(
                message="Could not generate email verification link.",
                code="LINK_GENERATION_FAILED",
                status_code=status.HTTP_502_BAD_GATEWAY,
            )

        callback_url = build_callback_url(
            app_public_url=app_base,
            hashed_token=hashed_token,
            verification_type=verification_type,
            next_path="/login?verified=1",
        )
        token_digest = hashlib.sha256(hashed_token.encode("utf-8")).hexdigest()[:16]
        account_label = (
            "Business Partner Account" if payload.role == "business_owner" else "Tourist Account"
        )
        send_res = self._email_service.send_verification_email(
            user_id=user_id,
            recipient_email=normalized_email,
            full_name=payload.full_name,
            verification_url=callback_url,
            idempotency_key=f"signup-verify:{user_id}:{token_digest}",
            account_type=account_label,
        )

        self._audit_repo().record_event(
            actor_user_id=user_id,
            actor_role=payload.role,
            event_type="auth_signup_verification_requested",
            resource_type="profiles",
            resource_id=user_id,
            request_id=request_id,
            ip_address=ip_address,
            metadata={"role": payload.role, "email_status": send_res.status},
        )

        if send_res.status == "failed":
            logger.warning("Verification email dispatch failed for user_id=%s", user_id)

        return PublicRegisterResponse(
            user_id=user_id,
            email=normalized_email,
            role=payload.role,
            requires_email_verification=True,
            verification_email_status=send_res.status,
        )

    def resend_verification(
        self,
        *,
        email: str,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> None:
        """Resend verification link via Resend ONLY for genuinely unconfirmed accounts (enumeration-safe)."""
        normalized_email = email.strip().lower()
        profile = self._find_profile_by_email(normalized_email)
        if not profile or profile.get("account_status") != "pending_verification":
            return

        user_id = str(profile["id"])
        app_base = self._settings.APP_PUBLIC_URL.rstrip("/")
        try:
            generated = self._generate_link_with_retry(
                {
                    "type": "signup",
                    "email": normalized_email,
                    "password": "",
                    "options": {"redirect_to": f"{app_base}/auth/callback?next=/login"},
                }
            )
        except Exception as exc:
            logger.warning("Supabase generate_link(signup resend) failed (%s)", type(exc).__name__)
            return

        props = getattr(generated, "properties", None)
        hashed_token = str(getattr(props, "hashed_token", "") or "")
        verification_type = str(getattr(props, "verification_type", "signup") or "signup")
        if not hashed_token:
            return

        callback_url = build_callback_url(
            app_public_url=app_base,
            hashed_token=hashed_token,
            verification_type=verification_type,
            next_path="/login?verified=1",
        )
        minute_bucket = int(time.time() // 60)
        send_res = self._email_service.send_verification_email(
            user_id=user_id,
            recipient_email=normalized_email,
            full_name=str(profile.get("full_name") or "Traveler"),
            verification_url=callback_url,
            idempotency_key=f"resend-verify:{user_id}:{minute_bucket}",
        )
        self._audit_repo().record_event(
            actor_user_id=user_id,
            actor_role="user",
            event_type="auth_verification_resent",
            resource_type="profiles",
            resource_id=user_id,
            request_id=request_id,
            ip_address=ip_address,
            metadata={"email_status": send_res.status},
        )

    def request_password_recovery(
        self,
        *,
        email: str,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> None:
        """Generate Supabase recovery link and send via Resend with generic enumeration-safe response."""
        normalized_email = email.strip().lower()
        profile = self._find_profile_by_email(normalized_email)
        if not profile or profile.get("account_status") in ("suspended", "deactivated"):
            return

        user_id = str(profile["id"])
        app_base = self._settings.APP_PUBLIC_URL.rstrip("/")
        try:
            generated = self._generate_link_with_retry(
                {
                    "type": "recovery",
                    "email": normalized_email,
                    "options": {"redirect_to": f"{app_base}/auth/callback?next=/reset-password"},
                }
            )
        except Exception as exc:
            logger.warning("Supabase generate_link(recovery) failed (%s)", type(exc).__name__)
            return

        props = getattr(generated, "properties", None)
        hashed_token = str(getattr(props, "hashed_token", "") or "")
        verification_type = str(getattr(props, "verification_type", "recovery") or "recovery")
        if not hashed_token:
            return

        recovery_url = build_callback_url(
            app_public_url=app_base,
            hashed_token=hashed_token,
            verification_type=verification_type,
            next_path="/reset-password",
        )
        minute_bucket = int(time.time() // 60)
        send_res = self._email_service.send_password_recovery_email(
            user_id=user_id,
            recipient_email=normalized_email,
            full_name=str(profile.get("full_name") or "Member"),
            recovery_url=recovery_url,
            idempotency_key=f"recovery:{user_id}:{minute_bucket}",
        )
        self._audit_repo().record_event(
            actor_user_id=user_id,
            actor_role="user",
            event_type="auth_password_recovery_requested",
            resource_type="profiles",
            resource_id=user_id,
            request_id=request_id,
            ip_address=ip_address,
            metadata={"email_status": send_res.status},
        )

    def request_email_change(
        self,
        *,
        user_id: str,
        current_email: str,
        full_name: str,
        new_email: str,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> dict[str, str]:
        """Generate Supabase double-confirm email-change links and dispatch via Resend."""
        normalized_new = new_email.strip().lower()
        normalized_current = current_email.strip().lower()
        if normalized_new == normalized_current:
            raise AppException(
                message="New email address must differ from your current email.",
                code="EMAIL_UNCHANGED",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        if self._find_profile_by_email(normalized_new):
            raise AppException(
                message="That email address cannot be used.",
                code="EMAIL_UNAVAILABLE",
                status_code=status.HTTP_409_CONFLICT,
            )

        app_base = self._settings.APP_PUBLIC_URL.rstrip("/")
        minute_bucket = int(time.time() // 60)
        statuses: dict[str, str] = {}

        for link_type, target_addr, is_current in (
            ("email_change_current", normalized_current, True),
            ("email_change_new", normalized_new, False),
        ):
            generated = self._service().auth.admin.generate_link(
                {
                    "type": link_type,
                    "email": normalized_current,
                    "new_email": normalized_new,
                    "options": {"redirect_to": f"{app_base}/auth/callback?next=/login"},
                }
            )
            props = getattr(generated, "properties", None)
            hashed_token = str(getattr(props, "hashed_token", "") or "")
            ver_type = str(getattr(props, "verification_type", "email_change") or "email_change")
            if not hashed_token:
                continue
            conf_url = build_callback_url(
                app_public_url=app_base,
                hashed_token=hashed_token,
                verification_type=ver_type,
                next_path="/login?email_changed=1",
            )
            res = self._email_service.send_email_change_verification_email(
                user_id=user_id,
                target_email=target_addr,
                full_name=full_name,
                confirmation_url=conf_url,
                current_email=normalized_current,
                new_email=normalized_new,
                is_current_address=is_current,
                idempotency_key=f"{link_type}:{user_id}:{minute_bucket}",
            )
            statuses[link_type] = res.status

        self._audit_repo().record_event(
            actor_user_id=user_id,
            actor_role="user",
            event_type="auth_email_change_requested",
            resource_type="profiles",
            resource_id=user_id,
            request_id=request_id,
            ip_address=ip_address,
            metadata={"statuses": statuses},
        )
        return statuses

    def invite_administrator(
        self,
        *,
        inviter_admin_id: str,
        email: str,
        full_name: str,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> dict[str, str]:
        """Generate authorized admin invite link via Supabase Admin and send via Resend (MFA-only route)."""
        normalized_email = email.strip().lower()
        app_base = self._settings.APP_PUBLIC_URL.rstrip("/")
        try:
            generated = self._service().auth.admin.generate_link(
                {
                    "type": "invite",
                    "email": normalized_email,
                    "options": {
                        "redirect_to": f"{app_base}/auth/callback?next=/reset-password?invited=1",
                        "data": {"full_name": full_name.strip(), "preferred_language": "en"},
                    },
                }
            )
        except Exception as exc:
            raise AppException(
                message="Could not generate administrator invitation.",
                code="INVITE_FAILED",
                status_code=status.HTTP_400_BAD_REQUEST,
            ) from exc

        invited_user = getattr(generated, "user", None)
        props = getattr(generated, "properties", None)
        invited_user_id = str(getattr(invited_user, "id", "") or "")
        hashed_token = str(getattr(props, "hashed_token", "") or "")
        if not invited_user_id or not hashed_token:
            raise AppException(
                message="Supabase did not return an invitation token.",
                code="INVITE_FAILED",
                status_code=status.HTTP_502_BAD_GATEWAY,
            )

        # Grant admin role strictly via server service role after invitation link creation
        self._service().table("user_roles").upsert(
            {"user_id": invited_user_id, "role": "admin", "is_active": True},
            on_conflict="user_id,role",
        ).execute()

        invite_url = build_callback_url(
            app_public_url=app_base,
            hashed_token=hashed_token,
            verification_type=str(getattr(props, "verification_type", "invite") or "invite"),
            next_path="/reset-password?invited=1",
        )
        token_digest = hashlib.sha256(hashed_token.encode("utf-8")).hexdigest()[:16]
        send_res = self._email_service.send_admin_invitation_email(
            user_id=invited_user_id,
            recipient_email=normalized_email,
            full_name=full_name,
            invite_url=invite_url,
            idempotency_key=f"admin-invite:{invited_user_id}:{token_digest}",
        )

        self._audit_repo().record_event(
            actor_user_id=inviter_admin_id,
            actor_role="admin",
            event_type="admin_invited",
            resource_type="user_roles",
            resource_id=invited_user_id,
            request_id=request_id,
            ip_address=ip_address,
            metadata={"delivery_status": send_res.status},
        )
        return {"invited_user_id": invited_user_id, "email_status": send_res.status}
