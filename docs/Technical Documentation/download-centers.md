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
- **Language:** Hungarian (documents are HU/EN mixed)
- **CF protected:** No — `mapei.com` returns 403 on direct curl, but NOT Cloudflare. Firecrawl bypasses it cleanly.
- **CDN:** `cdnmedia.mapei.com` — **no protection at all**, direct curl works fine
- **Document viewer CDN:** `mapeimedia.hu` / `www.mapeimedia.hu` — flipbook viewer, see below
- **Firecrawl rate limit:** Free tier = ~10 requests/minute. Use 6s delay between calls.
- **PDF null bytes:** Mapei PDFs extracted with pdfplumber often contain null bytes (`\x00`) and lone surrogates. Strip before embedding:
  ```js
  content.replace(/\x00/g, '').replace(/[\uD800-\uDFFF]/g, '')
  ```
  Already handled in `dc-extract-local.mjs` output but check if re-extracting.

---

#### Source A — Product TDS PDFs via Product Pages (PRIMARY — best quality)

This is the best source. Each product page exposes a direct Hungarian TDS PDF on `cdnmedia.mapei.com`.

**Product list:** 1,128 products at `/termeklista` — URL pagination `?page=2..113` (10/page)

**Product page URL:** `https://www.mapei.com/hu/hu/termekek-es-megoldasok/termeklista/termek-reszletei/{slug}`

**TDS PDF URL pattern on product page:**
```
cdnmedia.mapei.com/docs/librariesprovider20/products-documents/1_{code}_{slug}_hu-hu_{hash}.pdf
```
- Document number `1_` = Technical Data Sheet (HU) ← **what we want**
- Document number `2_` = Safety Data Sheet — skip
- Document number `3_` = Declaration of Performance — skip
- Hash in URL means you CANNOT guess it — must scrape the product page to get it
- Once you have the URL → download free with curl from `cdnmedia.mapei.com`

**Product subcategory listing URLs** (use these to collect product slugs by category):
```
/termeklista/{line-slug}/{category-slug}/{subcategory-slug}
```
Each page shows all products in that subcategory with direct `/termek-reszletei/{slug}` links.

**Residential construction subcategories already scraped** (product slugs collected):

| Subcategory URL suffix | Products collected |
|---|---|
| `.../hidegburkolas-.../fugazohabarcsok/cementkotesu-habarcsok` | keracolor-ff-flex, keracolor-gg, keracolor-rustic, keracolor-sf, ultracolor-plus |
| `.../hidegburkolas-.../ragasztok/c2-cementkotesu-ragasztok` | adesilex-p4/p7/p7-extra/p9/p9-express/p10, kerabond-t-plus, keraflex |
| `.../hidegburkolas-.../ragasztok/konnyusulyu-ragasztok` | ultralite-s1-flex, ultralite-s2-flex, ultralite-s2-flex-quick |
| `.../vizszigeteles/.../cementkotesu-rugalmas-bevonatok` | mapelastic-turbo, monolastic, monolastic-turbo |
| `.../esztrichek-.../padlosimito-vegyuletek/oenteruelo-simito-vegyueletek` | novoplan-220, novoplan-maxi, planitex-basic, planitex-s, ultraplan, ultraplan-contract, ultraplan-ec20 |
| `.../esztrichek-.../adhezios-promoter-primerek` | eco-prim-grip-plus/t-easy/t-plus/t-pro, planicrete, primer-g, primer-kl |

**Subcategories NOT YET scraped** (high priority for next session):

| Subcategory | Line slug prefix |
|---|---|
| `ragasztok/standard-cementkotesu-ragasztok` | hidegburkolas-keramia-es-termeszetes-koburkolatok-beepitese |
| `ragasztok/specialis-ragasztok` | hidegburkolas-keramia-es-termeszetes-koburkolatok-beepitese |
| `fugazohabarcsok/epoxi-habarcsok` | hidegburkolas-keramia-es-termeszetes-koburkolatok-beepitese |
| `furdoszobak-es-nedves-helyisegek/vizszigetelo-membranok` | vizszigeteles |
| `furdoszobak-es-nedves-helyisegek/felhasznalasra-kesz-termekek` | vizszigeteles |
| `padlosimito-vegyuletek/vekony-simito-vegyueletek` | esztrichek-es-padloaljzatok-elokeszitese |
| `simitohabarcsok` | vakolatok-agyazohabarcsok-es-simitohabarcsok |
| `belteri-festekek` | vedo-es-dekoracios-falbevonatok |
| `kulso-festekek-es-bevonatok` | vedo-es-dekoracios-falbevonatok |

**Script to add more products** (`/tmp/mapei-tds-download.mjs` — see git history or recreate):
```
1. Scrape subcategory URL with Firecrawl → collect termek-reszletei/{slug} links
2. For each slug, Firecrawl product page → extract 1_*.pdf link from links array
3. curl download from cdnmedia.mapei.com (free, no auth)
4. Run dc-extract-local.mjs mapei → pdfplumber extraction
5. Run dc-embed.mjs mapei → embed new files only (skips already-in-DB)
```

