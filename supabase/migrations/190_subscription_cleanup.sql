-- Migration 190: subscription field cleanup
--
-- Goals:
-- 1. Drop trial_started_at — never displayed in UI, derivable as trial_ends_at - 14 days
-- 2. Add DB trigger to auto-sync is_subscription_premium from subscription_tier,
--    eliminating the inconsistency that caused cancel/activate bugs
-- 3. Fix any existing stale rows

-- ── 1. Drop trial_started_at ─────────────────────────────────────────────────
ALTER TABLE public.profiles DROP COLUMN IF EXISTS trial_started_at;

-- ── 2. Trigger: is_subscription_premium always equals (subscription_tier = 'premium') ──
CREATE OR REPLACE FUNCTION public.sync_is_subscription_premium()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.is_subscription_premium := (NEW.subscription_tier = 'premium');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_is_subscription_premium ON public.profiles;
CREATE TRIGGER trg_sync_is_subscription_premium
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.sync_is_subscription_premium();

-- ── 3. Fix existing stale rows ───────────────────────────────────────────────
UPDATE public.profiles
SET is_subscription_premium = (subscription_tier = 'premium')
WHERE is_subscription_premium != (subscription_tier = 'premium');
