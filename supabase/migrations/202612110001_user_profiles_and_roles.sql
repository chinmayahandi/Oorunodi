-- ============================================================================
-- Migration 0001: User Profiles, Roles, Tourist Profiles, Preferences & Config
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Shared updated_at trigger function with pinned search_path
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    NEW.updated_at = timezone('utc', now());
    RETURN NEW;
END;
$$;

-- Application role enum (public visitors are unauthenticated, never a DB role)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'app_role') THEN
        CREATE TYPE public.app_role AS ENUM ('tourist', 'business_owner', 'admin');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'account_status_type') THEN
        CREATE TYPE public.account_status_type AS ENUM (
            'active',
            'pending_verification',
            'suspended',
            'deactivated'
        );
    END IF;
END
$$;

-- Core profile linked 1:1 with Supabase auth.users
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
    full_name TEXT NOT NULL CHECK (char_length(btrim(full_name)) >= 2),
    email TEXT NOT NULL UNIQUE,
    phone TEXT CHECK (phone IS NULL OR phone ~ '^\+?[0-9]{10,15}$'),
    avatar_url TEXT,
    avatar_public_id TEXT,
    preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'kn')),
    account_status public.account_status_type NOT NULL DEFAULT 'active',
    terms_accepted_at TIMESTAMPTZ,
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- Controlled role assignments (never writable directly by end users)
CREATE TABLE IF NOT EXISTS public.user_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    role public.app_role NOT NULL,
    assigned_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_user_roles_user_role UNIQUE (user_id, role)
);

-- Extended tourist metadata
CREATE TABLE IF NOT EXISTS public.tourist_profiles (
    user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE RESTRICT,
    home_city TEXT,
    home_state TEXT,
    travel_interests TEXT[] NOT NULL DEFAULT '{}',
    emergency_contact_name TEXT,
    emergency_contact_phone TEXT CHECK (
        emergency_contact_phone IS NULL OR emergency_contact_phone ~ '^\+?[0-9]{10,15}$'
    ),
    accessibility_notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- User notification and locale preferences
CREATE TABLE IF NOT EXISTS public.user_preferences (
    user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE RESTRICT,
    preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'kn')),
    currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency IN ('INR')),
    email_notifications BOOLEAN NOT NULL DEFAULT TRUE,
    sms_notifications BOOLEAN NOT NULL DEFAULT FALSE,
    marketing_opt_in BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- Public/Internal Application Configuration Tables (never store secrets here)
CREATE TABLE IF NOT EXISTS public.supported_languages (
    code TEXT PRIMARY KEY CHECK (code ~ '^[a-z]{2,5}$'),
    name TEXT NOT NULL,
    native_name TEXT NOT NULL,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.platform_feature_flags (
    feature_key TEXT PRIMARY KEY,
    is_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    phase_target TEXT NOT NULL DEFAULT 'phase_2',
    description TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.platform_settings (
    setting_key TEXT PRIMARY KEY,
    setting_value JSONB NOT NULL DEFAULT '{}'::jsonb,
    description TEXT NOT NULL,
    is_public BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- Triggers for updated_at
CREATE TRIGGER trg_profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_user_roles_updated_at
    BEFORE UPDATE ON public.user_roles
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_tourist_profiles_updated_at
    BEFORE UPDATE ON public.tourist_profiles
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_user_preferences_updated_at
    BEFORE UPDATE ON public.user_preferences
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_supported_languages_updated_at
    BEFORE UPDATE ON public.supported_languages
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Safe signup bootstrap trigger:
-- Only allows 'tourist' or 'business_owner' from signup metadata; NEVER grants 'admin'.
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
    requested_role TEXT;
    resolved_role public.app_role;
    resolved_lang TEXT;
    resolved_name TEXT;
BEGIN
    requested_role := COALESCE(NEW.raw_user_meta_data ->> 'requested_role', 'tourist');
    IF requested_role = 'business_owner' THEN
        resolved_role := 'business_owner';
    ELSE
        resolved_role := 'tourist';
    END IF;

    resolved_lang := CASE
        WHEN COALESCE(NEW.raw_user_meta_data ->> 'preferred_language', 'en') = 'kn' THEN 'kn'
        ELSE 'en'
    END;

    resolved_name := NULLIF(btrim(COALESCE(NEW.raw_user_meta_data ->> 'full_name', '')), '');
    IF resolved_name IS NULL THEN
        resolved_name := split_part(COALESCE(NEW.email, 'OoruNodi User'), '@', 1);
    END IF;

    INSERT INTO public.profiles (
        id,
        full_name,
        email,
        phone,
        preferred_language,
        account_status,
        terms_accepted_at
    )
    VALUES (
        NEW.id,
        resolved_name,
        lower(NEW.email),
        NULLIF(btrim(COALESCE(NEW.raw_user_meta_data ->> 'phone', '')), ''),
        resolved_lang,
        CASE WHEN NEW.email_confirmed_at IS NULL THEN 'pending_verification' ELSE 'active' END,
        timezone('utc', now())
    )
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.user_roles (user_id, role, is_active)
    VALUES (NEW.id, resolved_role, TRUE)
    ON CONFLICT (user_id, role) DO NOTHING;

    INSERT INTO public.user_preferences (user_id, preferred_language)
    VALUES (NEW.id, resolved_lang)
    ON CONFLICT (user_id) DO NOTHING;

    IF resolved_role = 'tourist' THEN
        INSERT INTO public.tourist_profiles (user_id)
        VALUES (NEW.id)
        ON CONFLICT (user_id) DO NOTHING;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- Sync email confirmation to active account_status
CREATE OR REPLACE FUNCTION public.handle_auth_user_verified()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
    IF OLD.email_confirmed_at IS NULL AND NEW.email_confirmed_at IS NOT NULL THEN
        UPDATE public.profiles
        SET account_status = 'active',
            updated_at = timezone('utc', now())
        WHERE id = NEW.id
          AND account_status = 'pending_verification';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_verified ON auth.users;
CREATE TRIGGER on_auth_user_verified
    AFTER UPDATE OF email_confirmed_at ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_auth_user_verified();
