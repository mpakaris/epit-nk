-- Read-only. Run in the Supabase SQL Editor. Every query should return no rows,
-- except 4 to 7, which list what exists so that it can be reviewed.
-- Do not revoke is_superadmin() from authenticated: the invoices storage policy calls it.

-- 1. Tables in public without RLS
SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity;

-- 2. Table or view privileges held by anon or authenticated
SELECT grantee, table_name, privilege_type FROM information_schema.role_table_grants
WHERE table_schema = 'public' AND grantee IN ('anon', 'authenticated', 'PUBLIC');

-- 3. Views that run with the owner's rights and so skip RLS
SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind IN ('v', 'm')
  AND NOT coalesce(c.reloptions && ARRAY['security_invoker=true', 'security_invoker=on', 'security_invoker=1'], false);

-- 4. Functions that skip RLS and can be called by anon or authenticated (review each)
SELECT p.proname,
       has_function_privilege('anon', p.oid, 'EXECUTE') AS anon,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.prosecdef AND p.prorettype <> 'trigger'::regtype;

-- 5. All storage policies (also those added by hand in the dashboard)
SELECT policyname, cmd, roles, qual, with_check FROM pg_policies
WHERE schemaname = 'storage' AND tablename = 'objects';

-- 6. Buckets: which are public, and their limits
SELECT id, public, file_size_limit, allowed_mime_types FROM storage.buckets;

-- 7. Triggers on auth.users (also those added by hand)
SELECT t.tgname, p.proname, p.prosecdef FROM pg_trigger t JOIN pg_proc p ON p.oid = t.tgfoid
WHERE t.tgrelid = 'auth.users'::regclass AND NOT t.tgisinternal;

-- 8. Before 221: tables not owned by postgres would make it fail
SELECT tablename, tableowner FROM pg_tables WHERE schemaname = 'public' AND tableowner <> 'postgres';
