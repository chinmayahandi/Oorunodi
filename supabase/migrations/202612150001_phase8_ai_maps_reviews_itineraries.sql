-- ============================================================================
-- Migration 202612150001: Phase 8 — AI, Maps, Reviews & Smart Features
-- Non-destructive additive migration preserving Phases 1-7 data and RLS.
-- ============================================================================

-- 1. Extend services, businesses, business_addresses & destinations with Phase 8 map & rating columns
ALTER TABLE public.services
    ADD COLUMN IF NOT EXISTS latitude NUMERIC(9, 6) CHECK (
        latitude IS NULL OR (latitude >= -90 AND latitude <= 90)
    ),
    ADD COLUMN IF NOT EXISTS longitude NUMERIC(9, 6) CHECK (
        longitude IS NULL OR (longitude >= -180 AND longitude <= 180)
    ),
    ADD COLUMN IF NOT EXISTS average_rating NUMERIC(3, 2) NOT NULL DEFAULT 0.00 CHECK (
        average_rating >= 0 AND average_rating <= 5
    ),
    ADD COLUMN IF NOT EXISTS review_count INTEGER NOT NULL DEFAULT 0 CHECK (review_count >= 0);

ALTER TABLE public.businesses
    ADD COLUMN IF NOT EXISTS average_rating NUMERIC(3, 2) NOT NULL DEFAULT 0.00 CHECK (
        average_rating >= 0 AND average_rating <= 5
    ),
    ADD COLUMN IF NOT EXISTS review_count INTEGER NOT NULL DEFAULT 0 CHECK (review_count >= 0);

ALTER TABLE public.business_addresses
    ADD COLUMN IF NOT EXISTS location_verified BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS location_verified_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS location_verified_at TIMESTAMPTZ;

ALTER TABLE public.destinations
    ADD COLUMN IF NOT EXISTS location_verified BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS location_verified_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS location_verified_at TIMESTAMPTZ;

-- 2. Extend existing public.reviews with sandbox badge, moderation & soft-delete support
ALTER TABLE public.reviews
    ADD COLUMN IF NOT EXISTS is_sandbox_booking BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS moderation_status TEXT NOT NULL DEFAULT 'published' CHECK (
        moderation_status IN ('published', 'hidden', 'removed')
    ),
    ADD COLUMN IF NOT EXISTS moderation_reason TEXT,
    ADD COLUMN IF NOT EXISTS moderated_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS moderated_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

-- Allow Cloudinary review_image scope in public.media_assets
ALTER TABLE public.media_assets
    DROP CONSTRAINT IF EXISTS media_assets_asset_scope_check;

ALTER TABLE public.media_assets
    ADD CONSTRAINT media_assets_asset_scope_check CHECK (
        asset_scope IN (
            'user_profile',
            'business_profile',
            'business_cover',
            'business_gallery',
            'business_document',
            'service_image',
            'service_cover',
            'service_gallery',
            'destination_image',
            'review_image'
        )
    );

-- 3. Business Owner Review Responses (Owners can respond, never delete negative reviews)
CREATE TABLE IF NOT EXISTS public.review_responses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    review_id UUID NOT NULL UNIQUE REFERENCES public.reviews(id) ON DELETE RESTRICT,
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
    owner_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    response_text TEXT NOT NULL CHECK (char_length(btrim(response_text)) BETWEEN 2 AND 1500),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

DROP TRIGGER IF EXISTS trg_review_responses_updated_at ON public.review_responses;
CREATE TRIGGER trg_review_responses_updated_at
    BEFORE UPDATE ON public.review_responses
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.review_responses ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE ON public.review_responses FROM anon;

DROP POLICY IF EXISTS "review_responses_select" ON public.review_responses;
CREATE POLICY "review_responses_select" ON public.review_responses
    FOR SELECT USING (
        public.is_verified_admin()
        OR public.owns_business(business_id)
        OR EXISTS (
            SELECT 1 FROM public.reviews rv
            WHERE rv.id = review_id
              AND rv.is_published = TRUE
              AND rv.moderation_status = 'published'
              AND rv.deleted_at IS NULL
        )
    );

