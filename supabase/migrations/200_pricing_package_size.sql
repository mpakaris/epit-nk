-- Migration 200: extract package size from product names into structured columns
-- Solves unit normalisation: "db"-priced products get per-kg / per-l price computed
-- from the extracted size instead of hoping the name regex matches at query time.

ALTER TABLE public.pricing_products
  ADD COLUMN IF NOT EXISTS package_size_kg NUMERIC,
  ADD COLUMN IF NOT EXISTS package_size_l  NUMERIC;

-- ── Backfill kg ───────────────────────────────────────────────────────────────
-- Matches: "25 kg", "25kg", "25,5 kg", "25.5kg" (case-insensitive)
UPDATE public.pricing_products
SET package_size_kg = replace(
      (regexp_match(name, '(\d+[,.]?\d*)\s*kg', 'i'))[1],
      ',', '.'
    )::NUMERIC
WHERE price_unit = 'db'
  AND name ~* '\d+[,.]?\d*\s*kg'
  AND package_size_kg IS NULL;

-- ── Backfill l ────────────────────────────────────────────────────────────────
-- Matches: "5 l", "5l", "5,5 l", "10 liter" — but NOT words like "lapát" (spade)
-- \m / \M = word boundary in Postgres ERE
UPDATE public.pricing_products
SET package_size_l = replace(
      (regexp_match(name, '(\d+[,.]?\d*)\s*(?:liter|litre|l\M)', 'i'))[1],
      ',', '.'
    )::NUMERIC
WHERE price_unit = 'db'
  AND name ~* '\d+[,.]?\d*\s*(?:liter|litre|l\M)'
  AND package_size_l IS NULL;

-- Index to make future joins fast if needed
CREATE INDEX IF NOT EXISTS pricing_products_pkg_kg ON public.pricing_products (package_size_kg) WHERE package_size_kg IS NOT NULL;
CREATE INDEX IF NOT EXISTS pricing_products_pkg_l  ON public.pricing_products (package_size_l)  WHERE package_size_l  IS NOT NULL;
