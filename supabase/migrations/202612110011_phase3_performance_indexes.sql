-- ============================================================================
-- Migration 0011: Phase 3 Performance Partial & Composite Indexes
-- Backward-compatible additive migration preserving all RLS policies and data.
-- ============================================================================

-- Hot path: published destinations filtered by district & featured flag
CREATE INDEX IF NOT EXISTS idx_destinations_pub_district_featured
    ON public.destinations(district_id, is_featured DESC, name)
    WHERE publication_status = 'published' AND deleted_at IS NULL;

-- Hot path: strictly approved & published public businesses by district
CREATE INDEX IF NOT EXISTS idx_businesses_public_approved
    ON public.businesses(district_id, business_name)
    WHERE verification_status = 'approved'
      AND publication_status = 'published'
      AND deleted_at IS NULL;

-- Hot path: active published services grouped by category & business
CREATE INDEX IF NOT EXISTS idx_services_public_active_category
    ON public.services(category_id, business_id, title)
    WHERE publication_status = 'published'
      AND is_active = TRUE
      AND deleted_at IS NULL;

-- Hot path: active districts ordered by featured & name
CREATE INDEX IF NOT EXISTS idx_districts_active_featured_name
    ON public.districts(is_featured DESC, name)
    WHERE is_active = TRUE;

-- Hot path: primary business address coordinates for interactive map markers
CREATE INDEX IF NOT EXISTS idx_business_addresses_primary
    ON public.business_addresses(business_id)
    WHERE is_primary = TRUE;
