-- ============================================================================
-- Migration 0002: Karnataka Geographical Tables & Destinations
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.states (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL UNIQUE,
    name_kn TEXT,
    country TEXT NOT NULL DEFAULT 'India',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.districts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    state_id UUID NOT NULL REFERENCES public.states(id) ON DELETE RESTRICT,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    name_kn TEXT,
    region TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_districts_state_name UNIQUE (state_id, name)
);

CREATE TABLE IF NOT EXISTS public.taluks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    district_id UUID NOT NULL REFERENCES public.districts(id) ON DELETE RESTRICT,
    name TEXT NOT NULL,
    name_kn TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_taluks_district_name UNIQUE (district_id, name)
);

CREATE TABLE IF NOT EXISTS public.villages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    taluk_id UUID NOT NULL REFERENCES public.taluks(id) ON DELETE RESTRICT,
    name TEXT NOT NULL,
    name_kn TEXT,
    pincode TEXT CHECK (pincode IS NULL OR pincode ~ '^[0-9]{6}$'),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_villages_taluk_name UNIQUE (taluk_id, name)
);

CREATE TABLE IF NOT EXISTS public.destinations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    state_id UUID NOT NULL REFERENCES public.states(id) ON DELETE RESTRICT,
    district_id UUID NOT NULL REFERENCES public.districts(id) ON DELETE RESTRICT,
    taluk_id UUID REFERENCES public.taluks(id) ON DELETE RESTRICT,
    village_id UUID REFERENCES public.villages(id) ON DELETE RESTRICT,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    name_kn TEXT,
    locality TEXT,
    description TEXT NOT NULL,
    description_kn TEXT,
    historical_info TEXT,
    historical_info_kn TEXT,
    cultural_info TEXT,
    cultural_info_kn TEXT,
    latitude NUMERIC(9, 6) CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90)),
    longitude NUMERIC(9, 6) CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180)),
    best_time_to_visit TEXT,
    best_time_to_visit_kn TEXT,
    publication_status TEXT NOT NULL DEFAULT 'draft' CHECK (
        publication_status IN ('draft', 'published', 'archived')
    ),
    is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.destination_images (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    destination_id UUID NOT NULL REFERENCES public.destinations(id) ON DELETE RESTRICT,
    cloudinary_asset_id TEXT NOT NULL,
    cloudinary_public_id TEXT NOT NULL,
    secure_url TEXT NOT NULL,
    alt_text TEXT,
    alt_text_kn TEXT,
    is_primary BOOLEAN NOT NULL DEFAULT FALSE,
    sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE TRIGGER trg_states_updated_at
    BEFORE UPDATE ON public.states
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_districts_updated_at
    BEFORE UPDATE ON public.districts
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_taluks_updated_at
    BEFORE UPDATE ON public.taluks
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_villages_updated_at
    BEFORE UPDATE ON public.villages
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_destinations_updated_at
    BEFORE UPDATE ON public.destinations
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_destination_images_updated_at
    BEFORE UPDATE ON public.destination_images
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
