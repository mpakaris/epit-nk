# Knowledge base and material price database

Two separate datasets. "Pricing" here means material prices, not subscription prices ([/PRICING.md](../../PRICING.md)). Both are managed by superadmin; neither has a user-facing screen of its own.

## Knowledge base (RAG)

Manufacturer documents and building rules in `knowledge_base` (vector 512, HNSW). Sources and URLs: [knowledge-base-sources](knowledge-base-sources.md).

`POST /api/knowledge-base/search` (superadmin only): one global search over a pool of `max(50, match_count * 5)`, ranked by distance divided by document weight, then capped at 4 chunks per source and 2 per document. An answer is written by `gpt-4o-mini`.

- **`knowledge_base_search` must stay `VOLATILE`** with `SET LOCAL hnsw.ef_search = 400` (173, 174). With the default of 40, filtered sources return nothing.
- Weights (up to 1.2 for procedural guides): migration 174, `scripts/dc-set-weights.mjs`.
- Large multi-topic PDFs make diluted chunks; re-chunk smaller if retrieval is poor.

### Pipeline

```
dc-discover  → scripts/manifests/{source}.json
dc-download  → text via Firecrawl (Cloudflare-protected sources)
dc-extract-local → text from local PDFs (pdfplumber, keeps tables)
dc-embed     → chunk 6000/400, text-embedding-3-small, upsert
dc-status    → overview
```

To add a source: put PDFs in `knowledgebasis/<N>_Name/PDF/`, add the key to the folder map in `dc-extract-local.mjs` and `dc-embed.mjs`, run both, record the URLs. The search route needs no change. Strip null bytes and lone surrogates from extracted text before embedding.

## Material price database

Tables `pricing_*` (169; pack sizes in 200). Code `src/lib/pricing/`, routes `api/pricing/{products,probe,scrape,runs,enrich,bom-poc}` (superadmin only), page `/superadmin/pricing-db`.

```
adapter → normalize (category, unit, brand tier) → upsert → history on price change → embed
```

- Run by hand: `npm run scrape`, `npm run scrape:<source>`, `npm run embed:pricing`. **No cron is scheduled** (`vercel.json`).
- `embedding` is `vector(512)`; full-text uses the `simple` configuration.
- Used by: survey and quote item pricing (`lib/surveyPricing.js`), template product search, the BOM proof of concept (`gpt-4o`).
- `pricing_bom_cache` and `pricing_basket_index` exist but are unused.

### Adapters

| Source | Note |
|---|---|
| praktiker | public REST API, `perPage=100`; 422/429 under load, retry with 15 s / 30 s backoff, about 1 request per second |
| bauhaus | Open Graph price tags; sitemaps blocked (403), about 40 products per category URL |
| epitoanyag, kezertuzep, ujhaz, marteam, gepesz, aversepitoanyag | plain fetch; kezertuzep discovers through its sitemap |

Extraction traps for plain-fetch adapters: `itemprop` markup, sitemap filtering, units and stock hidden in HTML, HUF decimal comma.

Other stores (merkapt, anda, winkler and more) were only researched; details in `docs/archive/materialpricing.md`. 1000volt is bot-blocked. Regional-only shops were skipped on purpose (small price variation).

**Open question:** whether robots.txt and terms of service allow this scraping has not been checked.

### Not built

Per-location stock use, "cheapest overall / one store / best quality" quote modes, price history views and a construction cost index.
