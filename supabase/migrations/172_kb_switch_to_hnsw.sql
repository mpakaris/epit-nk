-- Migration 172: Switch knowledge_base vector index from ivfflat to hnsw
--
-- ivfflat requires the table to have data at CREATE INDEX time to build
-- meaningful cluster centroids. Our index was created on an empty table,
-- so queries for English embeddings returned 0 results (empty clusters).
-- hnsw builds incrementally as data is inserted — no empty-cluster problem.

DROP INDEX IF EXISTS idx_kb_content_embedding;

CREATE INDEX idx_kb_content_embedding ON public.knowledge_base
  USING hnsw (content_embedding vector_cosine_ops);
