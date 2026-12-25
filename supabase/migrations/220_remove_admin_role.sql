-- Migration 220: there is one superadmin, everyone else is a user. In a collective: owner and contributor.
-- Run by hand in the Supabase SQL Editor, BEFORE deploying the matching code. Safe to run twice.
-- Former admins become ordinary users / contributors and lose management rights at once.
--
-- Look first:
--   SELECT id, email, role FROM profiles WHERE role IN ('admin', 'superadmin');
--   SELECT collective_id, user_id, role FROM collective_members WHERE role = 'admin';
--   SELECT c.id, c.name FROM collectives c WHERE NOT EXISTS
--     (SELECT 1 FROM collective_members m WHERE m.collective_id = c.id AND m.role = 'owner' AND m.status = 'active');

BEGIN;
SET LOCAL lock_timeout = '5s';

UPDATE public.collective_members SET role = 'contributor' WHERE role = 'admin';
UPDATE public.profiles SET role = 'user' WHERE role = 'admin';

-- Replace whatever the two role checks are called
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN SELECT conrelid::regclass AS tbl, conname FROM pg_constraint
           WHERE contype = 'c' AND conrelid IN ('public.profiles'::regclass, 'public.collective_members'::regclass)
             AND pg_get_constraintdef(oid) ~ '\mrole\M' LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', r.tbl, r.conname);
  END LOOP;
END $$;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check CHECK (role IN ('superadmin', 'user'));
ALTER TABLE public.collective_members ADD CONSTRAINT collective_members_role_check CHECK (role IN ('owner', 'contributor'));

-- Policies keep working through the rename; the body no longer knows the old role
DO $$
BEGIN
  IF to_regprocedure('public.is_collective_owner_or_admin(uuid)') IS NOT NULL THEN
    ALTER FUNCTION public.is_collective_owner_or_admin(uuid) RENAME TO is_collective_owner;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.is_collective_owner(c_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.collective_members
    WHERE collective_id = c_id
      AND user_id = auth.uid()
      AND role = 'owner'
      AND status = 'active'
  )
$$;

-- Old policies built on is_admin() go with it. Table access is already denied to anon and authenticated (214).
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN SELECT schemaname, tablename, policyname FROM pg_policies
           WHERE COALESCE(qual, '') || COALESCE(with_check, '') ~ '\mis_admin\(' LOOP
    EXECUTE format('DROP POLICY %I ON %I.%I', r.policyname, r.schemaname, r.tablename);
  END LOOP;
END $$;
DROP FUNCTION IF EXISTS public.is_admin();

COMMIT;

NOTIFY pgrst, 'reload schema';
