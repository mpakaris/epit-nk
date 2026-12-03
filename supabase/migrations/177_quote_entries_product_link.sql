-- Add product link fields to quote_entries so the client portal can show
-- the exact product the contractor plans to use.
ALTER TABLE public.quote_entries
  ADD COLUMN IF NOT EXISTS pricing_product_id   UUID    DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS pricing_product_name TEXT    DEFAULT NULL;
