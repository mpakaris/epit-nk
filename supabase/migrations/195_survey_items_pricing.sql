-- =============================================================================
-- Migration 195: Survey entry items — pricing columns
-- Stores AI-estimated material price (HUF) looked up from pricing_products.
-- Null = no price data found (graceful fallback, never crashes).
-- =============================================================================

ALTER TABLE public.survey_entry_items
  ADD COLUMN IF NOT EXISTS suggested_price_huf NUMERIC DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS is_price_estimated   BOOLEAN DEFAULT TRUE;

COMMENT ON COLUMN public.survey_entry_items.suggested_price_huf IS
  'AI-estimated total price (HUF) = quantity × unit price from pricing_products. NULL when no match found.';
COMMENT ON COLUMN public.survey_entry_items.is_price_estimated IS
  'TRUE when price was set by automated lookup; FALSE when manually entered by user.';
