-- Per-model AI rate rows so getRateFromMap finds exact matches instead of
-- falling back to the gpt-6-luna generic row (migration 102).
-- Prices from OpenAI standard pricing (December 2026).

INSERT INTO public.wa_ai_rates (provider, model, metric, cost_usd, notes) VALUES

  -- o3 — $2.00 / 1M input, $8.00 / 1M output (reasoning tokens billed at output rate)
  ('openai', 'o3', 'input_tokens',  0.0000020000, '$2.00 / 1M input tokens (o3)'),
  ('openai', 'o3', 'output_tokens', 0.0000080000, '$8.00 / 1M output tokens incl. reasoning (o3)'),

  -- gpt-4.1 — $2.00 / 1M input, $8.00 / 1M output
  ('openai', 'gpt-4.1', 'input_tokens',  0.0000020000, '$2.00 / 1M input tokens (gpt-4.1)'),
  ('openai', 'gpt-4.1', 'output_tokens', 0.0000080000, '$8.00 / 1M output tokens (gpt-4.1)'),

  -- gpt-4.1-mini — $0.40 / 1M input, $1.60 / 1M output
  ('openai', 'gpt-4.1-mini', 'input_tokens',  0.0000004000, '$0.40 / 1M input tokens (gpt-4.1-mini)'),
  ('openai', 'gpt-4.1-mini', 'output_tokens', 0.0000016000, '$1.60 / 1M output tokens (gpt-4.1-mini)'),

  -- gpt-4o — $2.50 / 1M input, $10.00 / 1M output
  ('openai', 'gpt-4o', 'input_tokens',  0.0000025000, '$2.50 / 1M input tokens (gpt-4o)'),
  ('openai', 'gpt-4o', 'output_tokens', 0.0000100000, '$10.00 / 1M output tokens (gpt-4o)'),

  -- gpt-4o-mini — $0.15 / 1M input, $0.60 / 1M output
  ('openai', 'gpt-4o-mini', 'input_tokens',  0.0000001500, '$0.15 / 1M input tokens (gpt-4o-mini)'),
  ('openai', 'gpt-4o-mini', 'output_tokens', 0.0000006000, '$0.60 / 1M output tokens (gpt-4o-mini)'),

  -- text-embedding-3-small — $0.02 / 1M tokens
  ('openai', 'text-embedding-3-small', 'input_tokens',  0.0000000200, '$0.02 / 1M tokens (text-embedding-3-small)'),
  ('openai', 'text-embedding-3-small', 'output_tokens', 0.0000000000, '$0.00 (embeddings have no output tokens)')

ON CONFLICT (provider, model, metric) DO UPDATE
  SET cost_usd   = EXCLUDED.cost_usd,
      notes      = EXCLUDED.notes,
      updated_at = NOW();
