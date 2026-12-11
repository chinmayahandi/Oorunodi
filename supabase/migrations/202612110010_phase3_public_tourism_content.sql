-- ============================================================================
-- Migration 0010: Phase 3 Public Website Content, Culture, Events, Search & Contact
-- Backward-compatible additive migration preserving all Phase 1 & Phase 2 data.
-- ============================================================================

-- 1. Extend public.districts with rich Phase 3 public directory & metadata columns
ALTER TABLE public.districts
    ADD COLUMN IF NOT EXISTS slug TEXT UNIQUE,
    ADD COLUMN IF NOT EXISTS overview TEXT,
    ADD COLUMN IF NOT EXISTS overview_kn TEXT,
    ADD COLUMN IF NOT EXISTS historical_background TEXT,
    ADD COLUMN IF NOT EXISTS geographical_info TEXT,
    ADD COLUMN IF NOT EXISTS culture_summary TEXT,
    ADD COLUMN IF NOT EXISTS traditional_food TEXT,
    ADD COLUMN IF NOT EXISTS local_handicrafts TEXT,
    ADD COLUMN IF NOT EXISTS tourism_types TEXT[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS cover_image_url TEXT,
    ADD COLUMN IF NOT EXISTS cover_image_public_id TEXT,
    ADD COLUMN IF NOT EXISTS image_attribution TEXT,
    ADD COLUMN IF NOT EXISTS latitude NUMERIC(9, 6),
    ADD COLUMN IF NOT EXISTS longitude NUMERIC(9, 6),
    ADD COLUMN IF NOT EXISTS is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS source_reference TEXT;

-- Backfill slugs safely on existing districts if null
UPDATE public.districts
SET slug = lower(regexp_replace(btrim(name), '[^a-zA-Z0-9]+', '-', 'g'))
WHERE slug IS NULL;

ALTER TABLE public.districts
    ALTER COLUMN slug SET NOT NULL;

-- 2. Extend public.destinations with verified visitor details & tourism classification
ALTER TABLE public.destinations
    ADD COLUMN IF NOT EXISTS tourism_types TEXT[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS main_attractions TEXT[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS visiting_hours TEXT,
    ADD COLUMN IF NOT EXISTS entry_fees TEXT,
    ADD COLUMN IF NOT EXISTS accessibility_info TEXT,
    ADD COLUMN IF NOT EXISTS visitor_guidelines TEXT[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS source_references TEXT[] NOT NULL DEFAULT '{}';

-- Extend destination_images with attribution tracking
ALTER TABLE public.destination_images
    ADD COLUMN IF NOT EXISTS attribution TEXT;

-- 3. Cultural Highlights Table (Culture, Heritage, Arts, Crafts & Cuisine)
CREATE TABLE IF NOT EXISTS public.cultural_highlights (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL CHECK (char_length(btrim(title)) >= 2),
    title_kn TEXT,
    category TEXT NOT NULL CHECK (
        category IN (
            'regional_traditions',
            'folk_dances',
            'traditional_music',
            'historical_monuments',
            'religious_heritage',
            'festivals',
            'traditional_clothing',
            'handicrafts',
            'local_cuisine',
            'rural_lifestyles'
        )
    ),
    region TEXT NOT NULL,
    district_id UUID REFERENCES public.districts(id) ON DELETE RESTRICT,
    destination_id UUID REFERENCES public.destinations(id) ON DELETE RESTRICT,
    summary TEXT NOT NULL,
    summary_kn TEXT,
    content TEXT NOT NULL,
    content_kn TEXT,
    image_url TEXT,
    cloudinary_public_id TEXT,
    image_attribution TEXT,
    source_reference TEXT,
    publication_status TEXT NOT NULL DEFAULT 'draft' CHECK (
        publication_status IN ('draft', 'published', 'archived')
    ),
    is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 4. Festivals & Cultural Events Table
CREATE TABLE IF NOT EXISTS public.cultural_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL CHECK (char_length(btrim(title)) >= 2),
    title_kn TEXT,
    event_type TEXT NOT NULL CHECK (
        event_type IN (
            'heritage_festival',
            'cultural_fair',
            'folk_performance',
            'temple_utsava',
            'craft_exhibition',
            'food_festival',
            'nature_festival'
        )
    ),
    description TEXT NOT NULL,
    description_kn TEXT,
    district_id UUID REFERENCES public.districts(id) ON DELETE RESTRICT,
    destination_id UUID REFERENCES public.destinations(id) ON DELETE RESTRICT,
    venue TEXT NOT NULL,
    start_date DATE,
    end_date DATE,
    dates_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
    date_note TEXT,
    image_url TEXT,
    cloudinary_public_id TEXT,
    image_attribution TEXT,
    source_reference TEXT,
    publication_status TEXT NOT NULL DEFAULT 'draft' CHECK (
        publication_status IN ('draft', 'published', 'archived')
    ),
    is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT chk_cultural_events_date_range CHECK (
        end_date IS NULL OR start_date IS NULL OR end_date >= start_date
    )
);

-- 5. Contact Inquiries Table (public form submissions persisted securely server-side)
CREATE TABLE IF NOT EXISTS public.contact_inquiries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    inquiry_ref TEXT NOT NULL UNIQUE,
    sender_name TEXT NOT NULL CHECK (char_length(btrim(sender_name)) >= 2),
    sender_email TEXT NOT NULL,
    subject TEXT NOT NULL CHECK (char_length(btrim(subject)) >= 3),
    message TEXT NOT NULL CHECK (char_length(btrim(message)) >= 10),
    status TEXT NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'reviewed', 'closed')),
    ip_hash TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- Updated_at triggers
DROP TRIGGER IF EXISTS trg_cultural_highlights_updated_at ON public.cultural_highlights;
CREATE TRIGGER trg_cultural_highlights_updated_at
    BEFORE UPDATE ON public.cultural_highlights
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_cultural_events_updated_at ON public.cultural_events;
CREATE TRIGGER trg_cultural_events_updated_at
    BEFORE UPDATE ON public.cultural_events
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 6. Search & Lookup Indexes
CREATE INDEX IF NOT EXISTS idx_districts_slug ON public.districts(slug);
CREATE INDEX IF NOT EXISTS idx_districts_featured ON public.districts(is_featured) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_destinations_pub_featured ON public.destinations(publication_status, is_featured);
CREATE INDEX IF NOT EXISTS idx_destinations_tourism_types ON public.destinations USING GIN(tourism_types);
CREATE INDEX IF NOT EXISTS idx_cultural_highlights_pub ON public.cultural_highlights(publication_status, category);
CREATE INDEX IF NOT EXISTS idx_cultural_events_pub_dates ON public.cultural_events(publication_status, start_date);
CREATE INDEX IF NOT EXISTS idx_contact_inquiries_created ON public.contact_inquiries(created_at DESC);

-- Full-text search expression indexes (English + simple Kannada token matching)
CREATE INDEX IF NOT EXISTS idx_districts_fts ON public.districts
    USING GIN (to_tsvector('simple', coalesce(name, '') || ' ' || coalesce(name_kn, '') || ' ' || coalesce(overview, '')));
CREATE INDEX IF NOT EXISTS idx_destinations_fts ON public.destinations
    USING GIN (to_tsvector('simple', coalesce(name, '') || ' ' || coalesce(name_kn, '') || ' ' || coalesce(description, '')));
CREATE INDEX IF NOT EXISTS idx_businesses_fts ON public.businesses
    USING GIN (to_tsvector('simple', coalesce(business_name, '') || ' ' || coalesce(description, '') || ' ' || coalesce(locality, '')));
CREATE INDEX IF NOT EXISTS idx_services_fts ON public.services
    USING GIN (to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(title_kn, '') || ' ' || coalesce(summary, '')));
CREATE INDEX IF NOT EXISTS idx_cultural_highlights_fts ON public.cultural_highlights
    USING GIN (to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(title_kn, '') || ' ' || coalesce(summary, '')));
