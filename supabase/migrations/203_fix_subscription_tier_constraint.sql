-- Migration 203: Fix subscription_tier CHECK constraint
--
-- Problem: Migration 202 did DROP CONSTRAINT IF EXISTS profiles_subscription_tier_check
-- but the original constraint (from migration 076, added inline with ADD COLUMN)
-- may have been given a different auto-generated name by Postgres.
-- If so, the DROP was a no-op and we now have two constraints:
--   - old one: IN ('basic', 'trial', 'premium')   ← blocks writing 'free'
--   - new one: IN ('free', 'basic', 'trial', 'premium')
-- Writing 'free' fails the old constraint even though it passes the new one.
--
-- Fix: dynamically find and drop ALL CHECK constraints on subscription_tier,
-- then add the single correct constraint.

DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT tc.constraint_name
        FROM information_schema.table_constraints tc
        JOIN information_schema.check_constraints cc
            ON tc.constraint_name = cc.constraint_name
            AND tc.constraint_schema = cc.constraint_schema
        WHERE tc.table_schema = 'public'
          AND tc.table_name   = 'profiles'
          AND tc.constraint_type = 'CHECK'
          AND cc.check_clause LIKE '%subscription_tier%'
    LOOP
        EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS %I', r.constraint_name);
        RAISE NOTICE 'Dropped constraint: %', r.constraint_name;
    END LOOP;
END;
$$;

-- Add the single correct constraint
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_subscription_tier_check
  CHECK (subscription_tier IN ('free', 'basic', 'trial', 'premium'));

-- Also fix the default (was 'basic', should be 'free' for new signups)
ALTER TABLE public.profiles
  ALTER COLUMN subscription_tier SET DEFAULT 'free';

-- Verify: should return 0 rows if any user still has the old unpaid 'basic' value
-- SELECT id, email, subscription_tier FROM profiles
-- WHERE subscription_tier NOT IN ('free', 'basic', 'trial', 'premium');
