-- ============================================================================
-- Migration 0003: Business Management & Private Document Metadata Tables
-- ============================================================================

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'business_verification_status') THEN
        CREATE TYPE public.business_verification_status AS ENUM (
            'draft',
            'pending',
            'approved',
            'rejected',
            'suspended'
        );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'publication_status_type') THEN
        CREATE TYPE public.publication_status_type AS ENUM (
            'draft',
            'published',
            'unpublished',
            'archived'
        );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'document_verification_status') THEN
        CREATE TYPE public.document_verification_status AS ENUM (
            'pending',
            'approved',
            'rejected'
        );
    END IF;
END
$$;

CREATE TABLE IF NOT EXISTS public.business_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL UNIQUE,
    name_kn TEXT NOT NULL,
    description TEXT NOT NULL,
    icon_name TEXT NOT NULL,
    display_order SMALLINT NOT NULL UNIQUE CHECK (display_order > 0),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.businesses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    registration_ref TEXT NOT NULL UNIQUE,
    owner_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    business_name TEXT NOT NULL CHECK (char_length(btrim(business_name)) >= 2),
    slug TEXT NOT NULL UNIQUE,
    description TEXT,
    contact_email TEXT,
    contact_phone TEXT CHECK (contact_phone IS NULL OR contact_phone ~ '^\+?[0-9]{10,15}$'),
    state_id UUID REFERENCES public.states(id) ON DELETE RESTRICT,
    district_id UUID REFERENCES public.districts(id) ON DELETE RESTRICT,
    taluk_id UUID REFERENCES public.taluks(id) ON DELETE RESTRICT,
    locality TEXT,
    verification_status public.business_verification_status NOT NULL DEFAULT 'draft',
    publication_status public.publication_status_type NOT NULL DEFAULT 'draft',
    onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
    registered_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    -- Unverified businesses must never be published
    CONSTRAINT chk_businesses_published_requires_approved CHECK (
        publication_status <> 'published' OR verification_status = 'approved'
    )
);

CREATE TABLE IF NOT EXISTS public.business_category_mappings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
    category_id UUID NOT NULL REFERENCES public.business_categories(id) ON DELETE RESTRICT,
    is_primary BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_business_category_mapping UNIQUE (business_id, category_id)
);

CREATE TABLE IF NOT EXISTS public.business_addresses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
    address_line_1 TEXT NOT NULL,
    address_line_2 TEXT,
    locality TEXT,
    state_id UUID NOT NULL REFERENCES public.states(id) ON DELETE RESTRICT,
    district_id UUID NOT NULL REFERENCES public.districts(id) ON DELETE RESTRICT,
    taluk_id UUID REFERENCES public.taluks(id) ON DELETE RESTRICT,
    village_id UUID REFERENCES public.villages(id) ON DELETE RESTRICT,
    postal_code TEXT NOT NULL CHECK (postal_code ~ '^[0-9]{6}$'),
    latitude NUMERIC(9, 6) CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90)),
    longitude NUMERIC(9, 6) CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180)),
    is_primary BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- Private Cloudinary asset metadata for business verification documents (no binary blobs)
CREATE TABLE IF NOT EXISTS public.business_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
    uploaded_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    document_type TEXT NOT NULL CHECK (
        document_type IN ('registration', 'identity', 'licence', 'tax_registration', 'other')
    ),
    cloudinary_asset_id TEXT NOT NULL UNIQUE,
    cloudinary_public_id TEXT NOT NULL UNIQUE,
    resource_type TEXT NOT NULL CHECK (resource_type IN ('image', 'raw')),
    delivery_type TEXT NOT NULL CHECK (delivery_type IN ('authenticated', 'private')),
    file_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    verification_status public.document_verification_status NOT NULL DEFAULT 'pending',
    verified_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
    verified_at TIMESTAMPTZ,
    rejection_reason TEXT,
    is_archived BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.business_images (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
    image_role TEXT NOT NULL CHECK (image_role IN ('profile', 'cover', 'gallery')),
    cloudinary_asset_id TEXT NOT NULL UNIQUE,
    cloudinary_public_id TEXT NOT NULL UNIQUE,
    secure_url TEXT NOT NULL,
    alt_text TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.business_verifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
    previous_status public.business_verification_status NOT NULL,
    new_status public.business_verification_status NOT NULL,
    reviewed_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    review_notes TEXT,
    rejection_reason TEXT,
    reviewed_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- Centralized Cloudinary Asset Registry for reconciliation & lifecycle governance
CREATE TABLE IF NOT EXISTS public.media_assets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    business_id UUID REFERENCES public.businesses(id) ON DELETE RESTRICT,
    asset_scope TEXT NOT NULL CHECK (
        asset_scope IN (
            'user_profile',
            'business_profile',
            'business_cover',
            'business_gallery',
            'business_document',
            'service_image',
            'destination_image'
        )
    ),
    cloudinary_asset_id TEXT NOT NULL UNIQUE,
    cloudinary_public_id TEXT NOT NULL UNIQUE,
    resource_type TEXT NOT NULL CHECK (resource_type IN ('image', 'raw')),
    delivery_type TEXT NOT NULL CHECK (delivery_type IN ('upload', 'authenticated', 'private')),
    format TEXT,
    bytes_size BIGINT NOT NULL CHECK (bytes_size > 0),
    width INTEGER,
    height INTEGER,
    original_filename TEXT NOT NULL,
    folder_path TEXT NOT NULL,
    secure_url TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    reconciliation_status TEXT NOT NULL DEFAULT 'linked' CHECK (
        reconciliation_status IN ('linked', 'pending_cleanup', 'archived')
    ),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT chk_media_assets_private_documents CHECK (
        asset_scope <> 'business_document' OR delivery_type IN ('authenticated', 'private')
    )
);

CREATE TRIGGER trg_business_categories_updated_at
    BEFORE UPDATE ON public.business_categories
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_businesses_updated_at
    BEFORE UPDATE ON public.businesses
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_business_addresses_updated_at
    BEFORE UPDATE ON public.business_addresses
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_business_documents_updated_at
    BEFORE UPDATE ON public.business_documents
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_business_images_updated_at
    BEFORE UPDATE ON public.business_images
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_media_assets_updated_at
    BEFORE UPDATE ON public.media_assets
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
