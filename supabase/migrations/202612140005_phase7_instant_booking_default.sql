-- ============================================================================
-- Migration 202612140005: Phase 7 Automatic Instant Booking Safeguards
-- Non-destructive additive migration preserving all existing records.
-- ============================================================================

-- Default new bookings to awaiting_payment (instant checkout hold, no manual approval)
ALTER TABLE public.bookings
    ALTER COLUMN status SET DEFAULT 'awaiting_payment';

-- Optimize business owner Booking Calendar & upcoming confirmed customer queries
CREATE INDEX IF NOT EXISTS idx_bookings_confirmed_upcoming
    ON public.bookings (business_id, service_start_date, status)
    WHERE status IN ('confirmed', 'in_progress', 'completed');
