-- Track when a diary entry was first shared with the client so we
-- only send the portal notification email once (even if toggled off/on later).
ALTER TABLE public.diary_entries
  ADD COLUMN IF NOT EXISTS portal_notified_at TIMESTAMPTZ DEFAULT NULL;
