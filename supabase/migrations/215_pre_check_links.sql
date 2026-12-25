-- Migration 215: remember which pre-check a survey, quote or project came from.
-- Run by hand in the Supabase SQL Editor. Adds nullable columns only; no data changes.

ALTER TABLE public.surveys  ADD COLUMN IF NOT EXISTS pre_check_id UUID REFERENCES public.pre_checks(id) ON DELETE SET NULL;
ALTER TABLE public.quotes   ADD COLUMN IF NOT EXISTS pre_check_id UUID REFERENCES public.pre_checks(id) ON DELETE SET NULL;
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS pre_check_id UUID REFERENCES public.pre_checks(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS surveys_pre_check_id_idx  ON public.surveys  (pre_check_id) WHERE pre_check_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS quotes_pre_check_id_idx   ON public.quotes   (pre_check_id) WHERE pre_check_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS projects_pre_check_id_idx ON public.projects (pre_check_id) WHERE pre_check_id IS NOT NULL;

NOTIFY pgrst, 'reload schema';
