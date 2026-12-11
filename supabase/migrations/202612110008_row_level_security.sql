-- ============================================================================
-- Migration 0008: Row Level Security (RLS), Column Guards & Helper Functions
-- ============================================================================

-- Trusted authorization helpers (NEVER read editable raw_user_meta_data for roles)
CREATE OR REPLACE FUNCTION public.has_role(p_user_id UUID, p_role public.app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.user_roles ur
        JOIN public.profiles p ON p.id = ur.user_id
        WHERE ur.user_id = p_user_id
          AND ur.role = p_role
          AND ur.is_active = TRUE
          AND p.deleted_at IS NULL
          AND p.account_status IN ('active', 'pending_verification')
    );
$$;

CREATE OR REPLACE FUNCTION public.is_verified_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
    SELECT public.has_role(auth.uid(), 'admin'::public.app_role)
       AND COALESCE((auth.jwt() ->> 'aal'), 'aal1') = 'aal2';
$$;

CREATE OR REPLACE FUNCTION public.owns_business(p_business_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.businesses b
        WHERE b.id = p_business_id
          AND b.owner_user_id = auth.uid()
          AND b.deleted_at IS NULL
    );
$$;

REVOKE ALL ON FUNCTION public.has_role(UUID, public.app_role) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_verified_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.owns_business(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_role(UUID, public.app_role) TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.is_verified_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.owns_business(UUID) TO authenticated;

-- Enable RLS on ALL application tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tourist_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supported_languages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_feature_flags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.states ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.districts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.taluks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.villages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.destinations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.destination_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_category_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_pricing ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_availability ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_amenities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accommodation_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tourist_guide_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cultural_activity_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.food_service_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.adventure_service_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transportation_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.handicraft_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rural_tourism_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.availability_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.review_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_destinations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Column-level privilege hardening:
-- Ordinary users must NEVER directly UPDATE account_status, email, or business verification_status.
REVOKE UPDATE ON public.profiles FROM authenticated;
GRANT UPDATE (full_name, phone, avatar_url, avatar_public_id, preferred_language)
    ON public.profiles TO authenticated;

REVOKE INSERT, UPDATE, DELETE ON public.user_roles FROM authenticated, anon;

REVOKE UPDATE ON public.businesses FROM authenticated;
GRANT UPDATE (business_name, description, contact_email, contact_phone, district_id, taluk_id, locality)
    ON public.businesses TO authenticated;

REVOKE INSERT, UPDATE, DELETE ON public.business_documents FROM authenticated, anon;
REVOKE INSERT, UPDATE, DELETE ON public.business_verifications FROM authenticated, anon;
REVOKE INSERT, UPDATE, DELETE ON public.audit_logs FROM authenticated, anon;

-- 1. Profiles, Roles, Tourist Profiles, Preferences
CREATE POLICY "profiles_select_own_or_admin" ON public.profiles
    FOR SELECT USING (auth.uid() = id OR public.is_verified_admin());

CREATE POLICY "profiles_update_own_safe" ON public.profiles
    FOR UPDATE USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

CREATE POLICY "user_roles_select_own_or_admin" ON public.user_roles
    FOR SELECT USING (auth.uid() = user_id OR public.is_verified_admin());

CREATE POLICY "tourist_profiles_select_own_or_admin" ON public.tourist_profiles
    FOR SELECT USING (auth.uid() = user_id OR public.is_verified_admin());

CREATE POLICY "tourist_profiles_insert_own" ON public.tourist_profiles
    FOR INSERT WITH CHECK (auth.uid() = user_id AND public.has_role(auth.uid(), 'tourist'));

CREATE POLICY "tourist_profiles_update_own" ON public.tourist_profiles
    FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "user_preferences_all_own" ON public.user_preferences
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- 2. Public Reference & Geographical Tables
CREATE POLICY "supported_languages_public_read" ON public.supported_languages
    FOR SELECT USING (is_active = TRUE);

CREATE POLICY "platform_flags_public_read" ON public.platform_feature_flags
    FOR SELECT USING (TRUE);

CREATE POLICY "platform_settings_public_read" ON public.platform_settings
    FOR SELECT USING (is_public = TRUE OR public.is_verified_admin());

CREATE POLICY "states_public_read" ON public.states FOR SELECT USING (is_active = TRUE);
CREATE POLICY "districts_public_read" ON public.districts FOR SELECT USING (is_active = TRUE);
CREATE POLICY "taluks_public_read" ON public.taluks FOR SELECT USING (is_active = TRUE);
CREATE POLICY "villages_public_read" ON public.villages FOR SELECT USING (is_active = TRUE);

CREATE POLICY "destinations_public_read" ON public.destinations
    FOR SELECT USING (
        (publication_status = 'published' AND deleted_at IS NULL)
        OR public.is_verified_admin()
    );

CREATE POLICY "destination_images_public_read" ON public.destination_images
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.destinations d
            WHERE d.id = destination_id
              AND d.publication_status = 'published'
              AND d.deleted_at IS NULL
        )
        OR public.is_verified_admin()
    );

