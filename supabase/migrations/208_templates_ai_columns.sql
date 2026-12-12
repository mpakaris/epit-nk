-- Migration 208: add source, is_general, quote_count to templates
-- Supports AI-generated template tracking and cross-trade categorisation

ALTER TABLE public.templates
  ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'manual'
    CHECK (source IN ('manual', 'ai_generated', 'duplicated'));

ALTER TABLE public.templates
  ADD COLUMN IF NOT EXISTS is_general BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.templates
  ADD COLUMN IF NOT EXISTS quote_count INTEGER DEFAULT NULL;
-- quote_count: how many uploaded quotes backed this template (confidence indicator, AI-generated only)
