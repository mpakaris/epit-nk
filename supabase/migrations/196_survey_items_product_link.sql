-- =============================================================================
-- Migration 196: Survey entry items — product link columns
-- Mirrors the quote_entries product-link pattern (migrations 177 + 178).
-- Lets contractors see which specific product was matched for the price
-- estimate and optionally swap it for a different one.
-- =============================================================================

ALTER TABLE public.survey_entry_items
  ADD COLUMN IF NOT EXISTS pricing_product_id        UUID DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS pricing_product_name      TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS pricing_product_url       TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS pricing_product_image_url TEXT DEFAULT NULL;
