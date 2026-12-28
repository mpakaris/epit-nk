-- Migration 236: the Google IDs of a saved business profile check, in their own columns.

ALTER TABLE public.business_profile_checks ADD COLUMN IF NOT EXISTS place_id TEXT DEFAULT NULL;
ALTER TABLE public.business_profile_checks ADD COLUMN IF NOT EXISTS cid TEXT DEFAULT NULL;
