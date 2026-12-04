-- Add voice_notes JSONB column to survey_entries for per-section transcript storage
ALTER TABLE public.survey_entries ADD COLUMN IF NOT EXISTS voice_notes JSONB DEFAULT '[]'::jsonb;
