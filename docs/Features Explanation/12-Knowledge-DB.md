# Knowledge Database — Tudásbázis

## What it is
A vector-search knowledge base built from trade-specific documents (regulations, technical guides, product specifications). Contractors can query it in natural language to get answers grounded in authoritative sources — without leaving the app.

## The problem it solves
Contractors frequently need to look up technical specifications, building regulations, or product installation requirements. This information is scattered across PDFs, manufacturer websites, and government portals. The Knowledge DB makes it instantly searchable and queryable.

## Key functionality

- **Natural language search** — ask a question in plain Hungarian (e.g. "What is the minimum pipe gradient for drainage?"); the system retrieves relevant passages and synthesises an answer.
- **Source-balanced retrieval** — results are drawn across multiple source documents, not just the best-matching single document.
- **Source attribution** — every answer links back to the original document and passage.
- **Trade-specific sources** — currently covers plumbing, electrical, tiling, and general construction regulations.
- **RAG architecture** — Retrieval-Augmented Generation: vector search (pgvector) finds relevant chunks, LLM synthesises the answer.

## Availability

| Tier | Access |
|---|---|
| Free | ❌ |
| Basic | ❌ |
| Trial / Premium | ✅ |

## Technical notes
- Vector search at `POST /api/knowledge-base/search` (superadmin only for direct access).
- HNSW index with `ef_search = 400` (see migration 173) for quality retrieval across sources.
- Sources documented in `docs/Technical Documentation/knowledge-base-sources.md`.
