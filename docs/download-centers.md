# Download Centers — Knowledge Base Sources

Living document. Every source we've investigated is documented here with its
exact scraping strategy, so we never have to re-research a site from scratch.

**To add a new source:**
1. Research the site structure (pagination, file formats, CF protection)
2. Add an entry below using the same template
3. Add to `scripts/sources.json`
4. Run `node scripts/dc-discover.mjs {key}`

---

## Pipeline overview

```
dc-discover  →  scripts/manifests/{source}.json   (URL list + metadata)
dc-download  →  knowledgebasis/{folder}/PDF/       (local PDFs)
dc-extract   →  knowledgebasis/{folder}/*.md       (extracted text)
dc-embed     →  Supabase knowledge_base            (vectors)
dc-status    →  terminal overview
```

```bash
node scripts/dc-discover.mjs {source}        # build URL manifest
node scripts/dc-download.mjs {source}        # extract text via Firecrawl
node scripts/dc-extract-local.mjs {source}   # extract text from local PDFs (pdfplumber)
node scripts/dc-embed.mjs {source}           # embed into Supabase
node scripts/dc-status.mjs                   # review before ingesting
```

---

## Sources

---

### knauf
- **Name:** Knauf HU
- **Base URL:** https://knauf.com/hu-HU/tools/download-center
- **Language:** Hungarian
- **CF protected:** Yes — Cloudflare Bot Management blocks headless browsers
- **Pagination:** JavaScript "Load more" (20 items/page) — no URL offset
- **Asset download URLs:** `https://knauf.com/api/download-center/v1/assets/{uuid}?download=true&country=hu&locale=hu-HU&tenant=knauf`
- **Archive (bulk) URL:** `https://knauf.com/api/download-center/v1/archive?country=hu&filename=Archive_{timestamp}&tenant=knauf` — session-scoped, not reusable
- **Document type filter URL pattern:**
  `?documentTypes%5B0%5D={slug}&language%5B0%5D=hu`
- **Known working slugs:**

  | Slug | Hungarian label | Count |
  |---|---|---|
  | `product-data-sheet` | Termék adatlap | 210 |
  | `catalogue` | Katalógus / Építési rendszer adatlap | 48 |
  | `technical-information` | Műszaki információ | 6 (mostly ZIPs) |

- **Scraping strategy:**
  Use the **Firecrawl agent** to click "Mutasd tovább" until all items load, then extract all download links. Direct URL scraping returns only the first 20 items.
  ```
  firecrawl_agent → click Load more until "210 from 210 Elemek" → extract rows
  ```
- **PDF download:** CF blocks direct binary download. Use Firecrawl v2 scrape with `parsers: ['pdf']` to extract text. Store source_url in DB for user-facing "open PDF" link.
- **ZIP files:** Some technical-information items are ZIPs containing PDFs. Download manually from browser, unzip locally, then run `dc-extract-local.mjs`.
- **Local extraction:** Use `pdfplumber` (Python) — better table preservation than pdfjs-dist.
- **Status:** ✅ Complete
  - 399 PDFs in `knowledgebasis/1_Knauf/PDF/`
  - 447 MD files in `knowledgebasis/1_Knauf/`
  - 1,501 vectors in `knowledge_base` table

---

### mapei
- **Name:** Mapei HU
- **Base URLs:**
  - Technical docs: `https://www.mapei.com/hu/hu/eszkozok-es-letoltes/muszaki-dokumentacio`
  - Solutions: `https://www.mapei.com/hu/hu/termekek-es-megoldasok/megoldasok`
- **Language:** Hungarian
- **CF protected:** No — Firecrawl scrapes cleanly
- **Document CDN:** `mapeimedia.hu` and `www.mapeimedia.hu` (separate domain)

#### Source A — Technical Documentation Center (priority)
- **URL:** `https://www.mapei.com/hu/hu/eszkozok-es-letoltes/muszaki-dokumentacio`
- **Pagination:** URL-based: `?page=2` ... `?page=10` (12 items/page, ~116 total)
- **Document types:** Kézikönyvek · Műszaki segédletek · Termékinformáció · Választási segédlet
- **Two file formats:**
  1. **Direct PDF:** URL ends in `.pdf` on `www.mapeimedia.hu`
     → Firecrawl `parsers: ['pdf']` extracts text directly
     → Example: `https://www.mapeimedia.hu/muszaki-dokumentaciok/Termekvalaszto_segedlet_A4_2026_06_hu_web.pdf`
  2. **HTML flipbook viewer:** URL has no `.pdf` extension on `mapeimedia.hu`
     → Rendered as HTML5 interactive page-flip viewer
     → Try appending `.pdf` to get the underlying file: `{url}.pdf`
     → If that fails, scrape the HTML page — text may be accessible with longer `waitFor`
     → Example: `https://mapeimedia.hu/muszaki-dokumentaciok/HOMLOKZATI_HOSZIGETELES_FALBEVONATOK_web_approved`
