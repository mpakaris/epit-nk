-- =============================================================================
-- Migration 227: prices for grouped jobs (one price, the steps listed on the item)
-- Trial with facade insulation and roof covering. Labour only, HUF, estimates from
-- the step prices and published lists. Run after 226. Safe to run twice.
-- =============================================================================

INSERT INTO public.labour_rates (trade, description, unit, rate_huf, sort_order)
SELECT v.trade, v.description, v.unit, v.rate_huf, v.sort_order
FROM (VALUES
  ('homlokzat', 'Homlokzati hőszigetelés EPS lapokkal (10 cm felett)', 'm²', 11000, 1300),
  ('tetőfedő', 'Cserépfedés komplett (fólia, ellenléc, lécezés, cserép)', 'm²', 5900, 1301)
) AS v(trade, description, unit, rate_huf, sort_order)
WHERE NOT EXISTS (
  SELECT 1 FROM public.labour_rates r WHERE r.trade = v.trade AND r.description = v.description
);
