-- History of the regression test runs, shown in /superadmin/tests.
-- Written only by scripts/record-test-run.mjs (service role); runs older than six months are removed there.

CREATE TABLE IF NOT EXISTS public.test_runs (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  number       BIGINT GENERATED ALWAYS AS IDENTITY,
  kind         TEXT NOT NULL CHECK (kind IN ('e2e', 'unit')),
  environment  TEXT NOT NULL CHECK (environment IN ('local', 'live')),
  run_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  commit_sha   TEXT,
  branch       TEXT,
  dirty        BOOLEAN NOT NULL DEFAULT false,
  app_version  TEXT,
  note         TEXT,
  totals       JSONB NOT NULL,
  source_key   TEXT UNIQUE,             -- hash of an imported result file, against a second import
  completed_at TIMESTAMPTZ              -- set when all results are in; other runs are not shown
);

CREATE TABLE IF NOT EXISTS public.test_results (
  run_id   UUID NOT NULL REFERENCES public.test_runs(id) ON DELETE CASCADE,
  case_id  TEXT NOT NULL,
  position INTEGER NOT NULL,
  area     TEXT,
  title    TEXT NOT NULL,
  expected TEXT,
  status   TEXT NOT NULL CHECK (status IN ('pass', 'fail', 'blocked', 'skipped', 'todo')),
  note     TEXT,
  PRIMARY KEY (run_id, case_id)
);

ALTER TABLE public.test_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.test_results ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "deny_all_direct_access" ON public.test_runs;
CREATE POLICY "deny_all_direct_access" ON public.test_runs AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false);
DROP POLICY IF EXISTS "deny_all_direct_access" ON public.test_results;
CREATE POLICY "deny_all_direct_access" ON public.test_results AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false);

REVOKE ALL ON public.test_runs, public.test_results FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.test_runs, public.test_results TO service_role;

CREATE INDEX IF NOT EXISTS idx_test_runs_kind ON public.test_runs (kind, environment, run_at DESC);
