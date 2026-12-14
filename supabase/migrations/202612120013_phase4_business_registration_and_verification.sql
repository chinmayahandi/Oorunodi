-- ============================================================================
-- Migration 0013: Phase 4 Business Registration & Administrator Verification
-- Non-destructive additive migration preserving all Phase 1-3 tables & data.
-- ============================================================================

-- 1. Extend public.businesses with ownership, contact, application status & review metadata
ALTER TABLE public.businesses
    ADD COLUMN IF NOT EXISTS ownership_type TEXT CHECK (
        ownership_type IS NULL OR ownership_type IN (
            'sole_proprietorship',
            'partnership',
            'llp',
            'private_limited',
            'cooperative',
            'trust_ngo',
            'individual_operator'
        )
    ),
    ADD COLUMN IF NOT EXISTS alternate_phone TEXT CHECK (
        alternate_phone IS NULL OR alternate_phone ~ '^\+?[0-9]{10,15}$'
    ),
    ADD COLUMN IF NOT EXISTS website_url TEXT,
    ADD COLUMN IF NOT EXISTS application_status TEXT NOT NULL DEFAULT 'draft' CHECK (
        application_status IN (
            'draft',
            'submitted',
            'under_review',
            'correction_required',
            'approved',
            'rejected',
            'suspended'
        )
    ),
    ADD COLUMN IF NOT EXISTS current_version INTEGER NOT NULL DEFAULT 1 CHECK (current_version >= 1),
    ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS under_review_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS last_decision_reason TEXT,
    ADD COLUMN IF NOT EXISTS last_reviewed_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS last_reviewed_at TIMESTAMPTZ;

UPDATE public.businesses
SET application_status = CASE verification_status::text
    WHEN 'pending' THEN 'submitted'
    WHEN 'approved' THEN 'approved'
    WHEN 'rejected' THEN 'rejected'
    WHEN 'suspended' THEN 'suspended'
    ELSE 'draft'
END
WHERE application_status = 'draft' AND verification_status::text <> 'draft';

-- Protect sensitive status and reference fields from direct Supabase client mutation
REVOKE INSERT, UPDATE, DELETE ON public.businesses FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.protect_business_sensitive_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF auth.role() IN ('anon', 'authenticated') AND NOT public.is_verified_admin() THEN
        IF NEW.registration_ref IS DISTINCT FROM OLD.registration_ref
           OR NEW.verification_status IS DISTINCT FROM OLD.verification_status
           OR NEW.publication_status IS DISTINCT FROM OLD.publication_status
           OR NEW.application_status IS DISTINCT FROM OLD.application_status
           OR NEW.onboarding_completed IS DISTINCT FROM OLD.onboarding_completed
           OR NEW.last_reviewed_by IS DISTINCT FROM OLD.last_reviewed_by
           OR NEW.last_reviewed_at IS DISTINCT FROM OLD.last_reviewed_at
           OR NEW.last_decision_reason IS DISTINCT FROM OLD.last_decision_reason THEN
            RAISE EXCEPTION 'Direct modification of protected business verification fields is forbidden.';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_businesses_protect_sensitive_fields ON public.businesses;
CREATE TRIGGER trg_businesses_protect_sensitive_fields
    BEFORE UPDATE ON public.businesses
    FOR EACH ROW EXECUTE FUNCTION public.protect_business_sensitive_fields();

