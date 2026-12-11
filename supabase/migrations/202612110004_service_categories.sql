-- ============================================================================
-- Migration 0004: Unified Services & 8 Category-Specific Detail Tables
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.services (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
    category_id UUID NOT NULL REFERENCES public.business_categories(id) ON DELETE RESTRICT,
    category_slug TEXT NOT NULL CHECK (
        category_slug IN (
            'accommodation',
            'tourist-guides',
            'cultural-activities',
            'local-food',
            'adventure-tourism',
            'transportation',
            'handicrafts',
            'rural-tourism'
        )
    ),
    title TEXT NOT NULL CHECK (char_length(btrim(title)) >= 2),
    title_kn TEXT,
    slug TEXT NOT NULL UNIQUE,
    summary TEXT,
    description TEXT,
    publication_status public.publication_status_type NOT NULL DEFAULT 'draft',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_services_id_category_slug UNIQUE (id, category_slug)
);

-- Enforce that services.category_slug always matches the referenced business_categories.slug
CREATE OR REPLACE FUNCTION public.validate_service_category_slug()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    resolved_slug TEXT;
BEGIN
    SELECT slug INTO resolved_slug
    FROM public.business_categories
    WHERE id = NEW.category_id;

    IF resolved_slug IS NULL THEN
        RAISE EXCEPTION 'Invalid category_id for service.';
    END IF;

    NEW.category_slug := resolved_slug;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_services_sync_category_slug
    BEFORE INSERT OR UPDATE OF category_id, category_slug ON public.services
    FOR EACH ROW EXECUTE FUNCTION public.validate_service_category_slug();

CREATE TABLE IF NOT EXISTS public.service_images (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    service_id UUID NOT NULL REFERENCES public.services(id) ON DELETE RESTRICT,
    cloudinary_asset_id TEXT NOT NULL UNIQUE,
    cloudinary_public_id TEXT NOT NULL UNIQUE,
    secure_url TEXT NOT NULL,
    alt_text TEXT,
    is_primary BOOLEAN NOT NULL DEFAULT FALSE,
    sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.service_pricing (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    service_id UUID NOT NULL REFERENCES public.services(id) ON DELETE RESTRICT,
    pricing_label TEXT NOT NULL,
    unit_type TEXT NOT NULL CHECK (
        unit_type IN ('per_night', 'per_person', 'per_group', 'per_day', 'per_trip', 'per_item', 'per_hour')
    ),
    currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency IN ('INR')),
    base_amount_paise BIGINT NOT NULL CHECK (base_amount_paise >= 0),
    tax_rate_bps INTEGER NOT NULL DEFAULT 0 CHECK (tax_rate_bps >= 0 AND tax_rate_bps <= 10000),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.service_availability (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    service_id UUID NOT NULL REFERENCES public.services(id) ON DELETE RESTRICT,
    available_date DATE NOT NULL,
    total_capacity INTEGER NOT NULL CHECK (total_capacity >= 0),
    reserved_capacity INTEGER NOT NULL DEFAULT 0 CHECK (reserved_capacity >= 0),
    is_blocked BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT chk_service_availability_capacity CHECK (reserved_capacity <= total_capacity),
    CONSTRAINT uq_service_availability_date UNIQUE (service_id, available_date)
);

CREATE TABLE IF NOT EXISTS public.service_amenities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    service_id UUID NOT NULL REFERENCES public.services(id) ON DELETE RESTRICT,
    amenity_key TEXT NOT NULL,
    amenity_label TEXT NOT NULL,
    amenity_label_kn TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_service_amenity UNIQUE (service_id, amenity_key)
);

-- 1. Accommodation Details
CREATE TABLE IF NOT EXISTS public.accommodation_details (
    service_id UUID PRIMARY KEY,
    category_slug TEXT NOT NULL DEFAULT 'accommodation' CHECK (category_slug = 'accommodation'),
    stay_type TEXT NOT NULL,
    max_guests INTEGER NOT NULL CHECK (max_guests > 0),
    bedrooms INTEGER NOT NULL DEFAULT 1 CHECK (bedrooms >= 0),
    check_in_time TIME,
    check_out_time TIME,
    breakfast_included BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT fk_accommodation_service FOREIGN KEY (service_id, category_slug)
        REFERENCES public.services(id, category_slug) ON DELETE RESTRICT
);

