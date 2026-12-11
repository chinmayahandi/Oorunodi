-- ============================================================================
-- Migration 0007: Indexes, Data Integrity Constraints & Transactional Helpers
-- ============================================================================

-- User & Role Indexes
CREATE INDEX IF NOT EXISTS idx_profiles_account_status ON public.profiles(account_status);
CREATE INDEX IF NOT EXISTS idx_user_roles_user_active ON public.user_roles(user_id, is_active);
CREATE INDEX IF NOT EXISTS idx_user_roles_role ON public.user_roles(role) WHERE is_active = TRUE;

-- Geographical Indexes
CREATE INDEX IF NOT EXISTS idx_districts_state_id ON public.districts(state_id);
CREATE INDEX IF NOT EXISTS idx_taluks_district_id ON public.taluks(district_id);
CREATE INDEX IF NOT EXISTS idx_villages_taluk_id ON public.villages(taluk_id);
CREATE INDEX IF NOT EXISTS idx_destinations_district_pub ON public.destinations(district_id, publication_status);
CREATE INDEX IF NOT EXISTS idx_destination_images_dest ON public.destination_images(destination_id, sort_order);

-- Business & Document Indexes
CREATE INDEX IF NOT EXISTS idx_businesses_owner ON public.businesses(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_businesses_status ON public.businesses(verification_status, publication_status);
CREATE INDEX IF NOT EXISTS idx_businesses_district ON public.businesses(district_id);
CREATE INDEX IF NOT EXISTS idx_business_cat_map_business ON public.business_category_mappings(business_id);
CREATE INDEX IF NOT EXISTS idx_business_cat_map_category ON public.business_category_mappings(category_id);
CREATE INDEX IF NOT EXISTS idx_business_addresses_business ON public.business_addresses(business_id);
CREATE INDEX IF NOT EXISTS idx_business_documents_business ON public.business_documents(business_id, verification_status);
CREATE INDEX IF NOT EXISTS idx_business_images_business ON public.business_images(business_id, image_role);
CREATE INDEX IF NOT EXISTS idx_business_verifications_business ON public.business_verifications(business_id, reviewed_at DESC);
CREATE INDEX IF NOT EXISTS idx_media_assets_owner_scope ON public.media_assets(owner_user_id, asset_scope);
CREATE INDEX IF NOT EXISTS idx_media_assets_business ON public.media_assets(business_id) WHERE business_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_media_assets_reconcile ON public.media_assets(reconciliation_status) WHERE reconciliation_status = 'pending_cleanup';

-- Service Indexes
CREATE INDEX IF NOT EXISTS idx_services_business_pub ON public.services(business_id, publication_status);
CREATE INDEX IF NOT EXISTS idx_services_category_pub ON public.services(category_id, publication_status);
CREATE INDEX IF NOT EXISTS idx_service_images_service ON public.service_images(service_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_service_pricing_service ON public.service_pricing(service_id) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_service_availability_lookup ON public.service_availability(service_id, available_date);

-- Booking & Payment Indexes
CREATE INDEX IF NOT EXISTS idx_bookings_tourist ON public.bookings(tourist_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bookings_business ON public.bookings(business_id, status);
CREATE INDEX IF NOT EXISTS idx_bookings_service ON public.bookings(service_id);
CREATE INDEX IF NOT EXISTS idx_booking_items_booking ON public.booking_items(booking_id);
CREATE INDEX IF NOT EXISTS idx_booking_status_history_booking ON public.booking_status_history(booking_id, created_at);
CREATE INDEX IF NOT EXISTS idx_availability_reservations_avail ON public.availability_reservations(availability_id, hold_status);
CREATE INDEX IF NOT EXISTS idx_payments_booking ON public.payments(booking_id, status);
CREATE INDEX IF NOT EXISTS idx_refunds_payment ON public.refunds(payment_id);

-- Support, Reviews & Audit Indexes
CREATE INDEX IF NOT EXISTS idx_reviews_business_pub ON public.reviews(business_id, is_published);
CREATE INDEX IF NOT EXISTS idx_reviews_service_pub ON public.reviews(service_id, is_published);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON public.notifications(user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_tickets_user ON public.support_tickets(user_id, status);
CREATE INDEX IF NOT EXISTS idx_support_messages_ticket ON public.support_messages(ticket_id, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON public.audit_logs(actor_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_event ON public.audit_logs(event_type, created_at DESC);

-- Atomic transactional profile + preference update helper (called by authenticated user)
CREATE OR REPLACE FUNCTION public.update_own_profile_and_preferences(
    p_full_name TEXT DEFAULT NULL,
    p_phone TEXT DEFAULT NULL,
    p_preferred_language TEXT DEFAULT NULL
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_profile public.profiles;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
    END IF;

    UPDATE public.profiles
    SET
        full_name = COALESCE(NULLIF(btrim(p_full_name), ''), full_name),
        phone = CASE
            WHEN p_phone IS NULL THEN phone
            ELSE NULLIF(btrim(p_phone), '')
        END,
        preferred_language = COALESCE(
            CASE WHEN p_preferred_language IN ('en', 'kn') THEN p_preferred_language ELSE NULL END,
            preferred_language
        ),
        updated_at = timezone('utc', now())
    WHERE id = v_uid
    RETURNING * INTO v_profile;

    IF v_profile.id IS NULL THEN
        RAISE EXCEPTION 'Profile not found.' USING ERRCODE = 'P0002';
    END IF;

    IF p_preferred_language IN ('en', 'kn') THEN
        UPDATE public.user_preferences
        SET preferred_language = p_preferred_language,
            updated_at = timezone('utc', now())
        WHERE user_id = v_uid;
    END IF;

    RETURN v_profile;
END;
$$;

REVOKE ALL ON FUNCTION public.update_own_profile_and_preferences(TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_own_profile_and_preferences(TEXT, TEXT, TEXT) TO authenticated;