CREATE INDEX IF NOT EXISTS idx_cultural_events_fts ON public.cultural_events
    USING GIN (to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(title_kn, '') || ' ' || coalesce(description, '')));

-- 7. Row Level Security on new Phase 3 tables
ALTER TABLE public.cultural_highlights ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cultural_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_inquiries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "cultural_highlights_public_read" ON public.cultural_highlights;
CREATE POLICY "cultural_highlights_public_read" ON public.cultural_highlights
    FOR SELECT USING (
        (publication_status = 'published' AND deleted_at IS NULL)
        OR public.is_verified_admin()
    );

DROP POLICY IF EXISTS "cultural_events_public_read" ON public.cultural_events;
CREATE POLICY "cultural_events_public_read" ON public.cultural_events
    FOR SELECT USING (
        (publication_status = 'published' AND deleted_at IS NULL)
        OR public.is_verified_admin()
    );

-- Contact inquiries are strictly server-inserted and readable only by verified admins
REVOKE ALL ON public.contact_inquiries FROM anon, authenticated;
DROP POLICY IF EXISTS "contact_inquiries_admin_read" ON public.contact_inquiries;
CREATE POLICY "contact_inquiries_admin_read" ON public.contact_inquiries
    FOR SELECT USING (public.is_verified_admin());
