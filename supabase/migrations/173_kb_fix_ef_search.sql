-- Migration 173: Fix HNSW ef_search for per-source filtered queries
--
-- Problem: HNSW default ef_search=40 means only 40 candidates are examined
-- globally before applying WHERE source=X. With 3,700+ vectors and 8 sources,
-- sources whose content isn't in the global top-40 for a given query return
-- zero results (e.g. mapei returns nothing for waterproofing queries because
-- gep/teka chunks dominate the top-40).
--
-- Fix: set ef_search=400 locally inside the function. At current KB size
-- (~3,700 rows, 512 dims) this is still <5ms and guarantees every source
-- gets a meaningful candidate pool.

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
  -- Examine 400 HNSW candidates before applying source/doctype filters.
  -- Prevents filtered sources from returning zero results when their chunks
  -- don't appear in the global top-40.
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
  ORDER BY kb.content_embedding <=> query_embedding
  LIMIT match_count;
END;
$$;
