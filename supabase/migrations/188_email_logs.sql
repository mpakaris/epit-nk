-- Email logs: track every system email sent
CREATE TABLE IF NOT EXISTS public.email_logs (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID        REFERENCES public.profiles(id) ON DELETE SET NULL,
  to_email     TEXT        NOT NULL,
  subject      TEXT        NOT NULL,
  template_key TEXT,
  status       TEXT        NOT NULL DEFAULT 'sent',  -- sent | failed
  error_text   TEXT,
  resend_id    TEXT,
  locale       TEXT,
  metadata     JSONB,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.email_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "deny_all_direct_access" ON public.email_logs
  AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false);

CREATE INDEX idx_email_logs_created_at ON public.email_logs (created_at DESC);
CREATE INDEX idx_email_logs_user_id    ON public.email_logs (user_id)
  WHERE user_id IS NOT NULL;
CREATE INDEX idx_email_logs_template   ON public.email_logs (template_key, user_id)
  WHERE template_key IS NOT NULL;
