-- =============================================================================
-- Migration 170: Knowledge Base
-- RAG layer 1 — manufacturer technical documents (Knauf, Baumit, Mapei, etc.)
-- Vectorized at ingestion for retrieval-augmented quote generation.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE public.knowledge_base (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  source           TEXT        NOT NULL,                    -- 'knauf' | 'baumit' | 'mapei'
  doc_type         TEXT        NOT NULL,                    -- 'product-data-sheet' | 'catalogue' | etc.
  document_name    TEXT        NOT NULL,
  source_url       TEXT        UNIQUE,                      -- canonical download URL
  external_id      TEXT        UNIQUE,                      -- stable chunk identifier for upserts
  publication_date TEXT,                                    -- e.g. '2024-07'
  file_size_kb     INT,
  page_count       INT,
  downloaded_at    TIMESTAMPTZ,
  ingested_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  content          TEXT,                                    -- full extracted text
  content_embedding vector(512),                           -- text-embedding-3-small, 512 dims
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.knowledge_base ENABLE ROW LEVEL SECURITY;
CREATE POLICY "deny_all_direct_access" ON public.knowledge_base
  AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false);

CREATE INDEX idx_kb_source_doctype    ON public.knowledge_base (source, doc_type);
CREATE INDEX idx_kb_external_id       ON public.knowledge_base (external_id) WHERE external_id IS NOT NULL;
CREATE INDEX idx_kb_content_embedding ON public.knowledge_base
  USING ivfflat (content_embedding vector_cosine_ops) WITH (lists = 100);

-- Vector similarity search function
-- Returns top-k chunks relevant to a query embedding (from text-embedding-3-small)
CREATE OR REPLACE FUNCTION public.knowledge_base_search(
  query_embedding  vector(512),
  match_count      INT     DEFAULT 5,
  filter_source    TEXT    DEFAULT NULL,
  filter_doc_type  TEXT    DEFAULT NULL
)
RETURNS TABLE (
  id            UUID,
  document_name TEXT,
  source        TEXT,
  doc_type      TEXT,
  content       TEXT,
  similarity    FLOAT
)
LANGUAGE sql STABLE
AS $$
  SELECT
    kb.id,
    kb.document_name,
    kb.source,
    kb.doc_type,
    kb.content,
    1 - (kb.content_embedding <=> query_embedding) AS similarity
  FROM public.knowledge_base kb
  WHERE kb.content_embedding IS NOT NULL
    AND (filter_source   IS NULL OR kb.source   = filter_source)
    AND (filter_doc_type IS NULL OR kb.doc_type = filter_doc_type)
  ORDER BY kb.content_embedding <=> query_embedding
  LIMIT match_count;
$$;
