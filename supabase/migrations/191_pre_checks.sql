-- Migration 191: pre_checks + pre_check_media
-- Pre-Check feature: contractor sends AI-generated questionnaire link to client.
-- Contact is NOT stored as a full client until contractor explicitly converts.

CREATE TABLE public.pre_checks (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id        UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  collective_id   UUID REFERENCES public.collectives(id) ON DELETE SET NULL,
  title           TEXT NOT NULL,
  contact_email   TEXT,
  contact_phone   TEXT,
  contact_name    TEXT,
  questions       JSONB NOT NULL DEFAULT '[]'::jsonb,
  voice_notes     JSONB NOT NULL DEFAULT '[]'::jsonb,
  token           TEXT NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(16), 'hex'),
  status          TEXT NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending', 'submitted', 'closed')),
  answers         JSONB NOT NULL DEFAULT '[]'::jsonb,
  client_note     TEXT,
  submitted_at    TIMESTAMPTZ,
  deleted_at      TIMESTAMPTZ DEFAULT NULL,
  created_at      TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.pre_checks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "deny_all_direct_access" ON public.pre_checks
  AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false);

-- Composite indexes per CLAUDE.md R12
CREATE INDEX ON public.pre_checks (owner_id, deleted_at)
  WHERE collective_id IS NULL;
CREATE INDEX ON public.pre_checks (collective_id, deleted_at)
  WHERE collective_id IS NOT NULL;
-- Token lookup for public route (only pending tokens are valid)
CREATE INDEX ON public.pre_checks (token)
  WHERE status = 'pending' AND deleted_at IS NULL;
-- Status filter for list queries
CREATE INDEX ON public.pre_checks (owner_id, status, created_at DESC)
  WHERE deleted_at IS NULL;


CREATE TABLE public.pre_check_media (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pre_check_id  UUID NOT NULL REFERENCES public.pre_checks(id) ON DELETE CASCADE,
  r2_key        TEXT NOT NULL,
  public_url    TEXT NOT NULL,
  mime_type     TEXT NOT NULL,
  file_name     TEXT,
  file_size     BIGINT,
  created_at    TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.pre_check_media ENABLE ROW LEVEL SECURITY;
CREATE POLICY "deny_all_direct_access" ON public.pre_check_media
  AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false);

CREATE INDEX ON public.pre_check_media (pre_check_id);
