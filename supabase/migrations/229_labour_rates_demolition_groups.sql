-- =============================================================================
-- Migration 229: bathroom demolition as groups; vague rows off
-- Prices are the sums / values of rows already in the list. Run after 228.
-- Safe to run twice.
-- =============================================================================

INSERT INTO public.labour_rates (trade, description, unit, rate_huf, sort_order, steps)
SELECT v.trade, v.description, v.unit, v.rate_huf, v.sort_order, v.steps
FROM (VALUES
  ('kőműves', 'Fürdőszoba szaniterek bontása (kád, WC, mosdó)', 'alk', 36000, 1500, ARRAY['Kád bontása', 'WC bontása', 'Mosdó bontása']),
  ('kőműves', 'Fal- és padlóburkolat bontása', 'm²', 3500, 1501, ARRAY['Falicsempe bontása', 'Padlóburkolat bontása'])
) AS v(trade, description, unit, rate_huf, sort_order, steps)
WHERE NOT EXISTS (
  SELECT 1 FROM public.labour_rates r WHERE r.trade = v.trade AND r.description = v.description
);

-- "Insulation labour" and "Demolition labour" match almost anything and beat the specific rows
UPDATE public.labour_rates SET is_active = false
WHERE trade = 'kőműves' AND description IN ('Szigetelés munkadíj', 'Bontás munkadíj');
