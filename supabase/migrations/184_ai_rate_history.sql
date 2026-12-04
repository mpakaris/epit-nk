-- Tracks every change made to wa_ai_rates so price history is auditable
CREATE TABLE IF NOT EXISTS public.wa_ai_rate_history (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  rate_id        UUID        REFERENCES public.wa_ai_rates(id) ON DELETE SET NULL,
  provider       TEXT        NOT NULL,
  model          TEXT        NOT NULL,
  metric         TEXT        NOT NULL,
  cost_usd_before NUMERIC(20,12),          -- NULL on first insert
  cost_usd_after  NUMERIC(20,12) NOT NULL,
  changed_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  changed_by     UUID        REFERENCES public.profiles(id) ON DELETE SET NULL,
  note           TEXT
);

CREATE INDEX idx_wa_ai_rate_history_rate    ON public.wa_ai_rate_history(rate_id, changed_at DESC);
CREATE INDEX idx_wa_ai_rate_history_changed ON public.wa_ai_rate_history(changed_at DESC);
