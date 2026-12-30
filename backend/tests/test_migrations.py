"""Static structural & security validation tests for Supabase SQL migrations and seed."""

from pathlib import Path
import re

SUPABASE_DIR = Path(__file__).resolve().parents[2] / "supabase"
MIGRATIONS_DIR = SUPABASE_DIR / "migrations"

REQUIRED_TABLES = [
    "profiles",
    "user_roles",
    "tourist_profiles",
    "user_preferences",
    "supported_languages",
    "platform_feature_flags",
    "platform_settings",
    "states",
    "districts",
    "taluks",
    "villages",
    "destinations",
    "destination_images",
    "business_categories",
    "businesses",
    "business_category_mappings",
    "business_addresses",
    "business_documents",
    "business_images",
    "business_verifications",
    "business_reference_counters",
    "business_category_details",
    "business_applications",
    "business_application_versions",
    "business_admin_notes",
    "category_document_requirements",
    "media_assets",
    "services",
    "service_images",
    "service_pricing",
    "service_seasonal_pricing",
    "service_availability",
    "service_availability_schedules",
    "service_amenities",
    "service_moderation_logs",
    "accommodation_details",
    "tourist_guide_details",
    "cultural_activity_details",
    "food_service_details",
    "adventure_service_details",
    "transportation_details",
    "handicraft_details",
    "rural_tourism_details",
    "bookings",
    "booking_items",
    "booking_status_history",
    "availability_reservations",
    "payments",
    "refunds",
    "booking_tickets",
    "reviews",
    "review_images",
    "saved_destinations",
    "saved_services",
    "notifications",
    "support_tickets",
    "support_messages",
    "audit_logs",
    "email_events",
    "email_delivery_logs",
    "booking_reference_counters",
    "settlement_reference_counters",
    "payment_attempts",
    "payment_events",
    "commission_settings",
    "commission_records",
    "simulated_settlements",
    "financial_ledger",
    "financial_audit_logs",
    "review_responses",
    "review_moderation_logs",
    "saved_itineraries",
    "ai_usage_logs",
]


def _read_all_migrations() -> str:
    files = sorted(MIGRATIONS_DIR.glob("*.sql"))
    assert len(files) >= 8, "Expected at least 8 ordered SQL migration files."
    return "\n".join(f.read_text(encoding="utf-8") for f in files)


def test_all_required_tables_created_and_rls_enabled() -> None:
    sql = _read_all_migrations()

    for table in REQUIRED_TABLES:
        assert re.search(
            rf"CREATE TABLE IF NOT EXISTS public\.{table}\b", sql
        ), f"Missing table definition: public.{table}"
        assert re.search(
            rf"ALTER TABLE public\.{table} ENABLE ROW LEVEL SECURITY;", sql
        ), f"Missing RLS enablement for: public.{table}"


def test_no_floating_point_money_and_restricted_deletes() -> None:
    sql = _read_all_migrations()
    assert not re.search(r"\b(FLOAT|REAL|DOUBLE PRECISION)\b", sql, re.IGNORECASE)

    # Critical tables must use ON DELETE RESTRICT, never ON DELETE CASCADE
    for critical_fk_target in (
        "bookings(id)",
        "payments(id)",
        "businesses(id)",
        "profiles(id)",
        "email_events(id)",
    ):
        for match in re.finditer(
            rf"REFERENCES public\.{re.escape(critical_fk_target)}\s+ON DELETE\s+(\w+)",
            sql,
        ):
            # Only saved_destinations / saved_services cascade from profiles
            snippet = sql[max(0, match.start() - 250) : match.end()]
            if "saved_destinations" in snippet or "saved_services" in snippet:
                continue
            assert match.group(1).upper() == "RESTRICT", (
                f"Expected ON DELETE RESTRICT for {critical_fk_target}, got {match.group(1)}"
            )


def test_security_definer_functions_pin_search_path() -> None:
    sql = _read_all_migrations()
    for match in re.finditer(r"SECURITY DEFINER\s+(.*?)\s+AS\s+\$\$", sql, re.DOTALL):
        header_block = match.group(1)
        assert "SET search_path" in header_block, (
            f"SECURITY DEFINER function missing SET search_path: {header_block}"
        )