DROP POLICY IF EXISTS "review_responses_owner_insert" ON public.review_responses;
CREATE POLICY "review_responses_owner_insert" ON public.review_responses
    FOR INSERT WITH CHECK (
        owner_user_id = auth.uid()
        AND public.owns_business(business_id)
    );

DROP POLICY IF EXISTS "review_responses_owner_update" ON public.review_responses;
CREATE POLICY "review_responses_owner_update" ON public.review_responses
    FOR UPDATE USING (
        owner_user_id = auth.uid()
        AND public.owns_business(business_id)
    )
    WITH CHECK (
        owner_user_id = auth.uid()
        AND public.owns_business(business_id)
    );

-- 4. Review Moderation History (Administrator AAL2 audit trail)
CREATE TABLE IF NOT EXISTS public.review_moderation_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    review_id UUID NOT NULL REFERENCES public.reviews(id) ON DELETE RESTRICT,
    actor_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    action TEXT NOT NULL CHECK (action IN ('publish', 'hide', 'remove', 'restore')),
    previous_status TEXT NOT NULL,
    new_status TEXT NOT NULL,
    reason TEXT NOT NULL CHECK (char_length(btrim(reason)) >= 3),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

ALTER TABLE public.review_moderation_logs ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE ON public.review_moderation_logs FROM anon, authenticated;

DROP POLICY IF EXISTS "review_moderation_logs_admin_only" ON public.review_moderation_logs;
CREATE POLICY "review_moderation_logs_admin_only" ON public.review_moderation_logs
    FOR SELECT USING (public.is_verified_admin());

-- Tighten public.reviews RLS so hidden/removed/deleted reviews are excluded publicly
DROP POLICY IF EXISTS "reviews_select_scoped" ON public.reviews;
CREATE POLICY "reviews_select_scoped" ON public.reviews
    FOR SELECT USING (
        tourist_user_id = auth.uid()
        OR public.owns_business(business_id)
        OR public.is_verified_admin()
        OR (
            is_published = TRUE
            AND moderation_status = 'published'
            AND deleted_at IS NULL
        )
    );

