-- A change the AI proposes to an existing survey item, waiting for accept or reject.
ALTER TABLE public.survey_entry_items
  ADD COLUMN IF NOT EXISTS proposed_change JSONB
  CHECK (proposed_change IS NULL OR proposed_change->>'action' IN ('remove', 'update'));
