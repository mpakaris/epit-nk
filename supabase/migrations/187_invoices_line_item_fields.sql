-- Migration 187: add line-item detail fields to invoices
-- Allows manual invoice entries to store quantity, unit and unit_price
-- (like quote entries). Nullable so all existing photo-scanned rows are
-- unaffected. value_huf stays the authoritative total; quantity × unit_price
-- is informational / used by the UI to auto-compute value_huf.

ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS quantity   NUMERIC       DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS unit       TEXT          DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS unit_price NUMERIC       DEFAULT NULL;
