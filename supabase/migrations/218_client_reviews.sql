-- Migration 218: written reviews a client gives through the link the contractor sends.
-- Run by hand in the Supabase SQL Editor before the code that uses it is deployed. Safe to run twice.

BEGIN;

CREATE TABLE IF NOT EXISTS public.client_reviews (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id        UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  client_id       UUID REFERENCES public.clients(id) ON DELETE SET NULL,
  token_hash      TEXT NOT NULL UNIQUE,  -- only the hash of the link's token is stored
  locale          TEXT NOT NULL DEFAULT 'hu',
  rating          SMALLINT CHECK (rating BETWEEN 1 AND 5),
  review_text     TEXT,
  display_name    TEXT,
  publish_consent BOOLEAN NOT NULL DEFAULT false,
  status          TEXT NOT NULL DEFAULT 'requested'
                  CHECK (status IN ('requested', 'submitted', 'published', 'rejected')),
  expires_at      TIMESTAMPTZ NOT NULL,
  submitted_at    TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at      TIMESTAMPTZ DEFAULT NULL
);
ALTER TABLE public.client_reviews ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "deny_all_direct_access" ON public.client_reviews;
CREATE POLICY "deny_all_direct_access" ON public.client_reviews AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false);
CREATE INDEX IF NOT EXISTS client_reviews_owner_idx  ON public.client_reviews (owner_id, deleted_at);
CREATE INDEX IF NOT EXISTS client_reviews_client_idx ON public.client_reviews (client_id);

COMMIT;

NOTIFY pgrst, 'reload schema';