- **Scraping strategy:**
  ```
  Firecrawl scrape pages 1–10 (URL pagination, 10 calls) → collect all document URLs
  For each URL:
    if .pdf → Firecrawl parsers:['pdf'] → extract text
    else    → try {url}.pdf first, then scrape HTML with waitFor:3000
  ```
- **Status:** 🟡 Discovery in progress (Firecrawl agent running)
  - Manifests: `scripts/manifests/mapei.json` (pending)
  - Local folder: `knowledgebasis/2_Mapei/`

#### Source B — Solution Pages (secondary, ~350 solutions)
- **URL pattern:** `https://www.mapei.com/hu/hu/termekek-es-megoldasok/megoldasaink/megoldas-reszletes-informacioi/{solution-slug}`
- **Content:** Layer-by-layer system descriptions (HTML, directly extractable) + product lists
- **Documentation download:** AJAX-triggered ZIP per solution — not scriptable
- **Strategy:** Scrape the HTML content of each solution page (product layers visible in HTML) — no ZIP needed for RAG
- **Deduplication:** Many products appear across multiple solutions. Deduplicate by product name after ingestion.
- **Status:** ❌ Not started

---

### baumit
- **Name:** Baumit HU
- **Base URL:** *(not yet researched — add URL here)*
- **Language:** Hungarian
- **CF protected:** *(unknown)*
- **Priority:** 🔴 High — ETICS, exterior plaster, masonry mortars missing from KB
- **Strategy:** *(research needed)*
- **Status:** ❌ Not started

**Research checklist when you get to Baumit:**
- [ ] Find main products/downloads page
- [ ] Check for pagination type (URL vs JS)
- [ ] Check if CF protected (try direct curl first)
- [ ] Identify document type slugs
- [ ] Check if assets are direct PDFs or behind a viewer
- [ ] Note any login/registration requirements

---

### mapei-weber *(future)*
- **Name:** Weber HU (Saint-Gobain)
- **Base URL:** *(not yet researched)*
- **Priority:** 🟡 Medium — exterior renders, floor screeds
- **Status:** ❌ Not started

---

### rockwool *(future)*
- **Name:** Rockwool HU
- **Base URL:** *(not yet researched)*
- **Priority:** 🟡 Medium — alternative insulation products
- **Status:** ❌ Not started

---

## Coverage tracker

| Source | Folder | Docs | Vectors | Status |
|---|---|---|---|---|
| knauf | `1_Knauf/` | 447 MD | 1,501 | ✅ Done |
| mapei | `2_Mapei/` | — | — | 🟡 In progress |
| baumit | `3_Baumit/` | — | — | ❌ Not started |

---

## Lessons learned

### Cloudflare Bot Management
Sites using CF Bot Management (not just basic CF) block:
- Headless Playwright (even with stealth)
- Direct curl/fetch with browser headers
- Python requests

**What works:** Firecrawl (they handle CF internally).
**Binary PDF download:** Also blocked. Use Firecrawl `parsers:['pdf']` for text extraction. Store `source_url` in DB for user browser access.

### JS-only pagination ("Load more")
Knauf and similar sites use AJAX "Load more" — URL doesn't change.
**Fix:** Use `firecrawl_agent` to click the button until all items load. 1 agent job = all items. Much cheaper than guessing URL patterns.

### HTML5 flipbook viewers (mapeimedia.hu style)
Some manufacturers serve documents as interactive page-flip viewers (monitor CMS).
**Fix:** Try appending `.pdf` to the URL first. If that fails, scrape with longer `waitFor`.

### ZIP archives containing PDFs
Some sources bundle PDFs inside ZIP files (Knauf technical-information, etc.).
**Fix:** Download ZIPs manually from browser, unzip locally, run `dc-extract-local.mjs`.

### pdfplumber vs pdfjs-dist
- **pdfplumber** (Python): preserves tables, correct column order, handles special chars ✅
- **pdfjs-dist** (Node.js): drops tables, jumbles multi-column text ❌
Always use pdfplumber for local PDF text extraction.

### Embedding dimensions
We use **512 dimensions** (`text-embedding-3-small` with `dimensions: 512`) for all vectors.
This matches the existing pricing DB setup and halves storage vs 1536.
OpenAI env var: `OPEN_AI_OCR_KEY`.