-- 3. Businesses, Categories, Private Documents & Media Assets
CREATE POLICY "business_categories_public_read" ON public.business_categories
    FOR SELECT USING (is_active = TRUE);

CREATE POLICY "businesses_select_scoped" ON public.businesses
    FOR SELECT USING (
        (verification_status = 'approved' AND publication_status = 'published' AND deleted_at IS NULL)
        OR owner_user_id = auth.uid()
        OR public.is_verified_admin()
    );

CREATE POLICY "businesses_owner_insert" ON public.businesses
    FOR INSERT WITH CHECK (
        owner_user_id = auth.uid()
        AND public.has_role(auth.uid(), 'business_owner')
        AND verification_status IN ('draft', 'pending')
        AND publication_status = 'draft'
    );

CREATE POLICY "businesses_owner_update" ON public.businesses
    FOR UPDATE USING (owner_user_id = auth.uid())
    WITH CHECK (owner_user_id = auth.uid());

CREATE POLICY "business_cat_map_select" ON public.business_category_mappings
    FOR SELECT USING (
        public.owns_business(business_id)
        OR public.is_verified_admin()
        OR EXISTS (
            SELECT 1 FROM public.businesses b
            WHERE b.id = business_id
              AND b.verification_status = 'approved'
              AND b.publication_status = 'published'
        )
    );

CREATE POLICY "business_addresses_select" ON public.business_addresses
    FOR SELECT USING (
        public.owns_business(business_id)
        OR public.is_verified_admin()
        OR EXISTS (
            SELECT 1 FROM public.businesses b
            WHERE b.id = business_id
              AND b.verification_status = 'approved'
              AND b.publication_status = 'published'
        )
    );

-- Private verification documents: NEVER publicly readable
CREATE POLICY "business_documents_owner_or_admin_select" ON public.business_documents
    FOR SELECT USING (
        public.owns_business(business_id)
        OR public.is_verified_admin()
    );

CREATE POLICY "business_verifications_owner_or_admin_select" ON public.business_verifications
    FOR SELECT USING (
        public.owns_business(business_id)
        OR public.is_verified_admin()
    );

CREATE POLICY "business_images_select" ON public.business_images
    FOR SELECT USING (
        public.owns_business(business_id)
        OR public.is_verified_admin()
        OR EXISTS (
            SELECT 1 FROM public.businesses b
            WHERE b.id = business_id
              AND b.verification_status = 'approved'
              AND b.publication_status = 'published'
        )
    );

CREATE POLICY "media_assets_owner_or_admin_select" ON public.media_assets
    FOR SELECT USING (
        owner_user_id = auth.uid()
        OR (business_id IS NOT NULL AND public.owns_business(business_id))
        OR public.is_verified_admin()
    );

-- 4. Services & Category Detail Tables (only published services from approved businesses are public)
CREATE POLICY "services_select_scoped" ON public.services
    FOR SELECT USING (
        public.owns_business(business_id)
        OR public.is_verified_admin()
        OR (
            publication_status = 'published'
            AND is_active = TRUE
            AND deleted_at IS NULL
            AND EXISTS (
                SELECT 1 FROM public.businesses b
                WHERE b.id = business_id
                  AND b.verification_status = 'approved'
                  AND b.publication_status = 'published'
            )
        )
    );

CREATE POLICY "service_images_select" ON public.service_images
    FOR SELECT USING (
        public.is_verified_admin()
        OR EXISTS (
            SELECT 1 FROM public.services s
            JOIN public.businesses b ON b.id = s.business_id
            WHERE s.id = service_id
              AND (
                  b.owner_user_id = auth.uid()
                  OR (s.publication_status = 'published' AND b.verification_status = 'approved' AND b.publication_status = 'published')
              )
        )
    );

CREATE POLICY "service_pricing_select" ON public.service_pricing
    FOR SELECT USING (
        public.is_verified_admin()
        OR EXISTS (
            SELECT 1 FROM public.services s
            JOIN public.businesses b ON b.id = s.business_id
            WHERE s.id = service_id
              AND (
                  b.owner_user_id = auth.uid()
                  OR (s.publication_status = 'published' AND b.verification_status = 'approved' AND b.publication_status = 'published')
              )
        )
    );

CREATE POLICY "service_availability_select" ON public.service_availability
    FOR SELECT USING (
        public.is_verified_admin()
        OR EXISTS (
            SELECT 1 FROM public.services s
            JOIN public.businesses b ON b.id = s.business_id
            WHERE s.id = service_id
              AND (
                  b.owner_user_id = auth.uid()
                  OR (s.publication_status = 'published' AND b.verification_status = 'approved' AND b.publication_status = 'published')
              )
        )
    );

