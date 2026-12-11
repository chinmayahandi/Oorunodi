-- ============================================================================
-- Migration 0009: Corrective Fix for Auth Registration Trigger (ENUM Cast & Guards)
-- Root cause fixed:
--   In PostgreSQL, `CASE WHEN ... THEN 'pending_verification' ELSE 'active' END`
--   inside VALUES() resolves to TEXT, failing INSERT into `public.profiles.account_status`
--   (type `public.account_status_type`, SQLSTATE 42804).
--   Also hardens name/phone/email normalization, pins `search_path = public, auth`,
--   and ensures only `tourist` or `business_owner` roles can ever be assigned at signup.
-- ============================================================================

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
    resolved_email TEXT;
    raw_phone TEXT;
    resolved_phone TEXT;
    resolved_status public.account_status_type;
BEGIN
    -- Strictly allow only 'tourist' or 'business_owner' from signup metadata; never 'admin'
    requested_role := COALESCE(NEW.raw_user_meta_data ->> 'requested_role', 'tourist');
    IF requested_role = 'business_owner' THEN
        resolved_role := 'business_owner'::public.app_role;
    ELSE
        resolved_role := 'tourist'::public.app_role;
    END IF;

    resolved_lang := CASE
        WHEN COALESCE(NEW.raw_user_meta_data ->> 'preferred_language', 'en') = 'kn' THEN 'kn'
        ELSE 'en'
    END;

    resolved_name := NULLIF(btrim(COALESCE(NEW.raw_user_meta_data ->> 'full_name', '')), '');
    IF resolved_name IS NULL OR char_length(resolved_name) < 2 THEN
        resolved_name := NULLIF(btrim(split_part(COALESCE(NEW.email, ''), '@', 1)), '');
    END IF;
    IF resolved_name IS NULL OR char_length(resolved_name) < 2 THEN
        resolved_name := 'OoruNodi User';
    END IF;

    resolved_email := COALESCE(
        NULLIF(lower(btrim(COALESCE(NEW.email, ''))), ''),
        NEW.id::text || '@no-email.local'
    );

    raw_phone := regexp_replace(COALESCE(NEW.raw_user_meta_data ->> 'phone', ''), '[\s\-]+', '', 'g');
    IF raw_phone ~ '^\+?[0-9]{10,15}$' THEN
        resolved_phone := raw_phone;
    ELSE
        resolved_phone := NULL;
    END IF;

    resolved_status := CASE
        WHEN NEW.email_confirmed_at IS NULL THEN 'pending_verification'::public.account_status_type
        ELSE 'active'::public.account_status_type
    END;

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
        resolved_email,
        resolved_phone,
        resolved_lang,
        resolved_status,
        timezone('utc', now())
    )
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.user_roles (user_id, role, is_active)
    VALUES (NEW.id, resolved_role, TRUE)
    ON CONFLICT (user_id, role) DO NOTHING;

    INSERT INTO public.user_preferences (user_id, preferred_language)
    VALUES (NEW.id, resolved_lang)
    ON CONFLICT (user_id) DO NOTHING;

    IF resolved_role = 'tourist'::public.app_role THEN
        INSERT INTO public.tourist_profiles (user_id)
        VALUES (NEW.id)
        ON CONFLICT (user_id) DO NOTHING;
    END IF;

    RETURN NEW;
END;
$$;

-- Sync email confirmation to active account_status with explicit enum casts
CREATE OR REPLACE FUNCTION public.handle_auth_user_verified()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
    IF OLD.email_confirmed_at IS NULL AND NEW.email_confirmed_at IS NOT NULL THEN
        UPDATE public.profiles
        SET account_status = 'active'::public.account_status_type,
            updated_at = timezone('utc', now())
        WHERE id = NEW.id
          AND account_status = 'pending_verification'::public.account_status_type;
    END IF;
    RETURN NEW;
END;
$$;

-- Remove any duplicate or legacy triggers and reattach cleanly
DROP TRIGGER IF EXISTS handle_new_user_trigger ON auth.users;
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

DROP TRIGGER IF EXISTS on_auth_user_verified ON auth.users;
CREATE TRIGGER on_auth_user_verified
    AFTER UPDATE OF email_confirmed_at ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_auth_user_verified();

-- Ensure auth admin and function owner have required schema/table privileges
GRANT USAGE ON SCHEMA public TO postgres, supabase_auth_admin;
GRANT EXECUTE ON FUNCTION public.handle_new_auth_user() TO postgres, supabase_auth_admin;
GRANT EXECUTE ON FUNCTION public.handle_auth_user_verified() TO postgres, supabase_auth_admin;
