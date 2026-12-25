-- Migration 212: at most one live personal seed document per user and type.
-- Apply manually in the Supabase SQL Editor. The application works with or without it
-- (seedPersonalDocs treats a unique violation as "already seeded").
--
-- Step 1 aborts if duplicates exist. It changes no data. To list them:
--   SELECT 'surveys' AS t, owner_id, count(*) FROM public.surveys
--     WHERE is_seed AND collective_id IS NULL AND deleted_at IS NULL GROUP BY owner_id HAVING count(*) > 1
--   UNION ALL
--   SELECT 'quotes', owner_id, count(*) FROM public.quotes
--     WHERE is_seed AND collective_id IS NULL AND deleted_at IS NULL GROUP BY owner_id HAVING count(*) > 1
--   UNION ALL
--   SELECT 'projects', owner_id, count(*) FROM public.projects
--     WHERE is_seed AND collective_id IS NULL AND deleted_at IS NULL GROUP BY owner_id HAVING count(*) > 1;
-- Resolve by setting is_seed = false on the extra rows (do not delete user documents).

-- 1. Duplicate check
DO $$
DECLARE
  t TEXT;
  n BIGINT;
BEGIN
  FOREACH t IN ARRAY ARRAY['surveys', 'quotes', 'projects'] LOOP
    EXECUTE format(
      'SELECT count(*) FROM (SELECT owner_id FROM public.%I
         WHERE is_seed AND collective_id IS NULL AND deleted_at IS NULL
         GROUP BY owner_id HAVING count(*) > 1) d', t) INTO n;
    IF n > 0 THEN
      RAISE EXCEPTION '% owner(s) have duplicate live personal seeds in %', n, t;
    END IF;
  END LOOP;
END;
$$;

-- 2. Indexes
CREATE UNIQUE INDEX IF NOT EXISTS surveys_one_live_personal_seed
  ON public.surveys (owner_id) WHERE is_seed AND collective_id IS NULL AND deleted_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS quotes_one_live_personal_seed
  ON public.quotes (owner_id) WHERE is_seed AND collective_id IS NULL AND deleted_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS projects_one_live_personal_seed
  ON public.projects (owner_id) WHERE is_seed AND collective_id IS NULL AND deleted_at IS NULL;
