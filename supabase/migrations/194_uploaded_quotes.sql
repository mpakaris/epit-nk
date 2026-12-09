-- =============================================================================
-- Migration 194: uploaded_quotes
--
-- Stores contractor quotes uploaded by users (past work, PDF imports).
-- Powers two services:
--   Service 1 (personal):  owner_id filter → learn user's own item vocabulary
--   Service 2 (platform):  trade filter, no owner filter → cross-user benchmarking
-- =============================================================================

CREATE TABLE public.uploaded_quotes (
  id                UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id          UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  file_name         TEXT        NOT NULL,
  trade             TEXT,                        -- 'vizes_munka' | 'futes' | 'gaz' | 'kömüves' | etc.
  content           TEXT,                        -- full extracted text from PDF
  content_embedding vector(512),                 -- text-embedding-3-small, 512 dims
  uploaded_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.uploaded_quotes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "deny_all_direct_access" ON public.uploaded_quotes
  AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false);

-- Index for Service 1: fast lookup of one user's quotes
CREATE INDEX idx_uq_owner        ON public.uploaded_quotes (owner_id);
-- Index for Service 2: fast lookup by trade across all users
CREATE INDEX idx_uq_trade        ON public.uploaded_quotes (trade);
CREATE INDEX idx_uq_owner_trade  ON public.uploaded_quotes (owner_id, trade);
-- Vector index for semantic search
CREATE INDEX idx_uq_embedding    ON public.uploaded_quotes
  USING ivfflat (content_embedding vector_cosine_ops) WITH (lists = 50);

-- ── Service 1: personal search ────────────────────────────────────────────────
-- Find this user's own past quotes most similar to a new job description.
CREATE OR REPLACE FUNCTION public.uploaded_quotes_personal_search(
  p_owner_id       UUID,
  query_embedding  vector(512),
  match_count      INT DEFAULT 5
)
RETURNS TABLE (
  id         UUID,
  file_name  TEXT,
  trade      TEXT,
  content    TEXT,
  similarity FLOAT
)
LANGUAGE sql STABLE
AS $$
  SELECT
    uq.id,
    uq.file_name,
    uq.trade,
    uq.content,
    1 - (uq.content_embedding <=> query_embedding) AS similarity
  FROM public.uploaded_quotes uq
  WHERE uq.owner_id = p_owner_id
    AND uq.content_embedding IS NOT NULL
  ORDER BY uq.content_embedding <=> query_embedding
  LIMIT match_count;
$$;

-- ── Service 2: trade benchmark search ─────────────────────────────────────────
-- Find quotes from ALL users for a given trade, most similar to a job description.
-- Used for cross-user benchmarking ("others in this trade also include...").
CREATE OR REPLACE FUNCTION public.uploaded_quotes_trade_search(
  p_trade          TEXT,
  query_embedding  vector(512),
  match_count      INT DEFAULT 10,
  exclude_owner    UUID DEFAULT NULL   -- optionally exclude the requesting user
)
RETURNS TABLE (
  id         UUID,
  file_name  TEXT,
  trade      TEXT,
  content    TEXT,
  similarity FLOAT
)
LANGUAGE sql STABLE
AS $$
  SELECT
    uq.id,
    uq.file_name,
    uq.trade,
    uq.content,
    1 - (uq.content_embedding <=> query_embedding) AS similarity
  FROM public.uploaded_quotes uq
  WHERE (p_trade IS NULL OR uq.trade = p_trade)
    AND (exclude_owner IS NULL OR uq.owner_id <> exclude_owner)
    AND uq.content_embedding IS NOT NULL
  ORDER BY uq.content_embedding <=> query_embedding
  LIMIT match_count;
$$;
