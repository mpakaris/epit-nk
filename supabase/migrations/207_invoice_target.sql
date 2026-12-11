-- Migration 207: distinguish project cost invoices from client invoices
-- 'cost'   = internal expense (materials, tools, labour receipts)
-- 'client' = invoice issued to the client for billing

ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS invoice_target TEXT NOT NULL DEFAULT 'cost'
    CHECK (invoice_target IN ('cost', 'client'));

CREATE INDEX IF NOT EXISTS idx_invoices_target
  ON public.invoices(project_id, invoice_target)
  WHERE deleted_at IS NULL;