-- 2. Transaction-Safe Permanent Business Reference Generator (ON-KA-YYYY-NNNNNN)
CREATE TABLE IF NOT EXISTS public.business_reference_counters (
    ref_year INTEGER PRIMARY KEY CHECK (ref_year BETWEEN 2024 AND 2100),
    last_seq BIGINT NOT NULL DEFAULT 0 CHECK (last_seq >= 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

ALTER TABLE public.business_reference_counters ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_reference_counters FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.next_business_registration_ref(
    target_year INTEGER DEFAULT EXTRACT(YEAR FROM timezone('utc', now()))::INTEGER
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_year INTEGER := COALESCE(target_year, EXTRACT(YEAR FROM timezone('utc', now()))::INTEGER);
    v_existing_max BIGINT := 0;
    v_seq BIGINT;
BEGIN
    SELECT COALESCE(
        MAX((regexp_match(registration_ref, '^ON-KA-' || v_year::TEXT || '-([0-9]+)$'))[1]::BIGINT),
        0
    )
    INTO v_existing_max
    FROM public.businesses
    WHERE registration_ref LIKE ('ON-KA-' || v_year::TEXT || '-%');

    INSERT INTO public.business_reference_counters (ref_year, last_seq)
    VALUES (v_year, v_existing_max + 1)
    ON CONFLICT (ref_year) DO UPDATE
    SET last_seq = GREATEST(public.business_reference_counters.last_seq, v_existing_max) + 1,
        updated_at = timezone('utc', now())
    RETURNING last_seq INTO v_seq;

    RETURN 'ON-KA-' || v_year::TEXT || '-' || LPAD(v_seq::TEXT, 6, '0');
END;
$$;

-- 3. Extend Business Category Mappings (Independent Per-Category Verification Status)
ALTER TABLE public.business_category_mappings
    ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'draft' CHECK (
        verification_status IN (
            'draft',
            'submitted',
            'under_review',
            'correction_required',
            'approved',
            'rejected',
            'suspended'
        )
    ),
    ADD COLUMN IF NOT EXISTS reviewed_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS decision_reason TEXT,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now());

DROP TRIGGER IF EXISTS trg_business_cat_map_updated_at ON public.business_category_mappings;
CREATE TRIGGER trg_business_cat_map_updated_at
    BEFORE UPDATE ON public.business_category_mappings
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Dynamic Category-Specific Details Table
CREATE TABLE IF NOT EXISTS public.business_category_details (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
    category_id UUID NOT NULL REFERENCES public.business_categories(id) ON DELETE RESTRICT,
    category_slug TEXT NOT NULL,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_business_category_details UNIQUE (business_id, category_id)
);

DROP TRIGGER IF EXISTS trg_business_category_details_updated_at ON public.business_category_details;
CREATE TRIGGER trg_business_category_details_updated_at
    BEFORE UPDATE ON public.business_category_details
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.business_category_details ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE ON public.business_category_details FROM anon, authenticated;

DROP POLICY IF EXISTS "business_category_details_select" ON public.business_category_details;
CREATE POLICY "business_category_details_select" ON public.business_category_details
    FOR SELECT USING (
        public.owns_business(business_id)
        OR public.is_verified_admin()
        OR EXISTS (
            SELECT 1
            FROM public.businesses b
            JOIN public.business_category_mappings bcm
              ON bcm.business_id = b.id AND bcm.category_id = business_category_details.category_id
            WHERE b.id = business_category_details.business_id
              AND b.verification_status = 'approved'
              AND b.publication_status = 'published'
              AND b.deleted_at IS NULL
              AND bcm.verification_status = 'approved'
        )
    );

-- 5. Business Applications & Immutable Application Versions
CREATE TABLE IF NOT EXISTS public.business_applications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL UNIQUE REFERENCES public.businesses(id) ON DELETE RESTRICT,
    owner_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    application_status TEXT NOT NULL DEFAULT 'draft' CHECK (
        application_status IN (
            'draft',
            'submitted',
            'under_review',
            'correction_required',
            'approved',
            'rejected',
            'suspended'
        )
    ),
    current_version_number INTEGER NOT NULL DEFAULT 1 CHECK (current_version_number >= 1),
    submitted_at TIMESTAMPTZ,
    under_review_at TIMESTAMPTZ,
    reviewed_at TIMESTAMPTZ,
    reviewed_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
    decision_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.business_application_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    application_id UUID NOT NULL REFERENCES public.business_applications(id) ON DELETE RESTRICT,
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
    version_number INTEGER NOT NULL CHECK (version_number >= 1),
    submitted_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    application_status TEXT NOT NULL CHECK (
        application_status IN (
            'draft',
            'submitted',
            'under_review',
            'correction_required',
            'approved',
            'rejected',
            'suspended'
        )
    ),
    snapshot_data JSONB NOT NULL DEFAULT '{}'::jsonb,
    submission_notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_business_app_version UNIQUE (application_id, version_number)
);

CREATE TABLE IF NOT EXISTS public.business_admin_notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
    application_id UUID REFERENCES public.business_applications(id) ON DELETE RESTRICT,
    author_admin_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    note TEXT NOT NULL CHECK (char_length(btrim(note)) >= 1),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

DROP TRIGGER IF EXISTS trg_business_applications_updated_at ON public.business_applications;
CREATE TRIGGER trg_business_applications_updated_at
    BEFORE UPDATE ON public.business_applications
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.business_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_application_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_admin_notes ENABLE ROW LEVEL SECURITY;

REVOKE INSERT, UPDATE, DELETE ON public.business_applications FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.business_application_versions FROM anon, authenticated;
REVOKE ALL ON public.business_admin_notes FROM anon, authenticated;

DROP POLICY IF EXISTS "business_applications_owner_or_admin_select" ON public.business_applications;
CREATE POLICY "business_applications_owner_or_admin_select" ON public.business_applications
    FOR SELECT USING (
        owner_user_id = auth.uid()
        OR public.owns_business(business_id)
        OR public.is_verified_admin()
    );

DROP POLICY IF EXISTS "business_app_versions_owner_or_admin_select" ON public.business_application_versions;
CREATE POLICY "business_app_versions_owner_or_admin_select" ON public.business_application_versions
    FOR SELECT USING (
        public.owns_business(business_id)
        OR public.is_verified_admin()
    );

DROP POLICY IF EXISTS "business_admin_notes_admin_only" ON public.business_admin_notes;
CREATE POLICY "business_admin_notes_admin_only" ON public.business_admin_notes
    FOR SELECT USING (public.is_verified_admin());

-- 6. Extend Business Documents & Verification History & Configurable Document Requirements
ALTER TABLE public.business_documents
    DROP CONSTRAINT IF EXISTS business_documents_document_type_check;

ALTER TABLE public.business_documents
    ADD CONSTRAINT business_documents_document_type_check CHECK (
        document_type IN (
            'registration',
            'identity',
            'licence',
            'tax_registration',
            'permit',
            'safety_certificate',
            'other'
        )
    ),
    ADD COLUMN IF NOT EXISTS category_id UUID REFERENCES public.business_categories(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS media_asset_id UUID REFERENCES public.media_assets(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS document_label TEXT,
    ADD COLUMN IF NOT EXISTS version_number INTEGER NOT NULL DEFAULT 1 CHECK (version_number >= 1),
    ADD COLUMN IF NOT EXISTS superseded_by UUID REFERENCES public.business_documents(id) ON DELETE RESTRICT;

ALTER TABLE public.business_verifications
    ADD COLUMN IF NOT EXISTS previous_app_status TEXT,
    ADD COLUMN IF NOT EXISTS new_app_status TEXT,
    ADD COLUMN IF NOT EXISTS decision_action TEXT CHECK (
        decision_action IS NULL OR decision_action IN (
            'submit',
            'resubmit',
            'start_review',
            'request_correction',
            'approve',
            'reject',
            'suspend',
            'reinstate',
            'category_decision',
            'document_decision'
        )
    ),
    ADD COLUMN IF NOT EXISTS application_version INTEGER,
    ADD COLUMN IF NOT EXISTS category_id UUID REFERENCES public.business_categories(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS document_id UUID REFERENCES public.business_documents(id) ON DELETE RESTRICT;

CREATE TABLE IF NOT EXISTS public.category_document_requirements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id UUID NOT NULL REFERENCES public.business_categories(id) ON DELETE RESTRICT,
    category_slug TEXT NOT NULL,
    requirement_key TEXT NOT NULL,
    document_type TEXT NOT NULL CHECK (
        document_type IN (
            'registration',
            'identity',
            'licence',
            'tax_registration',
            'permit',
            'safety_certificate',
            'other'
        )
    ),
    label TEXT NOT NULL,
    description TEXT NOT NULL,
    is_required BOOLEAN NOT NULL DEFAULT FALSE,
    display_order SMALLINT NOT NULL DEFAULT 1 CHECK (display_order >= 1),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_category_doc_requirement UNIQUE (category_id, requirement_key)
);

DROP TRIGGER IF EXISTS trg_cat_doc_req_updated_at ON public.category_document_requirements;
CREATE TRIGGER trg_cat_doc_req_updated_at
    BEFORE UPDATE ON public.category_document_requirements
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.category_document_requirements ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE ON public.category_document_requirements FROM anon, authenticated;

DROP POLICY IF EXISTS "category_doc_req_public_read" ON public.category_document_requirements;
CREATE POLICY "category_doc_req_public_read" ON public.category_document_requirements
    FOR SELECT USING (is_active = TRUE);

-- Seed configurable document requirements aligned cleanly to each of the 8 categories
WITH reqs(slug, req_key, doc_type, label, description, is_required, disp_order) AS (
    VALUES
        ('accommodation', 'identity_proof', 'identity', 'Authorized Owner / Operator Identity Proof', 'Government-issued photo ID of the primary owner or authorized manager.', TRUE, 1),
        ('accommodation', 'property_registration', 'registration', 'Business / Homestay / Property Registration', 'Local Panchayat/Municipal trade licence, Karnataka homestay registration, or property authorization (where applicable).', TRUE, 2),
        ('accommodation', 'safety_or_tax', 'tax_registration', 'GST / Supporting Safety Document', 'Optional GST registration or fire/building safety compliance document.', FALSE, 3),

        ('tourist-guides', 'identity_proof', 'identity', 'Guide Identity Proof', 'Government-issued photo ID of the applicant tourist guide.', TRUE, 1),
        ('tourist-guides', 'guide_credential', 'licence', 'Guide Credential / Authorization', 'State, district, ASI, or local tourism guide authorization/credential where applicable.', TRUE, 2),

        ('cultural-activities', 'identity_proof', 'identity', 'Organizer Identity Proof', 'Government-issued photo ID of the lead organizer or coordinator.', TRUE, 1),
        ('cultural-activities', 'organization_reg', 'registration', 'Organization / Venue Authorization', 'Trust, society, cultural troupe, or venue authorization document.', TRUE, 2),

        ('local-food', 'identity_proof', 'identity', 'Owner Identity Proof', 'Government-issued photo ID of the food business owner.', TRUE, 1),
        ('local-food', 'food_licence', 'licence', 'FSSAI / Food Safety Licence', 'Applicable FSSAI registration or food safety licence for food preparation and dining.', TRUE, 2),
        ('local-food', 'trade_reg', 'registration', 'Local Trade Registration', 'Optional municipal or Panchayat business registration.', FALSE, 3),

        ('adventure-tourism', 'identity_proof', 'identity', 'Operator Identity Proof', 'Government-issued photo ID of the lead adventure operator.', TRUE, 1),
        ('adventure-tourism', 'activity_permit', 'permit', 'Activity Permit / Safety Certification', 'Applicable local forest/water/adventure permit or safety instructor credential.', TRUE, 2),
        ('adventure-tourism', 'safety_arrangement', 'safety_certificate', 'Safety & First-Aid Documentation', 'Optional equipment inspection or safety protocol confirmation.', FALSE, 3),

        ('transportation', 'identity_proof', 'identity', 'Operator / Owner Identity Proof', 'Government-issued photo ID of the fleet owner or operator.', TRUE, 1),
        ('transportation', 'transport_permit', 'permit', 'Commercial Transport / Tourist Permit', 'Applicable commercial vehicle permit, yellow-board authorization, or driver badge.', TRUE, 2),
        ('transportation', 'fleet_reg', 'registration', 'Vehicle Registration / Insurance Proof', 'Optional RC / commercial insurance summary.', FALSE, 3),

        ('handicrafts', 'identity_proof', 'identity', 'Artisan / Workshop Owner Identity Proof', 'Government-issued photo ID of the artisan or workshop representative.', TRUE, 1),
        ('handicrafts', 'artisan_reg', 'registration', 'Workshop / Artisan Registration', 'Artisan identity card, cooperative membership, or workshop registration where applicable.', TRUE, 2),

        ('rural-tourism', 'identity_proof', 'identity', 'Host / Farm Owner Identity Proof', 'Government-issued photo ID of the rural experience host or estate representative.', TRUE, 1),
        ('rural-tourism', 'rural_authorization', 'registration', 'Farm / Estate / Local Body Authorization', 'Estate, farm, or local Panchayat permission document where applicable.', TRUE, 2)
)
INSERT INTO public.category_document_requirements (
    category_id, category_slug, requirement_key, document_type, label, description, is_required, display_order, is_active
)
SELECT
    bc.id, r.slug, r.req_key, r.doc_type, r.label, r.description, r.is_required, r.disp_order, TRUE
FROM reqs r
JOIN public.business_categories bc ON bc.slug = r.slug
ON CONFLICT (category_id, requirement_key) DO UPDATE SET
    document_type = EXCLUDED.document_type,
    label = EXCLUDED.label,
    description = EXCLUDED.description,
    is_required = EXCLUDED.is_required,
    display_order = EXCLUDED.display_order,
    is_active = TRUE;

-- 7. Tighten direct client mutation privileges on related verification/status tables
REVOKE INSERT, UPDATE, DELETE ON public.business_category_mappings FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.business_addresses FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.business_documents FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.business_images FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.business_verifications FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.notifications FROM anon, authenticated;

-- 8. Phase 4 Operational Indexes
CREATE INDEX IF NOT EXISTS idx_businesses_owner_app_status
    ON public.businesses (owner_user_id, application_status, created_at DESC)
    WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_businesses_app_status_created
    ON public.businesses (application_status, created_at DESC)
    WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_business_app_versions_biz
    ON public.business_application_versions (business_id, version_number DESC);
CREATE INDEX IF NOT EXISTS idx_business_docs_biz_active
    ON public.business_documents (business_id, verification_status, uploaded_at DESC)
    WHERE is_archived = FALSE;
CREATE INDEX IF NOT EXISTS idx_business_cat_map_status
    ON public.business_category_mappings (business_id, verification_status);
CREATE INDEX IF NOT EXISTS idx_notifications_user_read_created
    ON public.notifications (user_id, is_read, created_at DESC);

-- Enable Phase 4 workflow flag cleanly
UPDATE public.platform_feature_flags
SET is_enabled = TRUE
WHERE feature_key = 'business_onboarding_workflow';
