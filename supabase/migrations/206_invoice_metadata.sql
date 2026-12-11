-- Migration 206: invoice metadata fields for client billing flow
-- Adds structured invoice data extracted by OCR, approval flow, and send tracking.

ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS invoice_number    TEXT           DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS keltes_datum      DATE           DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS teljesites_datum  DATE           DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS fizetesi_datum    DATE           DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS payment_type      TEXT           DEFAULT NULL
    CHECK (payment_type IN ('eloleg', 'vegszamla', 'reszlet', 'other')),
  ADD COLUMN IF NOT EXISTS invoice_status    TEXT           NOT NULL DEFAULT 'unpaid'
    CHECK (invoice_status IN ('unpaid', 'paid', 'overdue')),
  -- Approval flow: owner-uploaded = auto-approved, member-uploaded = pending
  ADD COLUMN IF NOT EXISTS is_approved       BOOLEAN        NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS approved_by       UUID           DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS approved_at       TIMESTAMPTZ    DEFAULT NULL,
  -- Client send tracking
  ADD COLUMN IF NOT EXISTS sent_to_client_at TIMESTAMPTZ    DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS sent_by           UUID           DEFAULT NULL;

-- Index: owner dashboard query — unpaid invoices by project
CREATE INDEX IF NOT EXISTS idx_invoices_project_status
  ON public.invoices(project_id, invoice_status)
  WHERE deleted_at IS NULL;

-- Index: approval queue — unapproved member invoices per project
CREATE INDEX IF NOT EXISTS idx_invoices_approval
  ON public.invoices(project_id, is_approved)
  WHERE deleted_at IS NULL AND is_approved = false;
