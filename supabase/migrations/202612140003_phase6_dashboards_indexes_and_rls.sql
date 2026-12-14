-- ============================================================================
-- Migration 202612140003: Phase 6 Role-Based Dashboards Indexes & Safeguards
-- ============================================================================
-- Non-destructive performance indexes supporting Admin Overview, Tourist
-- Management, Reports, Audit Logs, Business Owner Overview, and Tourist
-- Saved Places / Services / Notifications without recreating Phase 1-5 tables.
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_profiles_status_created
    ON public.profiles (account_status, created_at DESC)
    WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_user_roles_role_active
    ON public.user_roles (role, user_id)
    WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_businesses_district_status
    ON public.businesses (district_id, verification_status)
    WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_services_category_pub_created
    ON public.services (category_slug, publication_status, created_at DESC)
    WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_saved_destinations_user_created
    ON public.saved_destinations (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_saved_services_user_created
    ON public.saved_services (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread_created
    ON public.notifications (user_id, is_read, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_event
    ON public.audit_logs (created_at DESC, event_type, resource_type);

-- Ensure destination_images maintains uniqueness per destination+public_id when synced
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'uq_destination_images_dest_public_id'
    ) THEN
        ALTER TABLE public.destination_images
            ADD CONSTRAINT uq_destination_images_dest_public_id
            UNIQUE (destination_id, cloudinary_public_id);
    END IF;
END
$$;
