-- ============================================================================
-- Migration 0005: Booking & Payment Foundation (Schema Only — Phase 3+ Engine)
-- All monetary amounts use integer minor units (paise, BIGINT) — never floats.
-- ============================================================================

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'booking_status_type') THEN
        CREATE TYPE public.booking_status_type AS ENUM (
            'draft',
            'awaiting_business_approval',
            'awaiting_payment',
            'payment_expired',
            'confirmed',
            'cancelled',
            'completed',
            'refunded'
        );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payment_status_type') THEN
        CREATE TYPE public.payment_status_type AS ENUM (
            'created',
            'authorized',
            'captured',
            'failed',
            'expired',
            'refunded',
            'partially_refunded'
        );
    END IF;
END
$$;

CREATE TABLE IF NOT EXISTS public.bookings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_ref TEXT NOT NULL UNIQUE,
    tourist_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
    service_id UUID NOT NULL REFERENCES public.services(id) ON DELETE RESTRICT,
    status public.booking_status_type NOT NULL DEFAULT 'draft',
    currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency IN ('INR')),
    subtotal_paise BIGINT NOT NULL CHECK (subtotal_paise >= 0),
    tax_paise BIGINT NOT NULL DEFAULT 0 CHECK (tax_paise >= 0),
    total_paise BIGINT NOT NULL CHECK (total_paise = subtotal_paise + tax_paise),
    category_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    service_start_date DATE,
    service_end_date DATE,
    guest_count INTEGER NOT NULL DEFAULT 1 CHECK (guest_count > 0),
    payment_expires_at TIMESTAMPTZ,
    approved_at TIMESTAMPTZ,
    cancelled_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT chk_bookings_date_range CHECK (
        service_end_date IS NULL OR service_start_date IS NULL OR service_end_date >= service_start_date
    )
);

CREATE TABLE IF NOT EXISTS public.booking_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE RESTRICT,
    pricing_id UUID REFERENCES public.service_pricing(id) ON DELETE RESTRICT,
    item_label TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_amount_paise BIGINT NOT NULL CHECK (unit_amount_paise >= 0),
    line_total_paise BIGINT NOT NULL CHECK (line_total_paise = quantity * unit_amount_paise),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.booking_status_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE RESTRICT,
    from_status public.booking_status_type,
    to_status public.booking_status_type NOT NULL,
    changed_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
    reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.availability_reservations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE RESTRICT,
    availability_id UUID NOT NULL REFERENCES public.service_availability(id) ON DELETE RESTRICT,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    hold_status TEXT NOT NULL DEFAULT 'held' CHECK (
        hold_status IN ('held', 'confirmed', 'released', 'expired')
    ),
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE RESTRICT,
    tourist_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    provider TEXT NOT NULL DEFAULT 'razorpay',
    provider_order_id TEXT UNIQUE,
    provider_payment_id TEXT UNIQUE,
    amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
    currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency IN ('INR')),
    status public.payment_status_type NOT NULL DEFAULT 'created',
    paid_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.refunds (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_id UUID NOT NULL REFERENCES public.payments(id) ON DELETE RESTRICT,
    booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE RESTRICT,
    provider_refund_id TEXT UNIQUE,
    amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
    currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency IN ('INR')),
    status TEXT NOT NULL DEFAULT 'initiated' CHECK (
        status IN ('initiated', 'processed', 'failed')
    ),
    reason TEXT,
    processed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.booking_tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID NOT NULL UNIQUE REFERENCES public.bookings(id) ON DELETE RESTRICT,
    ticket_code TEXT NOT NULL UNIQUE,
    qr_payload_hash TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'issued' CHECK (
        status IN ('issued', 'checked_in', 'cancelled', 'expired')
    ),
    issued_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE TRIGGER trg_bookings_updated_at
    BEFORE UPDATE ON public.bookings
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_availability_reservations_updated_at
    BEFORE UPDATE ON public.availability_reservations
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_payments_updated_at
    BEFORE UPDATE ON public.payments
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_refunds_updated_at
    BEFORE UPDATE ON public.refunds
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_booking_tickets_updated_at
    BEFORE UPDATE ON public.booking_tickets
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
