-- ============================================================================
-- Migration 0015: Phase 5 Category-Specific Service Management, Pricing & Availability
-- Non-destructive additive migration extending existing Phase 1-4 service tables.
-- ============================================================================

-- 1. Extend public.services with location, inclusions, exclusions, publication & moderation metadata
ALTER TABLE public.services
    ADD COLUMN IF NOT EXISTS district_id UUID REFERENCES public.districts(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS locality TEXT,
    ADD COLUMN IF NOT EXISTS location_label TEXT,
    ADD COLUMN IF NOT EXISTS included_items TEXT[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS excluded_items TEXT[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS moderation_reason TEXT,
    ADD COLUMN IF NOT EXISTS moderated_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS moderated_at TIMESTAMPTZ;

-- 2. Extend public.service_images with explicit cover/gallery role & soft preservation flag
ALTER TABLE public.service_images
    ADD COLUMN IF NOT EXISTS image_role TEXT NOT NULL DEFAULT 'gallery' CHECK (
        image_role IN ('cover', 'gallery')
    ),
    ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

UPDATE public.service_images
SET image_role = CASE WHEN is_primary THEN 'cover' ELSE 'gallery' END
WHERE image_role = 'gallery' AND is_primary = TRUE;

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
            'destination_image'
        )
    );

-- 3. Extend public.service_pricing with category pricing units, integer-paise discounts & participant bounds
ALTER TABLE public.service_pricing
    DROP CONSTRAINT IF EXISTS service_pricing_unit_type_check;

ALTER TABLE public.service_pricing
    ADD CONSTRAINT service_pricing_unit_type_check CHECK (
        unit_type IN (
            'per_night',
            'per_person',
            'per_group',
            'per_day',
            'per_trip',
            'per_item',
            'per_hour',
            'per_km',
            'per_meal',
            'per_session'
        )
    ),
    ADD COLUMN IF NOT EXISTS discounted_amount_paise BIGINT CHECK (
        discounted_amount_paise IS NULL OR discounted_amount_paise >= 0
    ),
    ADD COLUMN IF NOT EXISTS min_participants INTEGER NOT NULL DEFAULT 1 CHECK (min_participants >= 1),
    ADD COLUMN IF NOT EXISTS max_participants INTEGER CHECK (
        max_participants IS NULL OR max_participants >= 1
    );

ALTER TABLE public.service_pricing
    DROP CONSTRAINT IF EXISTS chk_service_pricing_discount_lte_base;

ALTER TABLE public.service_pricing
    ADD CONSTRAINT chk_service_pricing_discount_lte_base CHECK (
        discounted_amount_paise IS NULL OR discounted_amount_paise <= base_amount_paise
    );

ALTER TABLE public.service_pricing
    DROP CONSTRAINT IF EXISTS chk_service_pricing_participant_range;

ALTER TABLE public.service_pricing
    ADD CONSTRAINT chk_service_pricing_participant_range CHECK (
        max_participants IS NULL OR max_participants >= min_participants
    );

-- 4. Seasonal / Date-Based Pricing with Deterministic Priority
CREATE TABLE IF NOT EXISTS public.service_seasonal_pricing (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    service_id UUID NOT NULL REFERENCES public.services(id) ON DELETE RESTRICT,
    season_name TEXT NOT NULL CHECK (char_length(btrim(season_name)) >= 2),
    start_date DATE NOT NULL,
    end_date DATE NOT NULL CHECK (end_date >= start_date),
    price_paise BIGINT NOT NULL CHECK (price_paise >= 0),
    discounted_amount_paise BIGINT CHECK (
        discounted_amount_paise IS NULL OR (discounted_amount_paise >= 0 AND discounted_amount_paise <= price_paise)
    ),
    priority INTEGER NOT NULL DEFAULT 1 CHECK (priority >= 1),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

DROP TRIGGER IF EXISTS trg_service_seasonal_pricing_updated_at ON public.service_seasonal_pricing;
CREATE TRIGGER trg_service_seasonal_pricing_updated_at
    BEFORE UPDATE ON public.service_seasonal_pricing
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.service_seasonal_pricing ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE ON public.service_seasonal_pricing FROM anon, authenticated;

-- 5. Availability Schedules (Asia/Kolkata operating hours, weekdays, time slots, inventory & temp pause)
CREATE TABLE IF NOT EXISTS public.service_availability_schedules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    service_id UUID NOT NULL UNIQUE REFERENCES public.services(id) ON DELETE RESTRICT,
    availability_mode TEXT NOT NULL CHECK (
        availability_mode IN (
            'room_inventory',
            'date_time_slots',
            'scheduled_sessions',
            'operating_hours',
            'vehicle_inventory',
            'product_stock',
            'rural_sessions'
        )
    ),
    timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata' CHECK (timezone = 'Asia/Kolkata'),
    available_weekdays SMALLINT[] NOT NULL DEFAULT ARRAY[1, 2, 3, 4, 5, 6, 7],
    operating_start_time TIME,
    operating_end_time TIME,
    time_slots JSONB NOT NULL DEFAULT '[]'::jsonb,
    default_capacity INTEGER NOT NULL DEFAULT 1 CHECK (default_capacity >= 0),
    is_temporarily_unavailable BOOLEAN NOT NULL DEFAULT FALSE,
    unavailability_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

DROP TRIGGER IF EXISTS trg_service_avail_schedules_updated_at ON public.service_availability_schedules;
CREATE TRIGGER trg_service_avail_schedules_updated_at
    BEFORE UPDATE ON public.service_availability_schedules
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.service_availability_schedules ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE ON public.service_availability_schedules FROM anon, authenticated;

-- Extend per-date service_availability overrides/blocked dates with optional window & note
ALTER TABLE public.service_availability
    ADD COLUMN IF NOT EXISTS start_time TIME,
    ADD COLUMN IF NOT EXISTS end_time TIME,
    ADD COLUMN IF NOT EXISTS notes TEXT;

-- 6. Extend the 8 Category-Specific Detail Tables with Phase 5 Fields
ALTER TABLE public.accommodation_details
    ADD COLUMN IF NOT EXISTS available_rooms INTEGER CHECK (available_rooms IS NULL OR available_rooms >= 0),
    ADD COLUMN IF NOT EXISTS bed_type TEXT,
    ADD COLUMN IF NOT EXISTS facilities TEXT[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS house_rules TEXT;

ALTER TABLE public.tourist_guide_details
    ADD COLUMN IF NOT EXISTS destinations_covered TEXT[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS tour_duration_hours INTEGER CHECK (tour_duration_hours IS NULL OR tour_duration_hours > 0),
    ADD COLUMN IF NOT EXISTS meeting_location TEXT;

ALTER TABLE public.cultural_activity_details
    ADD COLUMN IF NOT EXISTS venue_name TEXT,
    ADD COLUMN IF NOT EXISTS session_timing TEXT,
    ADD COLUMN IF NOT EXISTS participant_capacity INTEGER CHECK (participant_capacity IS NULL OR participant_capacity > 0),
    ADD COLUMN IF NOT EXISTS age_restriction TEXT;

ALTER TABLE public.food_service_details
    ADD COLUMN IF NOT EXISTS meal_types TEXT[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS menu_items TEXT[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS veg_nonveg_options TEXT[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS allergen_info TEXT,
    ADD COLUMN IF NOT EXISTS meal_timings TEXT;

ALTER TABLE public.adventure_service_details
    ADD COLUMN IF NOT EXISTS duration_minutes INTEGER CHECK (duration_minutes IS NULL OR duration_minutes > 0),
    ADD COLUMN IF NOT EXISTS participant_capacity INTEGER CHECK (participant_capacity IS NULL OR participant_capacity > 0),
    ADD COLUMN IF NOT EXISTS fitness_requirements TEXT,
    ADD COLUMN IF NOT EXISTS safety_instructions TEXT,
    ADD COLUMN IF NOT EXISTS equipment_provided TEXT[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS verified_credentials TEXT;

ALTER TABLE public.transportation_details
    ADD COLUMN IF NOT EXISTS available_vehicles INTEGER CHECK (available_vehicles IS NULL OR available_vehicles >= 0),
    ADD COLUMN IF NOT EXISTS service_areas TEXT[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS pickup_dropoff_options TEXT,
    ADD COLUMN IF NOT EXISTS service_duration TEXT;

ALTER TABLE public.handicraft_details
    ADD COLUMN IF NOT EXISTS product_name TEXT,
    ADD COLUMN IF NOT EXISTS material TEXT,
    ADD COLUMN IF NOT EXISTS dimensions TEXT,
    ADD COLUMN IF NOT EXISTS available_quantity INTEGER CHECK (available_quantity IS NULL OR available_quantity >= 0),
    ADD COLUMN IF NOT EXISTS customization_options TEXT,
    ADD COLUMN IF NOT EXISTS preparation_time_days INTEGER CHECK (preparation_time_days IS NULL OR preparation_time_days >= 0);

ALTER TABLE public.rural_tourism_details
    ADD COLUMN IF NOT EXISTS village_location TEXT,
    ADD COLUMN IF NOT EXISTS included_activities TEXT[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS duration_hours INTEGER CHECK (duration_hours IS NULL OR duration_hours > 0),
    ADD COLUMN IF NOT EXISTS visitor_capacity INTEGER CHECK (visitor_capacity IS NULL OR visitor_capacity > 0),
    ADD COLUMN IF NOT EXISTS facilities TEXT[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS available_timings TEXT;

-- 7. Administrator Service Moderation Log Table
CREATE TABLE IF NOT EXISTS public.service_moderation_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    service_id UUID NOT NULL REFERENCES public.services(id) ON DELETE RESTRICT,
    moderator_admin_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    action TEXT NOT NULL CHECK (action IN ('unpublish', 'restore', 'archive', 'note')),
    previous_status TEXT NOT NULL,
    new_status TEXT NOT NULL,
    reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

ALTER TABLE public.service_moderation_logs ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE ON public.service_moderation_logs FROM anon, authenticated;

-- 8. Tighten Service RLS Policies: require approved business AND approved category mapping for public SELECT
REVOKE INSERT, UPDATE, DELETE ON public.services FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.service_images FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.service_pricing FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.service_availability FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.service_amenities FROM anon, authenticated;

DROP POLICY IF EXISTS "services_select_scoped" ON public.services;
CREATE POLICY "services_select_scoped" ON public.services
    FOR SELECT USING (
        public.owns_business(business_id)
        OR public.is_verified_admin()
        OR (
            publication_status = 'published'
            AND is_active = TRUE
            AND deleted_at IS NULL
            AND EXISTS (
                SELECT 1
                FROM public.businesses b
                JOIN public.business_category_mappings bcm
                  ON bcm.business_id = b.id
                 AND bcm.category_id = services.category_id
                WHERE b.id = services.business_id
                  AND b.verification_status = 'approved'
                  AND b.publication_status = 'published'
                  AND b.deleted_at IS NULL
                  AND bcm.verification_status = 'approved'
            )
        )
    );

DROP POLICY IF EXISTS "service_images_select" ON public.service_images;
CREATE POLICY "service_images_select" ON public.service_images
    FOR SELECT USING (
        public.is_verified_admin()
        OR EXISTS (
            SELECT 1
            FROM public.services s
            JOIN public.businesses b ON b.id = s.business_id
            JOIN public.business_category_mappings bcm
              ON bcm.business_id = b.id AND bcm.category_id = s.category_id
            WHERE s.id = service_id
              AND (
                  b.owner_user_id = auth.uid()
                  OR (
                      s.publication_status = 'published'
                      AND s.is_active = TRUE
                      AND s.deleted_at IS NULL
                      AND b.verification_status = 'approved'
                      AND b.publication_status = 'published'
                      AND b.deleted_at IS NULL
                      AND bcm.verification_status = 'approved'
                  )
              )
        )
    );

DROP POLICY IF EXISTS "service_pricing_select" ON public.service_pricing;
CREATE POLICY "service_pricing_select" ON public.service_pricing
    FOR SELECT USING (
        public.is_verified_admin()
        OR EXISTS (
            SELECT 1
            FROM public.services s
            JOIN public.businesses b ON b.id = s.business_id
            JOIN public.business_category_mappings bcm
              ON bcm.business_id = b.id AND bcm.category_id = s.category_id
            WHERE s.id = service_id
              AND (
                  b.owner_user_id = auth.uid()
                  OR (
                      s.publication_status = 'published'
                      AND s.is_active = TRUE
                      AND s.deleted_at IS NULL
                      AND b.verification_status = 'approved'
                      AND b.publication_status = 'published'
                      AND b.deleted_at IS NULL
                      AND bcm.verification_status = 'approved'
                  )
              )
        )
    );

DROP POLICY IF EXISTS "service_seasonal_pricing_select" ON public.service_seasonal_pricing;
CREATE POLICY "service_seasonal_pricing_select" ON public.service_seasonal_pricing
    FOR SELECT USING (
        public.is_verified_admin()
        OR EXISTS (
            SELECT 1
            FROM public.services s
            JOIN public.businesses b ON b.id = s.business_id
            JOIN public.business_category_mappings bcm
              ON bcm.business_id = b.id AND bcm.category_id = s.category_id
            WHERE s.id = service_id
              AND (
                  b.owner_user_id = auth.uid()
                  OR (
                      s.publication_status = 'published'
                      AND s.is_active = TRUE
                      AND s.deleted_at IS NULL
                      AND b.verification_status = 'approved'
                      AND b.publication_status = 'published'
                      AND b.deleted_at IS NULL
                      AND bcm.verification_status = 'approved'
                  )
              )
        )
    );

DROP POLICY IF EXISTS "service_availability_select" ON public.service_availability;
CREATE POLICY "service_availability_select" ON public.service_availability
    FOR SELECT USING (
        public.is_verified_admin()
        OR EXISTS (
            SELECT 1
            FROM public.services s
            JOIN public.businesses b ON b.id = s.business_id
            JOIN public.business_category_mappings bcm
              ON bcm.business_id = b.id AND bcm.category_id = s.category_id
            WHERE s.id = service_id
              AND (
                  b.owner_user_id = auth.uid()
                  OR (
                      s.publication_status = 'published'
                      AND s.is_active = TRUE
                      AND s.deleted_at IS NULL
                      AND b.verification_status = 'approved'
                      AND b.publication_status = 'published'
                      AND b.deleted_at IS NULL
                      AND bcm.verification_status = 'approved'
                  )
              )
        )
    );

DROP POLICY IF EXISTS "service_avail_schedules_select" ON public.service_availability_schedules;
CREATE POLICY "service_avail_schedules_select" ON public.service_availability_schedules
    FOR SELECT USING (
        public.is_verified_admin()
        OR EXISTS (
            SELECT 1
            FROM public.services s
            JOIN public.businesses b ON b.id = s.business_id
            JOIN public.business_category_mappings bcm
              ON bcm.business_id = b.id AND bcm.category_id = s.category_id
            WHERE s.id = service_id
              AND (
                  b.owner_user_id = auth.uid()
                  OR (
                      s.publication_status = 'published'
                      AND s.is_active = TRUE
                      AND s.deleted_at IS NULL
                      AND b.verification_status = 'approved'
                      AND b.publication_status = 'published'
                      AND b.deleted_at IS NULL
                      AND bcm.verification_status = 'approved'
                  )
              )
        )
    );

DROP POLICY IF EXISTS "service_moderation_logs_admin_or_owner" ON public.service_moderation_logs;
CREATE POLICY "service_moderation_logs_admin_or_owner" ON public.service_moderation_logs
    FOR SELECT USING (
        public.is_verified_admin()
        OR EXISTS (
            SELECT 1
            FROM public.services s
            JOIN public.businesses b ON b.id = s.business_id
            WHERE s.id = service_id AND b.owner_user_id = auth.uid()
        )
    );

-- 9. Phase 5 Indexes for Fast Service CRUD, Discovery, Pricing & Availability Queries
CREATE INDEX IF NOT EXISTS idx_services_business_status
    ON public.services (business_id, publication_status, created_at DESC)
    WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_services_category_published
    ON public.services (category_slug, created_at DESC)
    WHERE publication_status = 'published' AND is_active = TRUE AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_service_images_service_active
    ON public.service_images (service_id, image_role, sort_order)
    WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_service_pricing_service_active
    ON public.service_pricing (service_id, base_amount_paise)
    WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_service_seasonal_dates
    ON public.service_seasonal_pricing (service_id, is_active, priority, start_date, end_date);

CREATE INDEX IF NOT EXISTS idx_service_availability_service_date
    ON public.service_availability (service_id, available_date);

CREATE INDEX IF NOT EXISTS idx_service_mod_logs_service_created
    ON public.service_moderation_logs (service_id, created_at DESC);
