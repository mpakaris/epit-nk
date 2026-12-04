-- Extend wa_ai_usage for web app AI call tracking
-- phone_number was WA-only; web calls set it null
ALTER TABLE public.wa_ai_usage
  ALTER COLUMN phone_number DROP NOT NULL;

ALTER TABLE public.wa_ai_usage
  ADD COLUMN IF NOT EXISTS source        TEXT NOT NULL DEFAULT 'whatsapp',
  ADD COLUMN IF NOT EXISTS entity_type   TEXT,          -- 'survey' | 'quote' | 'invoice' | null
  ADD COLUMN IF NOT EXISTS entity_id     UUID,
  ADD COLUMN IF NOT EXISTS prompt_text   TEXT,          -- truncated to 8 000 chars
  ADD COLUMN IF NOT EXISTS response_text TEXT;          -- truncated to 4 000 chars

-- Mark existing rows as WhatsApp source (default already set for new rows)
UPDATE public.wa_ai_usage SET source = 'whatsapp' WHERE source = 'whatsapp';

CREATE INDEX IF NOT EXISTS idx_wa_ai_usage_source    ON public.wa_ai_usage(source, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wa_ai_usage_entity    ON public.wa_ai_usage(entity_type, entity_id) WHERE entity_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_wa_ai_usage_user_web  ON public.wa_ai_usage(user_id, source, created_at DESC);
