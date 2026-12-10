-- Group related LLM calls that belong to the same user-triggered process
ALTER TABLE public.wa_ai_usage
  ADD COLUMN IF NOT EXISTS session_id UUID DEFAULT NULL;

CREATE INDEX IF NOT EXISTS idx_wa_ai_usage_session_id
  ON public.wa_ai_usage(session_id)
  WHERE session_id IS NOT NULL;
