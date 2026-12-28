-- Migration 235: saved results of the superadmin's business profile checks,
-- so showing one again does not spend SerpApi searches.

CREATE TABLE IF NOT EXISTS public.business_profile_checks (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id   UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  input      JSONB NOT NULL,
  result     JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ DEFAULT NULL
);

ALTER TABLE public.business_profile_checks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "deny_all_direct_access" ON public.business_profile_checks;
CREATE POLICY "deny_all_direct_access" ON public.business_profile_checks
  AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false);

CREATE INDEX IF NOT EXISTS business_profile_checks_recent_idx
  ON public.business_profile_checks (created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS business_profile_checks_owner_idx
  ON public.business_profile_checks (owner_id, deleted_at);
