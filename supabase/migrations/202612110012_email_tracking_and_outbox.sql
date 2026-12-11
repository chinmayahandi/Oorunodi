-- ============================================================================
-- Migration 0012: Transactional Email Tracking, Outbox & Delivery Logs
-- Preserves existing database records, RLS guarantees, and non-cascading deletes.
-- Stores metadata and status only — NEVER stores passwords, verification tokens,
-- or complete password recovery URLs.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.email_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
    email_category TEXT NOT NULL CHECK (
        email_category IN (
            'auth',
            'welcome',
            'business',
            'bookings',
            'payments',
            'notifications',
            'security'
        )
    ),
    template_identifier TEXT NOT NULL CHECK (char_length(btrim(template_identifier)) >= 2),
    sender_address TEXT NOT NULL CHECK (position('@' IN sender_address) > 1),
    recipient_email TEXT NOT NULL CHECK (position('@' IN recipient_email) > 1),
    subject TEXT NOT NULL CHECK (char_length(btrim(subject)) >= 1),
    idempotency_reference TEXT NOT NULL UNIQUE,
    resend_message_id TEXT UNIQUE,
    delivery_status TEXT NOT NULL DEFAULT 'pending' CHECK (
        delivery_status IN ('pending', 'accepted', 'delivered', 'failed', 'bounced', 'complained')
    ),
    attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
    max_attempts INTEGER NOT NULL DEFAULT 3 CHECK (max_attempts >= 1),
    next_retry_at TIMESTAMPTZ,
    template_context JSONB NOT NULL DEFAULT '{}'::jsonb,
    redacted_failure_reason TEXT,
    sent_at TIMESTAMPTZ,
    delivered_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.email_delivery_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email_event_id UUID NOT NULL REFERENCES public.email_events(id) ON DELETE RESTRICT,
    provider TEXT NOT NULL DEFAULT 'resend',
    resend_message_id TEXT,
    provider_event_id TEXT UNIQUE,
    event_type TEXT NOT NULL,
    delivery_status TEXT NOT NULL CHECK (
        delivery_status IN ('pending', 'accepted', 'delivered', 'failed', 'bounced', 'complained')
    ),
    attempt_number INTEGER NOT NULL DEFAULT 1 CHECK (attempt_number >= 0),
    redacted_failure_info TEXT,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_email_events_user_created
    ON public.email_events (user_id, created_at DESC)
    WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_email_events_pending_retry
    ON public.email_events (delivery_status, next_retry_at, created_at)
    WHERE delivery_status = 'pending';

CREATE INDEX IF NOT EXISTS idx_email_events_resend_message_id
    ON public.email_events (resend_message_id)
    WHERE resend_message_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_email_delivery_logs_event_created
    ON public.email_delivery_logs (email_event_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_email_events_updated_at ON public.email_events;
CREATE TRIGGER trg_email_events_updated_at
    BEFORE UPDATE ON public.email_events
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.email_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_delivery_logs ENABLE ROW LEVEL SECURITY;

-- Service role manages writes; ordinary users cannot insert, tamper, or view other users' email logs.
REVOKE INSERT, UPDATE, DELETE ON public.email_events FROM authenticated, anon;
REVOKE INSERT, UPDATE, DELETE ON public.email_delivery_logs FROM authenticated, anon;

DROP POLICY IF EXISTS "email_events_select_own_or_admin" ON public.email_events;
CREATE POLICY "email_events_select_own_or_admin" ON public.email_events
    FOR SELECT USING (
        (auth.uid() IS NOT NULL AND auth.uid() = user_id)
        OR public.is_verified_admin()
    );

DROP POLICY IF EXISTS "email_delivery_logs_select_own_or_admin" ON public.email_delivery_logs;
CREATE POLICY "email_delivery_logs_select_own_or_admin" ON public.email_delivery_logs
    FOR SELECT USING (
        EXISTS (
            SELECT 1
            FROM public.email_events ee
            WHERE ee.id = email_event_id
              AND ee.user_id = auth.uid()
        )
        OR public.is_verified_admin()
    );