def test_signup_trigger_never_grants_admin_and_seed_is_safe() -> None:
    m1 = (MIGRATIONS_DIR / "202612110001_user_profiles_and_roles.sql").read_text(encoding="utf-8")
    assert "resolved_role := 'tourist'" in m1
    assert "resolved_role := 'business_owner'" in m1
    assert "resolved_role := 'admin'" not in m1

    seed_sql = (SUPABASE_DIR / "seed.sql").read_text(encoding="utf-8")
    assert "'KA'" in seed_sql
    assert "'Karnataka'" in seed_sql
    for slug in (
        "accommodation",
        "tourist-guides",
        "cultural-activities",
        "local-food",
        "adventure-tourism",
        "transportation",
        "handicrafts",
        "rural-tourism",
    ):
        assert f"'{slug}'" in seed_sql
    assert "INSERT INTO auth.users" not in seed_sql
    assert "INSERT INTO public.businesses" not in seed_sql


def test_corrective_auth_trigger_migration_casts_enum_and_blocks_admin() -> None:
    m9 = (MIGRATIONS_DIR / "202612110009_fix_auth_registration_trigger.sql").read_text(
        encoding="utf-8"
    )
    assert "::public.account_status_type" in m9
    assert "SET search_path = public, auth" in m9
    assert "resolved_role := 'admin'" not in m9
    assert "DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;" in m9


def test_phase3_migration_and_karnataka_seed_preserve_rls_and_honesty() -> None:
    m10 = (MIGRATIONS_DIR / "202612110010_phase3_public_tourism_content.sql").read_text(
        encoding="utf-8"
    )
    for table in ("cultural_highlights", "cultural_events", "contact_inquiries"):
        assert f"ALTER TABLE public.{table} ENABLE ROW LEVEL SECURITY;" in m10

    assert "CREATE POLICY \"cultural_highlights_public_read\"" in m10
    assert "CREATE POLICY \"cultural_events_public_read\"" in m10
    assert "REVOKE ALL ON public.contact_inquiries FROM anon, authenticated;" in m10
    assert "CREATE POLICY \"contact_inquiries_admin_read\"" in m10
    assert "idx_destinations_fts" in m10
    assert "idx_businesses_fts" in m10

    phase3_seed = (MIGRATIONS_DIR.parent / "seed_phase3_karnataka.sql").read_text(
        encoding="utf-8"
    )
    # Must seed Karnataka districts & pilot destinations (Hampi under Vijayanagara) without fake businesses/reviews
    for slug in ("mysuru", "vijayanagara", "kodagu", "dakshina-kannada", "bengaluru-urban"):
        assert f"'{slug}'" in phase3_seed
    assert "'hampi'" in phase3_seed
    assert "INSERT INTO public.businesses" not in phase3_seed
    assert "INSERT INTO public.reviews" not in phase3_seed
    assert "dates_confirmed" in phase3_seed


def test_phase3_performance_indexes_migration_uses_safe_partial_indexes() -> None:
    m11 = (MIGRATIONS_DIR / "202612110011_phase3_performance_indexes.sql").read_text(
        encoding="utf-8"
    )
    assert "idx_destinations_pub_district_featured" in m11
    assert "idx_businesses_public_approved" in m11
    assert "idx_services_public_active_category" in m11
    assert "DISABLE ROW LEVEL SECURITY" not in m11


def test_phase4_business_verification_migration_preserves_security() -> None:
    m13 = (
        MIGRATIONS_DIR / "202612120013_phase4_business_registration_and_verification.sql"
    ).read_text(encoding="utf-8")
    assert "next_business_registration_ref" in m13
    assert "protect_business_sensitive_fields" in m13
    assert "REVOKE INSERT, UPDATE, DELETE ON public.businesses FROM anon, authenticated;" in m13
    assert "REVOKE ALL ON public.business_admin_notes FROM anon, authenticated;" in m13
    assert "category_document_requirements" in m13
    assert "DISABLE ROW LEVEL SECURITY" not in m13


