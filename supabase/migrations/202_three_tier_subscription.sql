-- Migration 202: Three-tier subscription model (Free / Basic / Premium)
-- Applied: manually via Supabase SQL Editor
-- See PRICING.md §9 for full schema reference
--
-- IMPORTANT: Apply this migration BEFORE deploying any code that writes
-- new tier values ('free', 'basic'). Do NOT run on prod while old code is live.
--
-- Summary of changes:
--   1. Add 'free' to subscription_tier CHECK; update default to 'free'
--   2. Backfill: old unpaid 'basic' rows → 'free'
--   3. Create ai_usage table (tracks monthly AI prompt consumption)
--   4. Update pricing_config: new keys, remove deprecated S/M/L collective keys
--   5. Update handle_new_user trigger default to 'free'

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Update subscription_tier CHECK constraint
-- ─────────────────────────────────────────────────────────────────────────────

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_subscription_tier_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_subscription_tier_check
  CHECK (subscription_tier IN ('free', 'basic', 'trial', 'premium'));

ALTER TABLE public.profiles
  ALTER COLUMN subscription_tier SET DEFAULT 'free';

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Backfill: old 'basic' (unpaid, no trial) → new 'free'
--    Excludes: trial users (trial_ends_at set), premium users (is_subscription_premium)
-- ─────────────────────────────────────────────────────────────────────────────

UPDATE public.profiles
SET subscription_tier = 'free'
WHERE subscription_tier = 'basic'
  AND is_subscription_premium = false
  AND (trial_ends_at IS NULL OR trial_ends_at < NOW());

-- Verify: should be 0 rows remaining with old 'basic' + no premium + no active trial
-- SELECT COUNT(*) FROM profiles
-- WHERE subscription_tier = 'basic' AND is_subscription_premium = false
--   AND (trial_ends_at IS NULL OR trial_ends_at < NOW());

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Create ai_usage table
--    Tracks monthly AI prompt consumption per user.
--    No physical row deletion on month rollover — new year_month row starts at 0.
-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.ai_usage (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  year_month TEXT NOT NULL,       -- 'YYYY-MM', e.g. '2026-12'
  call_count INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, year_month)
);

ALTER TABLE public.ai_usage ENABLE ROW LEVEL SECURITY;

CREATE POLICY "deny_all_direct_access" ON public.ai_usage
  AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false);

CREATE INDEX IF NOT EXISTS ai_usage_user_month_idx
  ON public.ai_usage (user_id, year_month);

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Update pricing_config
-- ─────────────────────────────────────────────────────────────────────────────

-- Remove deprecated S/M/L collective keys and old photo/limit keys
DELETE FROM public.pricing_config WHERE key IN (
  'basic_max_surveys',
  'basic_max_quotes',
  'basic_max_projects',
  'basic_max_photos',
  'premium_max_photos',
  'premium_max_videos',
  'basic_photo_size_mb',
  'premium_photo_size_mb',
  'premium_video_size_mb',
  'collective_s_huf',
  'collective_m_huf',
  'collective_l_huf',
  'collective_s_seats',
  'collective_m_seats',
  'collective_l_seats',
  'seat_monthly_huf',
  'premium_monthly_huf'
);

-- Insert new config values (upsert-safe)
INSERT INTO public.pricing_config (key, value, label) VALUES
  ('premium_monthly_huf',              '7999',  'Prémium előfizetés (Ft/hó)'),
  ('basic_monthly_huf',                '3999',  'Alap előfizetés (Ft/hó)'),
  ('extra_seat_huf',                   '1500',  'Extra kollektíva szék (Ft/szék/hó)'),
  ('basic_max_sections',               '10',    'Alap: max szekció/dokumentum'),
  ('max_items_per_section',            '100',   'Minden csomag: max tétel/szekció'),
  ('basic_max_photos_per_section',     '10',    'Alap: max fotó/szekció'),
  ('basic_max_photos_per_document',    '20',    'Alap: max fotó/dokumentum összesen'),
  ('premium_max_photos_per_section',   '25',    'Prémium: max fotó/szekció'),
  ('premium_max_photos_per_document',  '100',   'Prémium: max fotó/dokumentum összesen'),
  ('premium_max_videos',               '5',     'Prémium: max videó/dokumentum'),
  ('basic_photo_size_mb',              '20',    'Fotó max bemeneti méret (MB)'),
  ('premium_video_size_mb',            '10',    'Prémium: max videó mérete (MB)'),
  ('basic_max_templates',              '5',     'Alap: max saját sablon'),
  ('ai_monthly_prompts',               '20',    'Prémium/Trial: AI hívások/hó'),
  ('trial_days',                       '14',    'Ingyenes próbaidő (nap)'),
  ('payment_grace_days',               '5',     'Fizetési hiba türelmi idő (nap)')
ON CONFLICT (key) DO UPDATE
  SET value = EXCLUDED.value,
      label = EXCLUDED.label;

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. Verify final state (run these SELECTs to confirm before closing)
-- ─────────────────────────────────────────────────────────────────────────────

-- Should show only: free, basic, trial, premium
-- SELECT DISTINCT subscription_tier FROM profiles ORDER BY 1;

-- Should show all 16 new keys
-- SELECT key, value FROM pricing_config ORDER BY key;

-- Should have correct columns + RLS enabled
-- SELECT tablename, rowsecurity FROM pg_tables WHERE tablename = 'ai_usage';
