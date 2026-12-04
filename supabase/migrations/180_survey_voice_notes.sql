-- Add voice_notes JSONB column to surveys for AI-assisted survey creation flow
ALTER TABLE public.surveys ADD COLUMN IF NOT EXISTS voice_notes JSONB DEFAULT '[]'::jsonb;
