-- =============================================================================
-- Migration 197: Survey entry items — unit price column
-- Stores the per-unit price so the UI can show:
--   122,5 kg × 252 Ft/kg = ~30 865 Ft
-- instead of just the opaque total.
-- =============================================================================

ALTER TABLE public.survey_entry_items
  ADD COLUMN IF NOT EXISTS suggested_unit_price_huf NUMERIC DEFAULT NULL;

COMMENT ON COLUMN public.survey_entry_items.suggested_unit_price_huf IS
  'Per-unit price (HUF) used for the estimate. Total = quantity × this value.';
