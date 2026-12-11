-- Migration 205 — Add created_by to project_rooms
-- Required for contributor ownership checks: contributors may only
-- edit/delete sections they themselves created.

ALTER TABLE public.project_rooms
  ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_project_rooms_created_by ON public.project_rooms(created_by);
