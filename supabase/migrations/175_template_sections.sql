-- Migration 175: Template sections + pricing product links
-- =============================================================================
-- Adds structured sections to template entries and an optional reference link
-- to the pricing products DB (used as an example/reference price, not a hard
-- dependency — entry keeps its own suggested_price_huf regardless).
-- =============================================================================

-- ── 1. Section field on template_entries ──────────────────────────────────────
-- Fixed 6-section taxonomy. Default is 'fo_munka' so existing entries are
-- grouped there automatically without breaking anything.

ALTER TABLE public.template_entries
  ADD COLUMN IF NOT EXISTS section TEXT NOT NULL DEFAULT 'fo_munka';

-- Soft constraint — we validate in app code, not DB, so future keys can be
-- added without a schema migration.
COMMENT ON COLUMN public.template_entries.section IS
  'One of: bontas | terulet_elokezes | aljzat_elokezes | fo_munka | takaritas | befejezas';

-- ── 2. Custom section names on templates ──────────────────────────────────────
-- JSONB map of { section_key: custom_name }.
-- Only renamed sections need an entry — UI falls back to platform defaults.
-- e.g. { "fo_munka": "Csempézés", "bontas": "Teljes Bontás" }

ALTER TABLE public.templates
  ADD COLUMN IF NOT EXISTS section_names JSONB DEFAULT NULL;

COMMENT ON COLUMN public.templates.section_names IS
  'User-overridden section display names. NULL keys fall back to TEMPLATE_SECTIONS defaults in code.';

-- ── 3. Pricing product reference on template_entries ─────────────────────────
-- Optional link to a pricing_products row used as a reference/example price.
-- SET NULL on delete: if the product is removed from the pricing DB the entry
-- is unaffected — it keeps its own suggested_price_huf.
-- pricing_product_name is a snapshot at link time (name may change later).

ALTER TABLE public.template_entries
  ADD COLUMN IF NOT EXISTS pricing_product_id UUID
    REFERENCES public.pricing_products(id) ON DELETE SET NULL;

ALTER TABLE public.template_entries
  ADD COLUMN IF NOT EXISTS pricing_product_name TEXT DEFAULT NULL;

COMMENT ON COLUMN public.template_entries.pricing_product_id IS
  'Reference product from pricing DB — example only ("pl. Mapei Kerabond"). Price on this entry is authoritative.';

COMMENT ON COLUMN public.template_entries.pricing_product_name IS
  'Snapshot of product name at time of linking, preserved if product is later deleted.';

-- ── 4. Index for reverse lookup ───────────────────────────────────────────────
-- Useful to answer "which templates reference this product?"

CREATE INDEX IF NOT EXISTS template_entries_pricing_product_id_idx
  ON public.template_entries (pricing_product_id)
  WHERE pricing_product_id IS NOT NULL;
