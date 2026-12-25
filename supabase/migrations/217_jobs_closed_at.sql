-- Migration 217: a project card can be closed and reopened.
-- Run by hand in the Supabase SQL Editor, before the code that uses it is deployed. Safe to run twice.

ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ DEFAULT NULL;

NOTIFY pgrst, 'reload schema';
