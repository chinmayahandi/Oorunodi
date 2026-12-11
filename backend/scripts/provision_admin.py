"""Authorized one-time server-side administrator provisioning utility.

Never hardcode administrator emails or passwords in source code.
Run interactively from a secure server terminal with valid SUPABASE_URL and
SUPABASE_SERVICE_ROLE_KEY in backend/.env:

    python scripts/provision_admin.py --email admin@example.com --full-name "Portal Admin"
"""

import argparse
import getpass
import sys
from pathlib import Path

# Allow running directly via `python scripts/provision_admin.py` from backend/
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.config import get_settings
from app.integrations.supabase import get_service_supabase_client


def validate_strong_password(password: str) -> None:
    """Enforce strong password rules for administrator provisioning."""
    if len(password) < 12:
        raise ValueError("Administrator password must be at least 12 characters.")
    if not any(c.isupper() for c in password):
        raise ValueError("Administrator password must contain an uppercase character.")
    if not any(c.islower() for c in password):
        raise ValueError("Administrator password must contain a lowercase character.")
    if not any(c.isdigit() for c in password):
        raise ValueError("Administrator password must contain a digit.")
    if not any(not c.isalnum() for c in password):
        raise ValueError("Administrator password must contain a special character.")


def main() -> int:
    parser = argparse.ArgumentParser(description="Provision an OoruNodi administrator account.")
    parser.add_argument("--email", required=True, help="Administrator email address")
    parser.add_argument("--full-name", required=True, help="Administrator full name")
    args = parser.parse_args()

    settings = get_settings()
    if not settings.supabase_configured:
        print("ERROR: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, and SUPABASE_SERVICE_ROLE_KEY must be set.")
        return 1

    password = getpass.getpass("Enter strong administrator password (min 12 chars): ")
    confirm = getpass.getpass("Confirm administrator password: ")
    if password != confirm:
        print("ERROR: Passwords do not match.")
        return 1

    try:
        validate_strong_password(password)
    except ValueError as err:
        print(f"ERROR: {err}")
        return 1

    client = get_service_supabase_client(settings)

    # Create confirmed auth user without relying on public registration
    auth_res = client.auth.admin.create_user(
        {
            "email": args.email.strip().lower(),
            "password": password,
            "email_confirm": True,
            "user_metadata": {"full_name": args.full_name.strip(), "preferred_language": "en"},
        }
    )
    user_id = auth_res.user.id if auth_res.user else None
    if not user_id:
        print("ERROR: Supabase did not return a user UUID.")
        return 1

    # Elevate strictly through server-side service role into user_roles
    client.table("user_roles").upsert(
        {"user_id": user_id, "role": "admin", "is_active": True},
        on_conflict="user_id,role",
    ).execute()

    client.table("audit_logs").insert(
        {
            "actor_user_id": user_id,
            "actor_role": "system_cli",
            "event_type": "admin_provisioned",
            "resource_type": "user_roles",
            "resource_id": user_id,
            "metadata": {"mfa_enrollment_required_on_login": True},
        }
    ).execute()

    print(f"Administrator account provisioned for user_id={user_id}.")
    print("IMPORTANT: On first sign-in at /admin/login, enroll TOTP MFA to satisfy aal2.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
