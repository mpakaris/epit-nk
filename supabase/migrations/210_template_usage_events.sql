-- Migration 210: template_usage_events
-- Records every time a template is applied to a quote.
-- Powers contractor analytics: which trades they offer most, avg quote value per trade.

CREATE TABLE IF NOT EXISTS public.template_usage_events (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id     UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  template_id  UUID        NOT NULL REFERENCES public.templates(id) ON DELETE CASCADE,
  quote_id     UUID        REFERENCES public.quotes(id) ON DELETE SET NULL,
  trade        TEXT,       -- denormalized from template at time of use
  event_type   TEXT        NOT NULL DEFAULT 'applied',
  details      JSONB,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.template_usage_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "deny_all_direct_access" ON public.template_usage_events
  AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false);

CREATE INDEX IF NOT EXISTS template_usage_owner_idx
  ON public.template_usage_events (owner_id, created_at DESC);

CREATE INDEX IF NOT EXISTS template_usage_template_idx
  ON public.template_usage_events (template_id);

CREATE INDEX IF NOT EXISTS template_usage_trade_idx
  ON public.template_usage_events (owner_id, trade)
  WHERE trade IS NOT NULL;
