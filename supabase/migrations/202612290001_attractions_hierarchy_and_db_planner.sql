-- ============================================================================
-- Migration 202612290001: Tourism Hierarchy (District -> Destination -> Attraction)
-- & Non-AI Database-Driven Trip Planner Updates
-- Non-destructive additive migration preserving Phases 1-8 data and RLS.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.tourist_attractions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    destination_id UUID NOT NULL REFERENCES public.destinations(id) ON DELETE RESTRICT,
    district_id UUID NOT NULL REFERENCES public.districts(id) ON DELETE RESTRICT,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 160),
    attraction_type TEXT NOT NULL DEFAULT 'landmark',
    summary TEXT,
    description TEXT NOT NULL DEFAULT '',
    visiting_hours TEXT,
    entry_fees TEXT,
    estimated_visit_minutes INTEGER CHECK (
        estimated_visit_minutes IS NULL OR (estimated_visit_minutes BETWEEN 15 AND 720)
    ),
    latitude NUMERIC(9, 6) CHECK (
        latitude IS NULL OR (latitude >= -90 AND latitude <= 90)
    ),
    longitude NUMERIC(9, 6) CHECK (
        longitude IS NULL OR (longitude >= -180 AND longitude <= 180)
    ),
    image_url TEXT,
    cloudinary_public_id TEXT,
    accessibility_info TEXT,
    visitor_tips TEXT[] NOT NULL DEFAULT '{}',
    publication_status TEXT NOT NULL DEFAULT 'published' CHECK (
        publication_status IN ('draft', 'published', 'archived')
    ),
    is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_tourist_attractions_destination
    ON public.tourist_attractions (destination_id, publication_status)
    WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_tourist_attractions_district
    ON public.tourist_attractions (district_id, publication_status)
    WHERE deleted_at IS NULL;

DROP TRIGGER IF EXISTS trg_tourist_attractions_updated_at ON public.tourist_attractions;
CREATE TRIGGER trg_tourist_attractions_updated_at
    BEFORE UPDATE ON public.tourist_attractions
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.tourist_attractions ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE ON public.tourist_attractions FROM anon;

DROP POLICY IF EXISTS "tourist_attractions_public_or_admin_select" ON public.tourist_attractions;
CREATE POLICY "tourist_attractions_public_or_admin_select" ON public.tourist_attractions
    FOR SELECT USING (
        (publication_status = 'published' AND deleted_at IS NULL)
        OR public.is_verified_admin()
    );

DROP POLICY IF EXISTS "tourist_attractions_admin_insert" ON public.tourist_attractions;
CREATE POLICY "tourist_attractions_admin_insert" ON public.tourist_attractions
    FOR INSERT WITH CHECK (public.is_verified_admin());

DROP POLICY IF EXISTS "tourist_attractions_admin_update" ON public.tourist_attractions;
CREATE POLICY "tourist_attractions_admin_update" ON public.tourist_attractions
    FOR UPDATE USING (public.is_verified_admin())
    WITH CHECK (public.is_verified_admin());

-- Non-destructive backfill: create structured attractions from published destinations.main_attractions
INSERT INTO public.tourist_attractions (
    destination_id,
    district_id,
    slug,
    name,
    attraction_type,
    summary,
    description,
    visiting_hours,
    entry_fees,
    estimated_visit_minutes,
    latitude,
    longitude,
    publication_status,
    is_featured
)
SELECT
    d.id,
    d.district_id,
    trim(both '-' from regexp_replace(lower(attr_name), '[^a-z0-9]+', '-', 'g'))
        || '-' || substr(md5(d.id::text || ':' || attr_name), 1, 6),
    btrim(attr_name),
    'landmark',
    'Verified tourist attraction at ' || d.name || '.',
    COALESCE(NULLIF(btrim(d.description), ''), btrim(attr_name) || ' in ' || d.name || ', Karnataka.'),
    d.visiting_hours,
    d.entry_fees,
    90,
    d.latitude,
    d.longitude,
    'published',
    d.is_featured
FROM public.destinations d
CROSS JOIN LATERAL unnest(COALESCE(d.main_attractions, '{}')) AS attr_name
WHERE d.publication_status = 'published'
  AND d.deleted_at IS NULL
  AND char_length(btrim(attr_name)) BETWEEN 2 AND 160
ON CONFLICT (slug) DO NOTHING;

-- Update saved_itineraries default so new database-generated plans mark is_ai_generated = FALSE
ALTER TABLE public.saved_itineraries
    ALTER COLUMN is_ai_generated SET DEFAULT FALSE;

-- Disable legacy AI feature toggles non-destructively (preserving historical rows)
UPDATE public.platform_settings
   SET setting_value = jsonb_set(COALESCE(setting_value, '{}'::jsonb), '{enabled}', 'false'::jsonb),
       updated_at = timezone('utc', now())
 WHERE setting_key IN ('ai_assistant_enabled', 'ai_trip_planner_enabled');
