-- Migration 232: a pre-check started by a visitor on the contractor's public website.
-- One enquiry can start one pre-check; the unique index is what enforces it.
ALTER TABLE public.pre_checks
  ADD COLUMN IF NOT EXISTS website_lead_id UUID REFERENCES public.website_contact_leads(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS pre_checks_website_lead_idx
  ON public.pre_checks (website_lead_id) WHERE website_lead_id IS NOT NULL;

NOTIFY pgrst, 'reload schema';