---

#### Source B — Technical Documentation Center (guides & handbooks)

- **URL:** `https://www.mapei.com/hu/hu/eszkozok-es-letoltes/muszaki-dokumentacio`
- **Pagination:** URL-based `?page=1..10` (12 items/page, 117 total)
- **Already downloaded (7 direct PDFs on cdnmedia.mapei.com):**
  - `mapei-megoldasok-EN.pdf` — 61-page solutions guide covering all use cases ← very valuable
  - `termekvalaszto-hideg-melegburkolat.pdf` — product selector for tile/warm floors
  - `szamitasi-utmutato-hu.pdf` — calculation guide (HU)
  - `utmutato-ragasztoanyagok-keramia.pdf` — adhesive selection guide
  - `ultracare-system-hu.pdf`, `tisztitas-karbantartas.pdf`, `mapei-etikai-kodex.pdf`
- **106 flipbook documents** on `mapeimedia.hu` — NOT downloadable as PDF (HTML5 viewer, no .pdf fallback). Content is inaccessible without vision AI. Skip for now.
- **Direct PDF pattern on cdnmedia.mapei.com:**
  `cdnmedia.mapei.com/docs/librariesprovider20/line-technical-documentation-documents/{filename}.pdf`

---

#### Source C — Solution Pages (future, ~350 solutions)

- **URL pattern:** `https://www.mapei.com/hu/hu/termekek-es-megoldasok/megoldasaink/megoldas-reszletes-informacioi/{slug}`
- **Content:** Layer-by-layer system descriptions visible in HTML — no ZIP needed
- **Value:** Each solution page describes a full installation system with numbered layers and product names. Good for RAG.
- **Status:** ❌ Not started — scrape HTML content directly with Firecrawl, no PDFs needed.

---

**Status:** ✅ Phase 1 complete
- 40 PDFs in `knowledgebasis/2_Mapei/PDF/`
- 41 MD files in `knowledgebasis/2_Mapei/`
- 202 vectors in `knowledge_base` table
- Manifest: `scripts/manifests/mapei.json`

---

### rigips
- **Name:** Rigips HU (Saint-Gobain)
- **Base URL:** `https://www.rigips.hu`
- **Language:** Hungarian
- **CF protected:** No — Firecrawl and direct curl both work without issue
- **Pagination:** URL-based `?page=0..N`, 12 items per page (Drupal 10 Views)
- **PDF download URLs:** Direct, no auth required
  - View: `https://www.rigips.hu/dokumentumok/{category}/{filename}.pdf`
  - Download: `https://www.rigips.hu/dokumentumok%20let%C3%B6lt%C3%A9se/{category}/{filename}.pdf`
  - Both URLs serve the same file; use the view URL (no URL-encoding issues)

**Three listing pages + item counts:**

| Page | URL | Total items | Pages (12/page) | Category slug |
|---|---|---|---|---|
| Műszaki adatlapok | `/muszaki-adatlapok` | 122 | ~11 (`?page=0..10`) | `muszaki-adatlap` |
| Használati útmutatók | `/hasznalati-utmutatok` | 38 | ~4 (`?page=0..3`) | `hasznalati-utmutato` |
| Rendszerminősítések | `/rendszerminositesek` | 24 | ~2 (`?page=0..1`) | `rendszerminosites` |

**IMPORTANT — skip LEJÁRT documents:** Any document whose title starts with "LEJÁRT" is an expired certification. Filter these out during discovery — they add noise to RAG.

- **Scraping strategy:**
  ```
  for each listing page URL:
    for page in 0..N:
      scrape {url}?page={page} → extract all [Megtekintés] links ending in .pdf
  deduplicate, strip LEJÁRT entries → write to manifests/rigips.json
  ```
  Simple Firecrawl scrape per page — no JS interaction needed, URL pagination is enough.

- **PDF download:** Direct `curl` from `rigips.hu/dokumentumok/...` — no auth, no CF. Fast.
  ```bash
  curl -L -o "{filename}.pdf" "https://www.rigips.hu/dokumentumok/{category}/{filename}.pdf"
  ```

- **Local extraction:** Use `dc-extract-local.mjs rigips` with pdfplumber (Python) — same pipeline as Knauf/Mapei.

- **Status:** ❌ Not started
  - Discovery script needed: loop `?page=0..N` per listing, extract `.pdf` view links, skip LEJÁRT
  - Estimated ~180 valid PDFs (122 + 38 + 24 minus ~8 expired rendszerminősítések)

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
| rigips | `3_Rigips/` | — | — | ❌ Not started — researched, ready to script |
| baumit | `4_Baumit/` | — | — | ❌ Not started |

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
