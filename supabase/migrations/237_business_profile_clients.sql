-- Migration 237: since when a checked contractor has been a client, to compare before, with and after.

CREATE TABLE IF NOT EXISTS public.business_profile_clients (
  cid        TEXT PRIMARY KEY,
  owner_id   UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  started_on DATE NOT NULL,
  ended_on   DATE DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ DEFAULT NULL
);

ALTER TABLE public.business_profile_clients ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "deny_all_direct_access" ON public.business_profile_clients;
CREATE POLICY "deny_all_direct_access" ON public.business_profile_clients
  AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false);

CREATE INDEX IF NOT EXISTS business_profile_clients_owner_idx
  ON public.business_profile_clients (owner_id, deleted_at);