CREATE POLICY "service_amenities_select" ON public.service_amenities
    FOR SELECT USING (TRUE);

CREATE POLICY "accommodation_details_select" ON public.accommodation_details FOR SELECT USING (TRUE);
CREATE POLICY "tourist_guide_details_select" ON public.tourist_guide_details FOR SELECT USING (TRUE);
CREATE POLICY "cultural_activity_details_select" ON public.cultural_activity_details FOR SELECT USING (TRUE);
CREATE POLICY "food_service_details_select" ON public.food_service_details FOR SELECT USING (TRUE);
CREATE POLICY "adventure_service_details_select" ON public.adventure_service_details FOR SELECT USING (TRUE);
CREATE POLICY "transportation_details_select" ON public.transportation_details FOR SELECT USING (TRUE);
CREATE POLICY "handicraft_details_select" ON public.handicraft_details FOR SELECT USING (TRUE);
CREATE POLICY "rural_tourism_details_select" ON public.rural_tourism_details FOR SELECT USING (TRUE);

-- 5. Bookings, Payments, Reviews, Saved Items, Support & Audit Logs
CREATE POLICY "bookings_select_participant_or_admin" ON public.bookings
    FOR SELECT USING (
        tourist_user_id = auth.uid()
        OR public.owns_business(business_id)
        OR public.is_verified_admin()
    );

CREATE POLICY "booking_items_select_participant_or_admin" ON public.booking_items
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.bookings bk
            WHERE bk.id = booking_id
              AND (bk.tourist_user_id = auth.uid() OR public.owns_business(bk.business_id) OR public.is_verified_admin())
        )
    );

CREATE POLICY "booking_history_select_participant_or_admin" ON public.booking_status_history
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.bookings bk
            WHERE bk.id = booking_id
              AND (bk.tourist_user_id = auth.uid() OR public.owns_business(bk.business_id) OR public.is_verified_admin())
        )
    );

CREATE POLICY "availability_reservations_select_participant_or_admin" ON public.availability_reservations
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.bookings bk
            WHERE bk.id = booking_id
              AND (bk.tourist_user_id = auth.uid() OR public.owns_business(bk.business_id) OR public.is_verified_admin())
        )
    );

CREATE POLICY "payments_select_owner_or_admin" ON public.payments
    FOR SELECT USING (
        tourist_user_id = auth.uid()
        OR public.is_verified_admin()
        OR EXISTS (
            SELECT 1 FROM public.bookings bk
            WHERE bk.id = booking_id AND public.owns_business(bk.business_id)
        )
    );

CREATE POLICY "refunds_select_owner_or_admin" ON public.refunds
    FOR SELECT USING (
        public.is_verified_admin()
        OR EXISTS (
            SELECT 1 FROM public.bookings bk
            WHERE bk.id = booking_id
              AND (bk.tourist_user_id = auth.uid() OR public.owns_business(bk.business_id))
        )
    );

CREATE POLICY "booking_tickets_select_participant_or_admin" ON public.booking_tickets
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.bookings bk
            WHERE bk.id = booking_id
              AND (bk.tourist_user_id = auth.uid() OR public.owns_business(bk.business_id) OR public.is_verified_admin())
        )
    );

CREATE POLICY "reviews_public_read" ON public.reviews
    FOR SELECT USING (is_published = TRUE OR tourist_user_id = auth.uid() OR public.is_verified_admin());

CREATE POLICY "review_images_public_read" ON public.review_images
    FOR SELECT USING (
        EXISTS (SELECT 1 FROM public.reviews r WHERE r.id = review_id AND r.is_published = TRUE)
        OR public.is_verified_admin()
    );

CREATE POLICY "saved_destinations_own" ON public.saved_destinations
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "saved_services_own" ON public.saved_services
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "notifications_own_select_update" ON public.notifications
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "notifications_own_mark_read" ON public.notifications
    FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "support_tickets_own_or_admin" ON public.support_tickets
    FOR SELECT USING (auth.uid() = user_id OR public.is_verified_admin());

CREATE POLICY "support_tickets_own_insert" ON public.support_tickets
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "support_messages_own_or_admin" ON public.support_messages
    FOR SELECT USING (
        public.is_verified_admin()
        OR (
            is_internal_note = FALSE
            AND EXISTS (
                SELECT 1 FROM public.support_tickets t
                WHERE t.id = ticket_id AND t.user_id = auth.uid()
            )
        )
    );

CREATE POLICY "audit_logs_admin_read_only" ON public.audit_logs
    FOR SELECT USING (public.is_verified_admin());
