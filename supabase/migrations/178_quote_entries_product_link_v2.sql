-- Persist product image + URL so the linked-product badge renders
-- correctly when reopening an existing entry.
ALTER TABLE public.quote_entries
  ADD COLUMN IF NOT EXISTS pricing_product_image_url TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS pricing_product_url        TEXT DEFAULT NULL;
