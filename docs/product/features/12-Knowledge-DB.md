# Knowledge database

A vector search index over trade documents. **There is no user-facing search or question screen.**

## What it does

- Gives background context to AI generation (quote items, survey pricing, template generation).
- Direct search (`POST /api/knowledge-base/search`) is superadmin only.
- Retrieval is balanced across sources.

If results are poor, check `hnsw.ef_search` in the search function (migration 173).

Sources and pipeline: [knowledge-base-sources.md](../../architecture/knowledge-base-sources.md) and [knowledge and pricing databases](../../architecture/knowledge-and-pricing-db.md).
