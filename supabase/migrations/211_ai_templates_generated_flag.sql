-- Profile flag: set once when AI template generation succeeds.
-- Prevents re-showing the one-time generator CTA regardless of device/browser.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS ai_templates_generated BOOLEAN NOT NULL DEFAULT FALSE;
