-- Migration 174: Document weights for RAG retrieval quality
--
-- Adds a weight column (default 1.0) to knowledge_base. The search function
-- divides the cosine distance by weight before ranking, so a higher weight
-- means a chunk ranks higher for the same raw similarity score.
--
-- Weight guidelines (set via scripts/dc-set-weights.mjs):
--   1.2 — MÉVSZ procedural guides, execution manuals, ÉMI irányelvek
--   1.1 — System/application guides, MEP procedure manuals
--   1.0 — Default (regulatory docs, most manufacturer content)
--   0.95 — Single-product TDS (Weber TDS_*, Rigips tds-*)

ALTER TABLE public.knowledge_base ADD COLUMN weight FLOAT NOT NULL DEFAULT 1.0;

-- Rebuild search function: rank by (distance / weight) so heavier docs rank higher.
-- Keeps ef_search=400 fix from migration 173. Must stay VOLATILE for SET LOCAL.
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
LANGUAGE plpgsql VOLATILE
AS $$
BEGIN
  SET LOCAL hnsw.ef_search = 400;

  RETURN QUERY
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
  ORDER BY (kb.content_embedding <=> query_embedding) / kb.weight
  LIMIT match_count;
END;
$$;