-- 5. Recalculate Review Aggregates (genuine published non-deleted reviews only)
CREATE OR REPLACE FUNCTION public.recalculate_review_aggregates(
    p_service_id UUID,
    p_business_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_svc_avg NUMERIC(3, 2);
    v_svc_cnt INTEGER;
    v_biz_avg NUMERIC(3, 2);
    v_biz_cnt INTEGER;
BEGIN
    SELECT COALESCE(ROUND(AVG(rating)::numeric, 2), 0.00), COUNT(*)::integer
      INTO v_svc_avg, v_svc_cnt
      FROM public.reviews
     WHERE service_id = p_service_id
       AND is_published = TRUE
       AND moderation_status = 'published'
       AND deleted_at IS NULL;

    UPDATE public.services
       SET average_rating = v_svc_avg,
           review_count = v_svc_cnt
     WHERE id = p_service_id;

    SELECT COALESCE(ROUND(AVG(rating)::numeric, 2), 0.00), COUNT(*)::integer
      INTO v_biz_avg, v_biz_cnt
      FROM public.reviews
     WHERE business_id = p_business_id
       AND is_published = TRUE
       AND moderation_status = 'published'
       AND deleted_at IS NULL;

    UPDATE public.businesses
       SET average_rating = v_biz_avg,
           review_count = v_biz_cnt
     WHERE id = p_business_id;
END;
$$;

REVOKE ALL ON FUNCTION public.recalculate_review_aggregates(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.recalculate_review_aggregates(UUID, UUID) TO service_role;

-- 6. Saved Itineraries (Tourist-owned travel plans; never auto-creates bookings)
CREATE TABLE IF NOT EXISTS public.saved_itineraries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 160),
    starting_city TEXT NOT NULL,
    destination_slug TEXT,
    destination_name TEXT NOT NULL,
    start_date DATE,
    days_count INTEGER NOT NULL CHECK (days_count BETWEEN 1 AND 14),
    travelers_count INTEGER NOT NULL CHECK (travelers_count BETWEEN 1 AND 25),
    budget_inr BIGINT NOT NULL CHECK (budget_inr >= 0),
    interests TEXT[] NOT NULL DEFAULT '{}',
    transport_preference TEXT,
    accommodation_preference TEXT,
    itinerary_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    estimated_total_inr BIGINT NOT NULL DEFAULT 0 CHECK (estimated_total_inr >= 0),
    is_ai_generated BOOLEAN NOT NULL DEFAULT TRUE,
    ai_model TEXT,
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

DROP TRIGGER IF EXISTS trg_saved_itineraries_updated_at ON public.saved_itineraries;
CREATE TRIGGER trg_saved_itineraries_updated_at
    BEFORE UPDATE ON public.saved_itineraries
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.saved_itineraries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "saved_itineraries_owner_select" ON public.saved_itineraries;
CREATE POLICY "saved_itineraries_owner_select" ON public.saved_itineraries
    FOR SELECT USING (
        (user_id = auth.uid() AND deleted_at IS NULL)
        OR public.is_verified_admin()
    );

DROP POLICY IF EXISTS "saved_itineraries_owner_insert" ON public.saved_itineraries;
CREATE POLICY "saved_itineraries_owner_insert" ON public.saved_itineraries
    FOR INSERT WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "saved_itineraries_owner_update" ON public.saved_itineraries;
CREATE POLICY "saved_itineraries_owner_update" ON public.saved_itineraries
    FOR UPDATE USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

-- 7. AI Usage Monitoring & Settings (Metrics only; never stores raw user prompts or keys)
CREATE TABLE IF NOT EXISTS public.ai_usage_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
    feature TEXT NOT NULL CHECK (feature IN ('assistant', 'trip_planner')),
    model TEXT NOT NULL,
    prompt_tokens INTEGER NOT NULL DEFAULT 0 CHECK (prompt_tokens >= 0),
    output_tokens INTEGER NOT NULL DEFAULT 0 CHECK (output_tokens >= 0),
    status TEXT NOT NULL CHECK (status IN ('success', 'quota_exceeded', 'error', 'disabled', 'rate_limited')),
    error_code TEXT,
    latency_ms INTEGER NOT NULL DEFAULT 0 CHECK (latency_ms >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

ALTER TABLE public.ai_usage_logs ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE ON public.ai_usage_logs FROM anon, authenticated;

DROP POLICY IF EXISTS "ai_usage_logs_admin_only" ON public.ai_usage_logs;
CREATE POLICY "ai_usage_logs_admin_only" ON public.ai_usage_logs
    FOR SELECT USING (public.is_verified_admin());

INSERT INTO public.platform_settings (setting_key, setting_value, description, is_public)
VALUES
    ('ai_assistant_enabled', '{"enabled": true}'::jsonb, 'Controls public & tourist OoruNodi AI Travel Assistant availability.', TRUE),
    ('ai_trip_planner_enabled', '{"enabled": true}'::jsonb, 'Controls AI Trip Planner itinerary generation availability.', TRUE)
ON CONFLICT (setting_key) DO NOTHING;

-- 8. Phase 8 Performance Indexes
CREATE INDEX IF NOT EXISTS idx_reviews_service_published
    ON public.reviews (service_id, created_at DESC)
    WHERE is_published = TRUE AND moderation_status = 'published' AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_reviews_business_published
    ON public.reviews (business_id, created_at DESC)
    WHERE is_published = TRUE AND moderation_status = 'published' AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_saved_itineraries_user_recent
    ON public.saved_itineraries (user_id, created_at DESC)
    WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_services_rating_published
    ON public.services (average_rating DESC, review_count DESC)
    WHERE publication_status = 'published' AND is_active = TRUE AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_recent
    ON public.ai_usage_logs (created_at DESC, feature, status);
