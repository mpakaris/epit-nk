-- Migration 221: row level security on every table in public.
-- The app reads and writes through the service role, which bypasses RLS. anon and
-- authenticated have no table grants since 214; this is the second lock in case a grant returns.
-- Safe to run again.

BEGIN;
-- Fail instead of stalling live traffic; run again if it times out.
SET LOCAL lock_timeout = '5s';

DO $$
DECLARE t record;
BEGIN
  FOR t IN
    SELECT c.relname, c.relrowsecurity
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
  LOOP
    IF NOT t.relrowsecurity THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.relname);
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public' AND tablename = t.relname AND policyname = 'deny_all_direct_access'
    ) THEN
      EXECUTE format(
        'CREATE POLICY "deny_all_direct_access" ON public.%I AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false)',
        t.relname);
    END IF;
  END LOOP;
END $$;

COMMIT;
