-- ============================================================================
-- Migration 202612140004: Phase 7 Booking, Cashfree Payments, Commission,
-- Simulated Settlements, Financial Ledger & QR Verification
-- Non-destructive additive migration. All monetary amounts use BIGINT paise.
-- ============================================================================

-- 1. Extend booking & payment enum states safely
ALTER TYPE public.booking_status_type ADD VALUE IF NOT EXISTS 'rejected';
ALTER TYPE public.booking_status_type ADD VALUE IF NOT EXISTS 'in_progress';
ALTER TYPE public.booking_status_type ADD VALUE IF NOT EXISTS 'expired';
ALTER TYPE public.payment_status_type ADD VALUE IF NOT EXISTS 'pending';

-- 2. Transaction-safe reference counters (ON-BK-YYYY-NNNNNN & ON-ST-YYYY-NNNNNN)
CREATE TABLE IF NOT EXISTS public.booking_reference_counters (
    ref_year INTEGER PRIMARY KEY CHECK (ref_year BETWEEN 2024 AND 2100),
    last_seq BIGINT NOT NULL DEFAULT 0 CHECK (last_seq >= 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

ALTER TABLE public.booking_reference_counters ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.booking_reference_counters FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.settlement_reference_counters (
    ref_year INTEGER PRIMARY KEY CHECK (ref_year BETWEEN 2024 AND 2100),
    last_seq BIGINT NOT NULL DEFAULT 0 CHECK (last_seq >= 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

ALTER TABLE public.settlement_reference_counters ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.settlement_reference_counters FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.next_booking_ref(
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
        MAX((regexp_match(booking_ref, '^ON-BK-' || v_year::TEXT || '-([0-9]+)$'))[1]::BIGINT),
        0
    )
    INTO v_existing_max
    FROM public.bookings
    WHERE booking_ref LIKE ('ON-BK-' || v_year::TEXT || '-%');

    INSERT INTO public.booking_reference_counters (ref_year, last_seq)
    VALUES (v_year, v_existing_max + 1)
    ON CONFLICT (ref_year) DO UPDATE
    SET last_seq = GREATEST(public.booking_reference_counters.last_seq, v_existing_max) + 1,
        updated_at = timezone('utc', now())
    RETURNING last_seq INTO v_seq;

    RETURN 'ON-BK-' || v_year::TEXT || '-' || LPAD(v_seq::TEXT, 6, '0');
END;
$$;

CREATE OR REPLACE FUNCTION public.next_settlement_ref(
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
        MAX((regexp_match(settlement_ref, '^ON-ST-' || v_year::TEXT || '-([0-9]+)$'))[1]::BIGINT),
        0
    )
    INTO v_existing_max
    FROM public.simulated_settlements
    WHERE settlement_ref LIKE ('ON-ST-' || v_year::TEXT || '-%');

    INSERT INTO public.settlement_reference_counters (ref_year, last_seq)
    VALUES (v_year, v_existing_max + 1)
    ON CONFLICT (ref_year) DO UPDATE
    SET last_seq = GREATEST(public.settlement_reference_counters.last_seq, v_existing_max) + 1,
        updated_at = timezone('utc', now())
    RETURNING last_seq INTO v_seq;

    RETURN 'ON-ST-' || v_year::TEXT || '-' || LPAD(v_seq::TEXT, 6, '0');
END;
$$;

-- 3. Extend bookings, availability_reservations, payments, refunds, booking_tickets
ALTER TABLE public.bookings
    ADD COLUMN IF NOT EXISTS category_slug TEXT,
    ADD COLUMN IF NOT EXISTS pricing_id UUID REFERENCES public.service_pricing(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
    ADD COLUMN IF NOT EXISTS service_time_slot TEXT,
    ADD COLUMN IF NOT EXISTS discount_paise BIGINT NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),
    ADD COLUMN IF NOT EXISTS gateway_fee_paise BIGINT NOT NULL DEFAULT 0 CHECK (gateway_fee_paise >= 0),
    ADD COLUMN IF NOT EXISTS platform_commission_bps INTEGER NOT NULL DEFAULT 1000 CHECK (platform_commission_bps BETWEEN 0 AND 10000),
    ADD COLUMN IF NOT EXISTS platform_commission_paise BIGINT NOT NULL DEFAULT 0 CHECK (platform_commission_paise >= 0),
    ADD COLUMN IF NOT EXISTS business_earnings_paise BIGINT NOT NULL DEFAULT 0 CHECK (business_earnings_paise >= 0),
    ADD COLUMN IF NOT EXISTS commission_source TEXT NOT NULL DEFAULT 'global' CHECK (commission_source IN ('global', 'category', 'business')),
    ADD COLUMN IF NOT EXISTS cancellation_policy_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS rejection_reason TEXT,
    ADD COLUMN IF NOT EXISTS cancellation_reason TEXT,
    ADD COLUMN IF NOT EXISTS cancelled_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS expired_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS payment_status_snapshot TEXT NOT NULL DEFAULT 'unpaid',
    ADD COLUMN IF NOT EXISTS refund_status_snapshot TEXT NOT NULL DEFAULT 'none',
    ADD COLUMN IF NOT EXISTS settlement_status_snapshot TEXT NOT NULL DEFAULT 'not_eligible',
    ADD COLUMN IF NOT EXISTS is_test_mode BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS idempotency_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_bookings_tourist_idempotency
    ON public.bookings (tourist_user_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;

REVOKE INSERT, UPDATE, DELETE ON public.bookings FROM anon, authenticated;

ALTER TABLE public.availability_reservations
    ADD COLUMN IF NOT EXISTS service_id UUID REFERENCES public.services(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS reservation_date DATE,
    ADD COLUMN IF NOT EXISTS time_slot TEXT,
    ADD COLUMN IF NOT EXISTS released_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS release_reason TEXT;

REVOKE INSERT, UPDATE, DELETE ON public.availability_reservations FROM anon, authenticated;

ALTER TABLE public.payments
    ALTER COLUMN provider SET DEFAULT 'cashfree';

ALTER TABLE public.payments
    ADD COLUMN IF NOT EXISTS payment_session_id TEXT,
    ADD COLUMN IF NOT EXISTS payment_method TEXT,
    ADD COLUMN IF NOT EXISTS gateway_response JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS is_test_mode BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS failure_reason TEXT,
    ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;

REVOKE INSERT, UPDATE, DELETE ON public.payments FROM anon, authenticated;

ALTER TABLE public.refunds
    ADD COLUMN IF NOT EXISTS initiated_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS is_test_mode BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS gateway_response JSONB NOT NULL DEFAULT '{}'::jsonb;

REVOKE INSERT, UPDATE, DELETE ON public.refunds FROM anon, authenticated;

ALTER TABLE public.booking_tickets
    ADD COLUMN IF NOT EXISTS verification_token TEXT UNIQUE,
    ADD COLUMN IF NOT EXISTS verified_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS verification_mode TEXT CHECK (
        verification_mode IS NULL OR verification_mode IN ('qr_scan', 'manual_ref')
    ),
    ADD COLUMN IF NOT EXISTS is_test_mode BOOLEAN NOT NULL DEFAULT TRUE;

REVOKE INSERT, UPDATE, DELETE ON public.booking_tickets FROM anon, authenticated;

-- 4. Payment Attempts & Webhook Events
CREATE TABLE IF NOT EXISTS public.payment_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE RESTRICT,
    payment_id UUID NOT NULL REFERENCES public.payments(id) ON DELETE RESTRICT,
    attempt_number INTEGER NOT NULL DEFAULT 1 CHECK (attempt_number >= 1),
    provider TEXT NOT NULL DEFAULT 'cashfree',
    provider_order_id TEXT NOT NULL UNIQUE,
    payment_session_id TEXT,
    amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
    currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency IN ('INR')),
    status TEXT NOT NULL DEFAULT 'created' CHECK (
        status IN ('created', 'pending', 'captured', 'failed', 'cancelled', 'expired')
    ),
    gateway_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    error_message TEXT,
    is_test_mode BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

DROP TRIGGER IF EXISTS trg_payment_attempts_updated_at ON public.payment_attempts;
CREATE TRIGGER trg_payment_attempts_updated_at
    BEFORE UPDATE ON public.payment_attempts
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.payment_attempts ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE ON public.payment_attempts FROM anon, authenticated;

DROP POLICY IF EXISTS "payment_attempts_select_participant_or_admin" ON public.payment_attempts;
CREATE POLICY "payment_attempts_select_participant_or_admin" ON public.payment_attempts
    FOR SELECT USING (
        public.is_verified_admin()
        OR EXISTS (
            SELECT 1 FROM public.bookings bk
            WHERE bk.id = booking_id
              AND (bk.tourist_user_id = auth.uid() OR public.owns_business(bk.business_id))
        )
    );

CREATE TABLE IF NOT EXISTS public.payment_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider TEXT NOT NULL DEFAULT 'cashfree',
    event_id TEXT NOT NULL UNIQUE,
    event_type TEXT NOT NULL,
    provider_order_id TEXT,
    signature_verified BOOLEAN NOT NULL DEFAULT FALSE,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    processing_status TEXT NOT NULL DEFAULT 'received' CHECK (
        processing_status IN ('received', 'processed', 'ignored', 'failed')
    ),
    processed_at TIMESTAMPTZ,
    error_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

ALTER TABLE public.payment_events ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE ON public.payment_events FROM anon, authenticated;

DROP POLICY IF EXISTS "payment_events_admin_select" ON public.payment_events;
CREATE POLICY "payment_events_admin_select" ON public.payment_events
    FOR SELECT USING (public.is_verified_admin());

-- 5. Commission Settings & Immutable Commission Records (Business > Category > Global)
CREATE TABLE IF NOT EXISTS public.commission_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scope_type TEXT NOT NULL CHECK (scope_type IN ('global', 'category', 'business')),
    category_id UUID REFERENCES public.business_categories(id) ON DELETE RESTRICT,
    business_id UUID REFERENCES public.businesses(id) ON DELETE RESTRICT,
    commission_bps INTEGER NOT NULL CHECK (commission_bps BETWEEN 0 AND 10000),
    updated_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
    notes TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT chk_commission_scope_target CHECK (
        (scope_type = 'global' AND category_id IS NULL AND business_id IS NULL)
        OR (scope_type = 'category' AND category_id IS NOT NULL AND business_id IS NULL)
        OR (scope_type = 'business' AND business_id IS NOT NULL AND category_id IS NULL)
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_commission_settings_global_active
    ON public.commission_settings (scope_type)
    WHERE scope_type = 'global' AND is_active = TRUE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_commission_settings_category_active
    ON public.commission_settings (category_id)
    WHERE scope_type = 'category' AND is_active = TRUE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_commission_settings_business_active
    ON public.commission_settings (business_id)
    WHERE scope_type = 'business' AND is_active = TRUE;

DROP TRIGGER IF EXISTS trg_commission_settings_updated_at ON public.commission_settings;
CREATE TRIGGER trg_commission_settings_updated_at
    BEFORE UPDATE ON public.commission_settings
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.commission_settings ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE ON public.commission_settings FROM anon, authenticated;

DROP POLICY IF EXISTS "commission_settings_admin_select" ON public.commission_settings;
CREATE POLICY "commission_settings_admin_select" ON public.commission_settings
    FOR SELECT USING (public.is_verified_admin());

INSERT INTO public.commission_settings (scope_type, commission_bps, notes, is_active)
SELECT 'global', 1000, 'Default OoruNodi 10% platform commission', TRUE
WHERE NOT EXISTS (
    SELECT 1 FROM public.commission_settings WHERE scope_type = 'global' AND is_active = TRUE
);

CREATE TABLE IF NOT EXISTS public.commission_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID NOT NULL UNIQUE REFERENCES public.bookings(id) ON DELETE RESTRICT,
    payment_id UUID REFERENCES public.payments(id) ON DELETE RESTRICT,
    scope_type TEXT NOT NULL CHECK (scope_type IN ('global', 'category', 'business')),
    commission_bps INTEGER NOT NULL CHECK (commission_bps BETWEEN 0 AND 10000),
    gross_amount_paise BIGINT NOT NULL CHECK (gross_amount_paise >= 0),
    discount_paise BIGINT NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),
    net_taxable_paise BIGINT NOT NULL CHECK (net_taxable_paise >= 0),
    platform_commission_paise BIGINT NOT NULL CHECK (platform_commission_paise >= 0),
    business_earnings_paise BIGINT NOT NULL CHECK (business_earnings_paise >= 0),
    is_reversed BOOLEAN NOT NULL DEFAULT FALSE,
    reversed_paise BIGINT NOT NULL DEFAULT 0 CHECK (reversed_paise >= 0),
    is_test_mode BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

DROP TRIGGER IF EXISTS trg_commission_records_updated_at ON public.commission_records;
CREATE TRIGGER trg_commission_records_updated_at
    BEFORE UPDATE ON public.commission_records
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.commission_records ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE ON public.commission_records FROM anon, authenticated;

DROP POLICY IF EXISTS "commission_records_owner_or_admin" ON public.commission_records;
CREATE POLICY "commission_records_owner_or_admin" ON public.commission_records
    FOR SELECT USING (
        public.is_verified_admin()
        OR EXISTS (
            SELECT 1 FROM public.bookings bk
            WHERE bk.id = booking_id AND public.owns_business(bk.business_id)
        )
    );

-- 6. Simulated Settlements Ledger
CREATE TABLE IF NOT EXISTS public.simulated_settlements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    settlement_ref TEXT NOT NULL UNIQUE,
    booking_id UUID NOT NULL UNIQUE REFERENCES public.bookings(id) ON DELETE RESTRICT,
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
    gross_booking_paise BIGINT NOT NULL CHECK (gross_booking_paise >= 0),
    commission_paise BIGINT NOT NULL CHECK (commission_paise >= 0),
    refund_adjustment_paise BIGINT NOT NULL DEFAULT 0 CHECK (refund_adjustment_paise >= 0),
    net_settlement_paise BIGINT NOT NULL CHECK (net_settlement_paise >= 0),
    status TEXT NOT NULL DEFAULT 'on_hold' CHECK (
        status IN ('pending', 'on_hold', 'eligible', 'simulated_completed', 'reversed')
    ),
    provider_mode TEXT NOT NULL DEFAULT 'simulated' CHECK (provider_mode IN ('simulated', 'cashfree_easy_split')),
    eligibility_reason TEXT,
    eligible_at TIMESTAMPTZ,
    settled_at TIMESTAMPTZ,
    settled_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
    notes TEXT,
    is_test_mode BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

DROP TRIGGER IF EXISTS trg_simulated_settlements_updated_at ON public.simulated_settlements;
CREATE TRIGGER trg_simulated_settlements_updated_at
    BEFORE UPDATE ON public.simulated_settlements
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.simulated_settlements ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE ON public.simulated_settlements FROM anon, authenticated;

DROP POLICY IF EXISTS "simulated_settlements_owner_or_admin" ON public.simulated_settlements;
CREATE POLICY "simulated_settlements_owner_or_admin" ON public.simulated_settlements
    FOR SELECT USING (
        public.is_verified_admin() OR public.owns_business(business_id)
    );

-- 7. Append-Only Financial Ledger
CREATE TABLE IF NOT EXISTS public.financial_ledger (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE RESTRICT,
    payment_id UUID REFERENCES public.payments(id) ON DELETE RESTRICT,
    refund_id UUID REFERENCES public.refunds(id) ON DELETE RESTRICT,
    settlement_id UUID REFERENCES public.simulated_settlements(id) ON DELETE RESTRICT,
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
    entry_type TEXT NOT NULL CHECK (
        entry_type IN (
            'payment_captured',
            'platform_commission',
            'business_earning',
            'refund_debit',
            'commission_reversal',
            'settlement_hold',
            'settlement_released',
            'simulated_payout',
            'adjustment'
        )
    ),
    direction TEXT NOT NULL CHECK (direction IN ('credit', 'debit')),
    amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
    currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency IN ('INR')),
    description TEXT NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_test_mode BOOLEAN NOT NULL DEFAULT TRUE,
    created_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

ALTER TABLE public.financial_ledger ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE ON public.financial_ledger FROM anon, authenticated;

DROP POLICY IF EXISTS "financial_ledger_owner_or_admin" ON public.financial_ledger;
CREATE POLICY "financial_ledger_owner_or_admin" ON public.financial_ledger
    FOR SELECT USING (
        public.is_verified_admin() OR public.owns_business(business_id)
    );

-- 8. Financial Audit Logs
CREATE TABLE IF NOT EXISTS public.financial_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_user_id UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
    actor_role TEXT,
    action TEXT NOT NULL,
    resource_type TEXT NOT NULL,
    resource_id TEXT,
    booking_id UUID REFERENCES public.bookings(id) ON DELETE RESTRICT,
    amount_paise BIGINT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    request_id TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

ALTER TABLE public.financial_audit_logs ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE ON public.financial_audit_logs FROM anon, authenticated;

DROP POLICY IF EXISTS "financial_audit_logs_admin_only" ON public.financial_audit_logs;
CREATE POLICY "financial_audit_logs_admin_only" ON public.financial_audit_logs
    FOR SELECT USING (public.is_verified_admin());

-- 9. Atomic Inventory Reservation & Release Functions
CREATE OR REPLACE FUNCTION public.reserve_booking_dates(
    p_booking_id UUID,
    p_service_id UUID,
    p_dates DATE[],
    p_quantity INTEGER,
    p_expires_at TIMESTAMPTZ,
    p_time_slot TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_default_cap INTEGER := 1;
    v_temp_unavail BOOLEAN := FALSE;
    v_date DATE;
    v_avail RECORD;
BEGIN
    SELECT COALESCE(default_capacity, 1), COALESCE(is_temporarily_unavailable, FALSE)
    INTO v_default_cap, v_temp_unavail
    FROM public.service_availability_schedules
    WHERE service_id = p_service_id;

    IF v_temp_unavail THEN
        RAISE EXCEPTION 'Service is temporarily unavailable for reservations.';
    END IF;

    FOREACH v_date IN ARRAY p_dates
    LOOP
        INSERT INTO public.service_availability (service_id, available_date, total_capacity, reserved_capacity, is_blocked)
        VALUES (p_service_id, v_date, GREATEST(0, v_default_cap), 0, FALSE)
        ON CONFLICT (service_id, available_date) DO NOTHING;

        SELECT id, total_capacity, reserved_capacity, is_blocked
        INTO v_avail
        FROM public.service_availability
        WHERE service_id = p_service_id AND available_date = v_date
        FOR UPDATE;

        IF v_avail.is_blocked THEN
            RAISE EXCEPTION 'Selected date % is blocked by the business owner.', v_date;
        END IF;

        IF (v_avail.reserved_capacity + p_quantity) > v_avail.total_capacity THEN
            RAISE EXCEPTION 'Insufficient capacity available on %.', v_date;
        END IF;

        UPDATE public.service_availability
        SET reserved_capacity = reserved_capacity + p_quantity
        WHERE id = v_avail.id;

        INSERT INTO public.availability_reservations (
            booking_id, availability_id, service_id, reservation_date, time_slot, quantity, hold_status, expires_at
        )
        VALUES (
            p_booking_id, v_avail.id, p_service_id, v_date, p_time_slot, p_quantity, 'held', p_expires_at
        );
    END LOOP;

    RETURN TRUE;
END;
$$;

CREATE OR REPLACE FUNCTION public.release_booking_reservations(
    p_booking_id UUID,
    p_target_status TEXT DEFAULT 'released',
    p_reason TEXT DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_res RECORD;
    v_released_count INTEGER := 0;
BEGIN
    IF p_target_status NOT IN ('released', 'expired') THEN
        RAISE EXCEPTION 'Invalid target hold status: %', p_target_status;
    END IF;

    FOR v_res IN
        SELECT id, availability_id, quantity
        FROM public.availability_reservations
        WHERE booking_id = p_booking_id
          AND hold_status IN ('held', 'confirmed')
        FOR UPDATE
    LOOP
        UPDATE public.service_availability
        SET reserved_capacity = GREATEST(0, reserved_capacity - v_res.quantity)
        WHERE id = v_res.availability_id;

        UPDATE public.availability_reservations
        SET hold_status = p_target_status,
            released_at = timezone('utc', now()),
            release_reason = p_reason
        WHERE id = v_res.id;

        v_released_count := v_released_count + 1;
    END LOOP;

    RETURN v_released_count;
END;
$$;

-- 10. Phase 7 Performance Indexes
CREATE INDEX IF NOT EXISTS idx_bookings_tourist_status_created
    ON public.bookings (tourist_user_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_bookings_business_status_created
    ON public.bookings (business_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_bookings_awaiting_payment_expires
    ON public.bookings (payment_expires_at)
    WHERE status = 'awaiting_payment';

CREATE INDEX IF NOT EXISTS idx_payments_booking_status
    ON public.payments (booking_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_payment_attempts_booking
    ON public.payment_attempts (booking_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_financial_ledger_business_created
    ON public.financial_ledger (business_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_simulated_settlements_business_status
    ON public.simulated_settlements (business_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_booking_tickets_token
    ON public.booking_tickets (verification_token)
    WHERE verification_token IS NOT NULL;