-- 2. Tourist Guide Details
CREATE TABLE IF NOT EXISTS public.tourist_guide_details (
    service_id UUID PRIMARY KEY,
    category_slug TEXT NOT NULL DEFAULT 'tourist-guides' CHECK (category_slug = 'tourist-guides'),
    languages_spoken TEXT[] NOT NULL DEFAULT ARRAY['en', 'kn'],
    specialization TEXT NOT NULL,
    years_experience INTEGER NOT NULL DEFAULT 0 CHECK (years_experience >= 0),
    max_group_size INTEGER NOT NULL DEFAULT 10 CHECK (max_group_size > 0),
    certification_ref TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT fk_tourist_guide_service FOREIGN KEY (service_id, category_slug)
        REFERENCES public.services(id, category_slug) ON DELETE RESTRICT
);

-- 3. Cultural Activity Details
CREATE TABLE IF NOT EXISTS public.cultural_activity_details (
    service_id UUID PRIMARY KEY,
    category_slug TEXT NOT NULL DEFAULT 'cultural-activities' CHECK (category_slug = 'cultural-activities'),
    art_form TEXT NOT NULL,
    duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
    schedule_notes TEXT,
    indoor_venue BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT fk_cultural_activity_service FOREIGN KEY (service_id, category_slug)
        REFERENCES public.services(id, category_slug) ON DELETE RESTRICT
);

-- 4. Local Food Details
CREATE TABLE IF NOT EXISTS public.food_service_details (
    service_id UUID PRIMARY KEY,
    category_slug TEXT NOT NULL DEFAULT 'local-food' CHECK (category_slug = 'local-food'),
    cuisine_style TEXT NOT NULL,
    dietary_options TEXT[] NOT NULL DEFAULT '{}',
    seating_capacity INTEGER CHECK (seating_capacity IS NULL OR seating_capacity > 0),
    fssai_declared BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT fk_food_service FOREIGN KEY (service_id, category_slug)
        REFERENCES public.services(id, category_slug) ON DELETE RESTRICT
);

-- 5. Adventure Service Details
CREATE TABLE IF NOT EXISTS public.adventure_service_details (
    service_id UUID PRIMARY KEY,
    category_slug TEXT NOT NULL DEFAULT 'adventure-tourism' CHECK (category_slug = 'adventure-tourism'),
    activity_type TEXT NOT NULL,
    difficulty_level TEXT NOT NULL CHECK (difficulty_level IN ('easy', 'moderate', 'challenging')),
    min_age_years INTEGER NOT NULL DEFAULT 12 CHECK (min_age_years >= 0),
    safety_gear_included BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT fk_adventure_service FOREIGN KEY (service_id, category_slug)
        REFERENCES public.services(id, category_slug) ON DELETE RESTRICT
);

-- 6. Transportation Details
CREATE TABLE IF NOT EXISTS public.transportation_details (
    service_id UUID PRIMARY KEY,
    category_slug TEXT NOT NULL DEFAULT 'transportation' CHECK (category_slug = 'transportation'),
    vehicle_type TEXT NOT NULL,
    passenger_capacity INTEGER NOT NULL CHECK (passenger_capacity > 0),
    air_conditioned BOOLEAN NOT NULL DEFAULT TRUE,
    service_radius_km INTEGER CHECK (service_radius_km IS NULL OR service_radius_km > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT fk_transportation_service FOREIGN KEY (service_id, category_slug)
        REFERENCES public.services(id, category_slug) ON DELETE RESTRICT
);

-- 7. Handicraft Details
CREATE TABLE IF NOT EXISTS public.handicraft_details (
    service_id UUID PRIMARY KEY,
    category_slug TEXT NOT NULL DEFAULT 'handicrafts' CHECK (category_slug = 'handicrafts'),
    craft_tradition TEXT NOT NULL,
    origin_region TEXT NOT NULL,
    gi_tagged BOOLEAN NOT NULL DEFAULT FALSE,
    workshop_available BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT fk_handicraft_service FOREIGN KEY (service_id, category_slug)
        REFERENCES public.services(id, category_slug) ON DELETE RESTRICT
);

-- 8. Rural Tourism Details
CREATE TABLE IF NOT EXISTS public.rural_tourism_details (
    service_id UUID PRIMARY KEY,
    category_slug TEXT NOT NULL DEFAULT 'rural-tourism' CHECK (category_slug = 'rural-tourism'),
    experience_type TEXT NOT NULL,
    village_host_name TEXT,
    seasonal_availability TEXT,
    meals_included BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT fk_rural_tourism_service FOREIGN KEY (service_id, category_slug)
        REFERENCES public.services(id, category_slug) ON DELETE RESTRICT
);

CREATE TRIGGER trg_services_updated_at
    BEFORE UPDATE ON public.services
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_service_images_updated_at
    BEFORE UPDATE ON public.service_images
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_service_pricing_updated_at
    BEFORE UPDATE ON public.service_pricing
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_service_availability_updated_at
    BEFORE UPDATE ON public.service_availability
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
