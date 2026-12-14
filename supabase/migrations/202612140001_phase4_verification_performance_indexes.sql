-- ============================================================================
-- Migration 0014: Phase 4 Verification Queue & Approval Performance Indexes
-- Additive, non-destructive index additions for fast admin queue filtering.
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_businesses_app_status_submitted
    ON public.businesses (application_status, submitted_at DESC NULLS LAST, created_at DESC)
    WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_businesses_district_app_status
    ON public.businesses (district_id, application_status)
    WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_business_cat_map_cat_biz
    ON public.business_category_mappings (category_id, business_id);

CREATE INDEX IF NOT EXISTS idx_business_verifications_biz_reviewed
    ON public.business_verifications (business_id, reviewed_at DESC);
