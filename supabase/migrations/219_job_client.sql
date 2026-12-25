-- Migration 219: one client per project card, fixed for good once an offer is sent.
-- Run by hand in the Supabase SQL Editor, after 216. Safe to run before the new code is deployed. Safe to run twice.
-- The documents keep their client_id (portal, PDF and email read it); the database keeps it equal to the job's.

BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS client_id UUID REFERENCES public.clients(id) ON DELETE SET NULL;
ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS client_locked_at TIMESTAMPTZ DEFAULT NULL;
CREATE INDEX IF NOT EXISTS jobs_client_idx ON public.jobs (client_id);

-- Existing jobs: take the client only where all live documents agree. Empty documents are left empty.
UPDATE public.jobs j SET client_id = d.client_id
FROM (
  SELECT job_id, (array_agg(client_id))[1] AS client_id
  FROM (
    SELECT job_id, client_id FROM public.surveys  WHERE deleted_at IS NULL
    UNION ALL SELECT job_id, client_id FROM public.quotes   WHERE deleted_at IS NULL
    UNION ALL SELECT job_id, client_id FROM public.projects WHERE deleted_at IS NULL
  ) x
  WHERE client_id IS NOT NULL AND job_id IS NOT NULL
  GROUP BY job_id HAVING count(DISTINCT client_id) = 1
) d
WHERE j.id = d.job_id AND j.client_id IS NULL;

UPDATE public.jobs j SET client_locked_at = now()
WHERE j.client_id IS NOT NULL AND j.client_locked_at IS NULL
  AND EXISTS (SELECT 1 FROM public.quotes q WHERE q.job_id = j.id AND (q.portal_visible OR q.status IN ('sent', 'accepted')));

-- The job's own rules
CREATE OR REPLACE FUNCTION public.guard_job_client()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  -- NULL stays possible so that deleting an account can remove its clients
  IF NEW.client_id IS NULL OR NEW.client_id IS NOT DISTINCT FROM OLD.client_id THEN RETURN NEW; END IF;
  IF OLD.client_locked_at IS NOT NULL THEN RAISE EXCEPTION 'client_locked'; END IF;
  -- An offer already sent to someone else must never move to another client
  IF EXISTS (SELECT 1 FROM quotes q WHERE q.job_id = NEW.id AND (q.portal_visible OR q.status IN ('sent', 'accepted'))
             AND q.client_id IS NOT NULL AND q.client_id <> NEW.client_id) THEN
    RAISE EXCEPTION 'client_locked';
  END IF;
  IF EXISTS (SELECT 1 FROM quotes q WHERE q.job_id = NEW.id AND (q.portal_visible OR q.status IN ('sent', 'accepted'))) THEN
    NEW.client_locked_at := now();
  END IF;
  RETURN NEW;
END $$;

-- A client chosen on the job reaches every document in it. One that came from a document
-- (the trigger below) only fills the empty ones.
CREATE OR REPLACE FUNCTION public.spread_job_client()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
DECLARE t TEXT;
BEGIN
  IF NEW.client_id IS NULL OR NEW.client_id IS NOT DISTINCT FROM OLD.client_id THEN RETURN NEW; END IF;
  FOREACH t IN ARRAY ARRAY['surveys', 'quotes', 'projects'] LOOP
    EXECUTE format('UPDATE public.%I SET client_id = $1 WHERE job_id = $2 AND deleted_at IS NULL AND client_id IS DISTINCT FROM $1 AND (client_id IS NULL OR $3)', t)
      USING NEW.client_id, NEW.id, pg_trigger_depth() = 1;
  END LOOP;
  RETURN NEW;
END $$;

-- A document follows its job's client.
-- The trigger's name sorts after <table>_set_job, so job_id is already there.
CREATE OR REPLACE FUNCTION public.sync_document_client()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_client UUID;
BEGIN
  SELECT c.id INTO v_client FROM jobs j JOIN clients c ON c.id = j.client_id WHERE j.id = NEW.job_id;
  IF v_client IS NOT NULL THEN NEW.client_id := v_client; END IF;
  RETURN NEW;
END $$;

-- The first client put on a document becomes the job's, unless the job's documents already disagree
CREATE OR REPLACE FUNCTION public.adopt_document_client()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.job_id IS NULL OR NEW.client_id IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.client_id IS NOT DISTINCT FROM OLD.client_id THEN RETURN NEW; END IF;
  END IF;
  UPDATE jobs SET client_id = NEW.client_id
  WHERE id = NEW.job_id AND client_id IS NULL AND NOT EXISTS (
    SELECT 1 FROM (
      SELECT client_id FROM surveys  WHERE job_id = NEW.job_id AND deleted_at IS NULL
      UNION ALL SELECT client_id FROM quotes   WHERE job_id = NEW.job_id AND deleted_at IS NULL
      UNION ALL SELECT client_id FROM projects WHERE job_id = NEW.job_id AND deleted_at IS NULL
    ) d WHERE d.client_id <> NEW.client_id);
  RETURN NEW;
END $$;

-- Sending an offer fixes the client
CREATE OR REPLACE FUNCTION public.lock_job_client()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.portal_visible OR NEW.status IN ('sent', 'accepted') THEN
    UPDATE jobs SET client_locked_at = now() WHERE id = NEW.job_id AND client_id IS NOT NULL AND client_locked_at IS NULL;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS jobs_guard_client ON public.jobs;
CREATE TRIGGER jobs_guard_client BEFORE UPDATE OF client_id ON public.jobs FOR EACH ROW EXECUTE FUNCTION public.guard_job_client();
DROP TRIGGER IF EXISTS jobs_spread_client ON public.jobs;
CREATE TRIGGER jobs_spread_client AFTER UPDATE OF client_id ON public.jobs FOR EACH ROW EXECUTE FUNCTION public.spread_job_client();

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['surveys', 'quotes', 'projects'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', t || '_sync_client', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE INSERT OR UPDATE OF client_id, collective_id, job_id ON public.%I FOR EACH ROW EXECUTE FUNCTION public.sync_document_client()', t || '_sync_client', t);
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', t || '_adopt_client', t);
    EXECUTE format('CREATE TRIGGER %I AFTER INSERT OR UPDATE OF client_id ON public.%I FOR EACH ROW EXECUTE FUNCTION public.adopt_document_client()', t || '_adopt_client', t);
  END LOOP;
END $$;

DROP TRIGGER IF EXISTS quotes_lock_client ON public.quotes;
CREATE TRIGGER quotes_lock_client AFTER INSERT OR UPDATE OF status, portal_visible, client_id ON public.quotes FOR EACH ROW EXECUTE FUNCTION public.lock_job_client();

COMMIT;

NOTIFY pgrst, 'reload schema';
