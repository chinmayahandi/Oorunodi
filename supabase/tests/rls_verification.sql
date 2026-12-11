-- ============================================================================
-- OoruNodi Phase 2 RLS Verification Queries (Execute inside Supabase SQL Editor
-- or psql using separate role JWT contexts after running migrations & seed)
-- ============================================================================

-- 1. Verify RLS is enabled on every public application table
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;

-- 2. Verify no public table grants direct UPDATE on businesses.verification_status
SELECT grantee, table_name, column_name, privilege_type
FROM information_schema.column_privileges
WHERE table_schema = 'public'
  AND table_name IN ('profiles', 'businesses', 'user_roles', 'business_documents')
  AND grantee IN ('anon', 'authenticated');

-- 3. Verify 8 service categories and Karnataka state seeded cleanly
SELECT code, name, name_kn FROM public.states WHERE code = 'KA';
SELECT display_order, slug, name, name_kn FROM public.business_categories ORDER BY display_order;
