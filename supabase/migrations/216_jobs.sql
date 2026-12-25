-- Migration 216: one "job" (project card) that pre-checks, surveys, quotes and projects belong to.
-- Run by hand in the Supabase SQL Editor. Safe to run before the new code is deployed:
-- a trigger gives every new document a job, whichever code inserts it. Safe to run twice.

BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS public.jobs (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id      UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  collective_id UUID REFERENCES public.collectives(id) ON DELETE SET NULL,
  title         TEXT,  -- NULL until renamed: the card then shows its leading document's name
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at    TIMESTAMPTZ DEFAULT NULL
);
ALTER TABLE public.jobs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "deny_all_direct_access" ON public.jobs;
CREATE POLICY "deny_all_direct_access" ON public.jobs AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false);
CREATE INDEX IF NOT EXISTS jobs_owner_idx      ON public.jobs (owner_id, deleted_at) WHERE collective_id IS NULL;
CREATE INDEX IF NOT EXISTS jobs_collective_idx ON public.jobs (collective_id, deleted_at) WHERE collective_id IS NOT NULL;

ALTER TABLE public.pre_checks ADD COLUMN IF NOT EXISTS job_id UUID REFERENCES public.jobs(id) ON DELETE SET NULL;
ALTER TABLE public.surveys    ADD COLUMN IF NOT EXISTS job_id UUID REFERENCES public.jobs(id) ON DELETE SET NULL;
ALTER TABLE public.quotes     ADD COLUMN IF NOT EXISTS job_id UUID REFERENCES public.jobs(id) ON DELETE SET NULL;
ALTER TABLE public.projects   ADD COLUMN IF NOT EXISTS job_id UUID REFERENCES public.jobs(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS pre_checks_job_idx ON public.pre_checks (job_id);
CREATE INDEX IF NOT EXISTS surveys_job_idx    ON public.surveys (job_id);
CREATE INDEX IF NOT EXISTS quotes_job_idx     ON public.quotes (job_id);
CREATE INDEX IF NOT EXISTS projects_job_idx   ON public.projects (job_id);

-- The job a document belongs to, found through the links that already exist; else a new one.
-- A link counts only inside the same workspace (and the same owner when personal), between two
-- real or two sample documents, and while the job has no other live document of this type.
CREATE OR REPLACE FUNCTION public.job_for_document(doc JSONB, kind TEXT)
RETURNS UUID LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  v_id     UUID := (doc->>'id')::uuid;
  v_owner  UUID := COALESCE(doc->>'owner_id', doc->>'created_by')::uuid;
  v_coll   UUID := (doc->>'collective_id')::uuid;
  v_client UUID := (doc->>'client_id')::uuid;
  v_seed   BOOLEAN := COALESCE((doc->>'is_seed')::boolean, false);
  v_at     TIMESTAMPTZ := COALESCE((doc->>'created_at')::timestamptz, now());
  v_job    UUID;
BEGIN
  SELECT j.id INTO v_job
  FROM (
    -- the offer this project was made from, or the project this offer led to
    SELECT q.job_id, 1 AS rank, q.deleted_at IS NOT NULL AS gone, q.status IS DISTINCT FROM 'accepted' AS other, q.created_at
      FROM quotes q WHERE kind = 'projects' AND q.project_id = v_id AND COALESCE((to_jsonb(q)->>'is_seed')::boolean, false) = v_seed
    UNION ALL
    SELECT p.job_id, 1, p.deleted_at IS NOT NULL, false, p.created_at
      FROM projects p WHERE kind = 'quotes' AND p.id = (doc->>'project_id')::uuid AND COALESCE((to_jsonb(p)->>'is_seed')::boolean, false) = v_seed
    UNION ALL
    -- the survey it was made from (not a photo store created after the offer)
    SELECT s.job_id, 2, s.deleted_at IS NOT NULL, false, s.created_at
      FROM surveys s WHERE kind IN ('quotes', 'projects') AND s.id = (doc->>'survey_id')::uuid
       AND (kind <> 'quotes' OR s.created_at <= v_at) AND COALESCE((to_jsonb(s)->>'is_seed')::boolean, false) = v_seed
    UNION ALL
    -- the pre-check it was created from (migration 215)
    SELECT c.job_id, 3, c.deleted_at IS NOT NULL, false, c.created_at
      FROM pre_checks c WHERE kind <> 'pre_checks' AND c.id = (doc->>'pre_check_id')::uuid
  ) linked
  JOIN jobs j ON j.id = linked.job_id
  WHERE j.deleted_at IS NULL
    AND j.collective_id IS NOT DISTINCT FROM v_coll
    AND (v_coll IS NOT NULL OR j.owner_id IS NOT DISTINCT FROM v_owner)
    -- a direct offer-project link counts whatever the clients say; other links need matching clients
    AND (linked.rank = 1 OR v_client IS NULL OR NOT EXISTS (
          SELECT 1 FROM (
            SELECT client_id FROM surveys  WHERE job_id = j.id AND deleted_at IS NULL
            UNION ALL SELECT client_id FROM quotes   WHERE job_id = j.id AND deleted_at IS NULL
            UNION ALL SELECT client_id FROM projects WHERE job_id = j.id AND deleted_at IS NULL
          ) d WHERE d.client_id <> v_client))
    AND NOT (kind = 'quotes'   AND EXISTS (SELECT 1 FROM quotes x   WHERE x.job_id = j.id AND x.deleted_at IS NULL AND x.id <> v_id))
    AND NOT (kind = 'projects' AND EXISTS (SELECT 1 FROM projects x WHERE x.job_id = j.id AND x.deleted_at IS NULL AND x.id <> v_id))
  ORDER BY linked.rank, linked.gone, linked.other, linked.created_at
  LIMIT 1;

  IF v_job IS NULL THEN
    INSERT INTO jobs (owner_id, collective_id, created_at)
    VALUES (v_owner, v_coll, v_at)
    RETURNING id INTO v_job;
  END IF;

  RETURN v_job;
END $$;

CREATE OR REPLACE FUNCTION public.set_document_job()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    -- A document that moves to another workspace leaves its job, unless the same update names a new one
    IF NEW.collective_id IS NOT DISTINCT FROM OLD.collective_id
       OR NEW.job_id IS DISTINCT FROM OLD.job_id THEN RETURN NEW; END IF;
    NEW.job_id := NULL;
  END IF;
  IF NEW.job_id IS NULL THEN
    NEW.job_id := public.job_for_document(to_jsonb(NEW), TG_TABLE_NAME::text);
  END IF;
  RETURN NEW;
END $$;

REVOKE ALL ON FUNCTION public.job_for_document(JSONB, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.job_for_document(JSONB, TEXT) TO service_role;

-- Existing documents: live ones first, oldest first; surveys before the quotes and projects made from them.
-- Triggers are off meanwhile so that no document looks freshly edited.
DO $$
DECLARE t TEXT; r RECORD;
BEGIN
  FOREACH t IN ARRAY ARRAY['pre_checks', 'surveys', 'quotes', 'projects'] LOOP
    EXECUTE format('ALTER TABLE public.%I DISABLE TRIGGER USER', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['pre_checks', 'surveys', 'quotes', 'projects'] LOOP
    FOR r IN EXECUTE format('SELECT id, to_jsonb(d) AS doc FROM public.%I d WHERE job_id IS NULL ORDER BY (deleted_at IS NOT NULL), created_at', t) LOOP
      EXECUTE format('UPDATE public.%I SET job_id = $1 WHERE id = $2', t) USING public.job_for_document(r.doc, t), r.id;
    END LOOP;
  END LOOP;
  FOREACH t IN ARRAY ARRAY['pre_checks', 'surveys', 'quotes', 'projects'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE TRIGGER USER', t);
  END LOOP;
END $$;

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['pre_checks', 'surveys', 'quotes', 'projects'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', t || '_set_job', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE INSERT OR UPDATE OF collective_id ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_document_job()', t || '_set_job', t);
  END LOOP;
END $$;

COMMIT;

NOTIFY pgrst, 'reload schema';

-- Check afterwards: every count should be 0.
-- SELECT (SELECT count(*) FROM pre_checks WHERE job_id IS NULL), (SELECT count(*) FROM surveys WHERE job_id IS NULL),
--        (SELECT count(*) FROM quotes WHERE job_id IS NULL), (SELECT count(*) FROM projects WHERE job_id IS NULL);
