-- Migration 213: allow values that the code already writes (or now writes).
-- Apply BEFORE deploying the matching code.

-- 1. Basic plan subscriptions.
ALTER TABLE public.subscriptions
  DROP CONSTRAINT IF EXISTS subscriptions_product_family_check,
  ADD CONSTRAINT subscriptions_product_family_check
    CHECK (product_family = ANY (ARRAY['premium'::text, 'basic'::text, 'bundle'::text, 'addon'::text]));

-- 2. collective_members: 'retracted' (freeze) and 'left' (collective deletion) were rejected
--    by the constraint from migration 066, so those updates failed silently.
ALTER TABLE public.collective_members
  DROP CONSTRAINT IF EXISTS collective_members_status_check,
  ADD CONSTRAINT collective_members_status_check
    CHECK (status IN ('invited', 'active', 'blocked', 'retracted', 'left'));
