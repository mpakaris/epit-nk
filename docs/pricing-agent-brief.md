# Pricing DB — Agent Brief

> **Read this first.** Every agent working on the pricing system must read this file
> plus the two reference files listed below before writing any code.
>
> **Reference files:**
> - `/docs/pricing-db-architecture.md` — full DB schema, 3 quote modes, price history functions
> - `/materialpricing.md` — every confirmed source: URL patterns, field maps, sample data, scraping method

---

## 1. What Is This?

A weekly-scraped, vector-searchable construction materials price database for Hungary.
20+ sources, ~25k products, powers AI quote generation inside Epitek.

A contractor types "build me a 25m² drywall" → AI decomposes into a bill of materials
→ vector search finds matching products → returns price breakdown with 3 modes:
- **Best price overall** — cheapest per item, any source
- **Best price 1 place** — which store covers most of your list (basket optimization)
- **Best material** — highest rated / most reputable per item

---

## 2. What Exists in the Codebase

**Migration 169** (`supabase/migrations/169_pricing_db.sql`) has been written — apply it
in Supabase SQL Editor before doing anything else. It creates:

| Table | Purpose |
|---|---|
| `pricing_sources` | 20 stores, seeded |
| `pricing_locations` | Physical addresses + GPS (Bauhaus ×4, Tímár ×7, etc.) |
| `pricing_products` | Main table — `vector(512)`, full-text, bruttó/nettó, stock, rating |
| `pricing_stock` | Per-location stock (Bauhaus, Praktiker, Tímár multi-store) |
| `pricing_history` | Price over time — written only when price changes |
| `pricing_scrape_runs` | Audit log per run |
| `pricing_bom_cache` | AI BOM results, 7-day TTL |
| `pricing_basket_index` | 16 canonical products for construction cost index widget |

Three Postgres functions also created:
- `pricing_vector_search()` — cosine similarity search with filters
- `pricing_category_index()` — weekly avg/min/max per category
- `pricing_cost_index()` — weighted basket index (construction inflation)

---

## 3. File Structure to Build

```
src/lib/pricing/
  runner.ts           — orchestrates all adapters, writes to DB
  embed.ts            — batch embedding via OpenAI (dimensions: 512)
  normalize.ts        — category taxonomy, unit normalization, brand_tier
  adapters/
    base.ts           — shared types (ScrapedProduct, Adapter) + fetch helper
    epitoanyag.ts     — Építőanyag.hu  ← BUILD FIRST
    bauhaus.ts        ← BUILD SECOND
    praktiker.ts      ← BUILD THIRD
    merkapt.ts
    anda.ts
    ... (one file per source slug)
    index.ts          — exports all adapters keyed by source slug

src/app/api/pricing/
  scrape/route.ts     — POST, superadmin only, triggers runner
  products/route.ts   — GET, paginated product list
  search/route.ts     — GET, full-text + vector hybrid search
  bom/route.ts        — POST, AI BOM generation
  history/[id]/route.ts — GET, price history for a product
```

---

## 4. Core Types (define in base.ts)

```typescript
export interface ScrapedProduct {
  external_id:          string | null   // store's SKU / cikkszám
  ean:                  string | null   // barcode
  name:                 string
  description:          string | null
  brand:                string | null
  category_raw:         string          // as scraped
  price_brutto:         number          // HUF, always required
  price_netto:          number | null   // HUF, when available
  price_unit:           string          // raw: "m2", "db", "zsák" — normalize.ts normalizes this
  price_secondary:      number | null   // second unit price (e.g. Ft/kg alongside Ft/zsak)
  price_secondary_unit: string | null
  price_valid_until:    string | null   // ISO string from priceValidUntil meta
  image_url:            string | null
  product_url:          string
  stock_raw:            string | null   // "Raktáron", "213 darab", "Rendelhető"
  in_stock:             boolean | null
  stock_quantity:       number | null
  rating:               number | null   // 0.0–5.0
  rating_count:         number | null
  specs:                Record<string, unknown>
  // Per-location stock — only for multi-store sources
  location_stock?:      { location_name: string; quantity: number | null; status: string }[]
}

export interface Adapter {
  sourceSlug: string
  scrape(): AsyncGenerator<ScrapedProduct>
}
```

---

## 5. Adapters — Build Order & Source Details

For full URL patterns, sample prices, and field maps for EVERY source,
read `/materialpricing.md`. The entries below are summaries only.

### 5a. epitoanyag.ts — Építőanyag.hu (BUILD FIRST)
**Why first:** Largest catalog (~10k products), server-rendered, no JS, simplest adapter.

```
Platform:     Custom (not WordPress/Magento/WooCommerce)
JS needed:    No — plain fetch()
Discovery:    Category pages with pagination
Pagination:   ?page=N
Price:        body text "X Ft / unit" + Schema.org priceValidUntil in <meta>
Image:        og:image meta
SKU:          sku meta (array — take first)
Stock:        body "Raktáron" or "Rendelhető"
Description:  og:description meta
Dual price:   Some products show "X Ft/db" + "X Ft/m2" — capture both
```

**Construction-relevant categories to scrape** (skip garden, decor, windows):
```
/epitoanyag/ereszcsatorna-c651023                              (577 products)
/epitoanyag/vakolat-csemperagaszto-habarcs-cement-szilikon-c9596
  /epitoanyag/vakolat.../cement-c9610
/epitoanyag/szigeteles/hoszigeteles-hangszigeteles-c9584
/epitoanyag/falazoanyag (and subcategories)
/epitoanyag/gipszkarton (and subcategories)
/epitoanyag/faanyag
```
Discover remaining construction categories from their category sitemap or
by scraping the main `/epitoanyag-c1425650` listing page for subcategory links.

---

### 5b. bauhaus.ts — Bauhaus.hu (BUILD SECOND)
**Why second:** Multi-store stock data, Magento platform, well-structured.

```
Platform:     Magento
JS needed:    No — plain fetch()
Discovery:    Category listing pages (40 products per page)
Pagination:   #page=N or ?p=N (test both)
Price meta:   product:price:amount (number), product:price:currency = HUF
Dual price:   Body has "X Ft/m2" AND "X Ft/karton" — capture both
Image:        og:image meta
SKU:          8-digit number at end of URL e.g. /...../33503754.html
Stock:        Body table → Készlet column per store row
              → write to pricing_stock using location names from pricing_locations
Per-store:    Csepel, Szigetszentmiklós, Maglód, Dunakeszi
              Status: "Készleten" = in_stock, "Rendelésátvétel" = orderable
```

**Construction-relevant categories:**
```
/padlo-es-fal/csempe-es-jarolap.html                (836 products)
/padlo-es-fal/vinyl-padlo-es-laminalt-padlo/laminalt-padlo.html
/hutes-es-futes/futokeszulek.html
/ajto-es-ablak/belteri-ajto.html
```
Find more from homepage category links — skip: garden, tools, home decor,
lighting, kitchen appliances.

---

### 5c. praktiker.ts — Praktiker.hu (BUILD THIRD)
**Why third:** Largest construction catalog (15,732 products), needs Firecrawl.

```
Platform:     Next.js SSR
JS needed:    YES — use Firecrawl scrape with waitFor: 3000
Discovery:    Subcategory product pages (top-level shows subcategory nav only)
Pagination:   ?page=N&perPage=20 — up to 81 pages on some categories
Price format: "2.199 Ft / darab" (dot = thousands separator, not decimal)
Dual price:   "2.199 Ft / darab\n88 Ft / kg"
Rating:       "4.8(20)" — parse into rating=4.8, rating_count=20
SKU:          6-digit number in URL /p/406520
Stock:        "Készleten X áruházban" — parse number, in_stock=true
Per-store:    Not per-location on listing pages — only total count
```

**Key construction subcategory URLs:**
```
/epites-felujitas/epitoanyag-faanyag/cement-esztrich-beton/c/204
/epites-felujitas/villanyszereles/c/699
/epites-felujitas/szigeteles/c/44
/epites-felujitas/epitoanyag-faanyag/gipszkartonlap/c/211
/epites-felujitas/epitoanyag-faanyag/csemperagaszto/c/207
/epites-felujitas/festek-lakk-ragaszto/c/47
/epites-felujitas/szerelesi-anyag-cso-idom/c/52
/epites-felujitas/teto/c/45
```
More subcategory URLs discoverable from `/epites-felujitas/cp`.

---

### 5d. Remaining adapters (build after first 3 are working)

| File | Source | JS? | Key notes |
|---|---|---|---|
| `merkapt.ts` | merkaptonline.hu | No | Heating + sanitary, sale prices, `/[cat]/[subcat]/[sku]-[slug]` |
| `gepesz.ts` | gepesz.hu | No | 22 stores, SKU = `BRAND_partno`, 33+ pages per category |
| `anda.ts` | anda.hu | No | Nettó+bruttó, gzipped sitemap `sitemap1.xml.gz`, own brands |
| `tuzepshop.ts` | tuzepshop.hu | Yes (3000ms) | Nettó+bruttó, EAN, OpenCart platform |
| `timarvasker.ts` | timarvasker.hu | No | 7 GPS locations, steel specialist, `[cat]/k` listing URLs |
| `celon.ts` | celon.hu | No | Electrical, `/{cat}-{id}/{product}-{id}.html` |
| `villanyonline.ts` | villanyonline.hu | No | 3-level deep URLs, nettó+bruttó, VIKO/Legrand |
| `vasanyag.ts` | vasanyag.hu | No | Nettó+bruttó, steel + gutters, Erdőkertes |
| `netszerelveny.ts` | netszerelveny.hu | No | Plumbing wholesale, 3962 products |
| `marteam.ts` | marteamtuzep.hu | No | WooCommerce, 3-part product sitemap |
| `ujhaz.ts` | ujhaz-epitoanyag.hu | No | újHÁZ Centrum franchise, nettó+bruttó, UH- SKUs |
| `kezertuzep.ts` | kezertuzep.hu | No | Trade units (T, q, fm), sitemap-based discovery |
| `bauplaza.ts` | bauplaza.hu | No | "Ár nélkül" on some products → price_brutto = null, skip |
| `festekarena.ts` | festekarena.hu | No | Shoprenter platform, paint specialist |
| `aversepitoanyag.ts` | aversepitoanyag.hu | No | UNAS platform, stock in "tábla" units |
| `epitoanyagar.ts` | epitoanyagar.hu | No | Reference only — scrape `/[material]-ara/` pages for market averages |

---

## 6. normalize.ts

### Category mapping (category_raw → category slug)

```typescript
// Map source category names to our normalized taxonomy
// category_raw from each source → standard category slug
const CATEGORY_MAP: Record<string, string> = {
  // Keywords to match (lowercase, partial match ok)
  'cement': 'alapanyag',   'beton': 'alapanyag',   'habarcs': 'alapanyag',
  'esztrich': 'alapanyag', 'mész': 'alapanyag',    'sóder': 'omlesztett',
  'kavics': 'omlesztett',  'homok': 'omlesztett',  'tűzifa': 'omlesztett',
  'tégla': 'falazoanyag',  'ytong': 'falazoanyag', 'porotherm': 'falazoanyag',
  'zsalukő': 'falazoanyag','viablokk': 'falazoanyag','áthidaló': 'falazoanyag',
  'gipszkarton': 'gipszkarton', 'profil cw': 'gipszkarton', 'uw profil': 'gipszkarton',
  'eps': 'szigeteles',     'kőzetgyapot': 'szigeteles', 'xps': 'szigeteles',
  'üveggyapot': 'szigeteles', 'pir ': 'szigeteles',
  'csempe': 'burkolat',    'greslap': 'burkolat',  'járólap': 'burkolat',
  'térkő': 'burkolat',     'parketta': 'burkolat', 'laminált': 'burkolat',
  'gerenda': 'faanyag',    'fűrészáru': 'faanyag', 'osb': 'faanyag',
  'tetőléc': 'faanyag',    'deszka': 'faanyag',
  'betonacél': 'acel',     'zártszelvény': 'acel', 'u-acél': 'acel',
  'ipe': 'acel',           'laposacél': 'acel',    'drótfonat': 'acel',
  'falfesték': 'festek',   'homlokzatfesték': 'festek', 'lazúr': 'festek',
  'vakolat': 'vakolat',    'glett': 'vakolat',
  'csemperagasztó': 'ragaszto', 'eps ragasztó': 'ragaszto',
  'cső': 'vizszereles',    'idom': 'vizszereles',  'szelep': 'vizszereles',
  'csaptelep': 'csaptelep','csap': 'csaptelep',
  'wc': 'szaniter',        'mosdó': 'szaniter',    'kád': 'szaniter',
  'zuhany': 'szaniter',
  'kazán': 'futes',        'radiátor': 'futes',    'padlófűtés': 'futes',
  'fan-coil': 'futes',
  'bojler': 'bojler',      'vízmelegítő': 'bojler',
  'hőszivattyú': 'hoszivattyú',
  'kábel': 'villany',      'kapcsoló': 'villany',  'aljzat': 'villany',
  'kismegszakító': 'villany', 'kábelcsatorna': 'villany',
  'ereszcsatorna': 'ereszcsatorna', 'lefolyócső': 'ereszcsatorna',
  'tetőcserép': 'tetofedes', 'fólia': 'tetofedes', 'bitumenes': 'tetofedes',
}

// Apply: iterate CATEGORY_MAP, return first key found in category_raw.toLowerCase()
// Fallback: 'egyeb'
```

### Unit normalization (price_unit raw → standard)

```typescript
const UNIT_MAP: Record<string, string> = {
  'm2': 'm2', 'm²': 'm2', 'm 2': 'm2',
  'db': 'db', 'darab': 'db',
  'zsák': 'zsak', 'zsak': 'zsak', 'zs': 'zsak',
  'fm': 'fm', 'folyóméter': 'fm',
  'm3': 'm3', 'm³': 'm3',
  't': 'T', 'tonna': 'T',
  'q': 'q', 'mázsa': 'q',
  'kg': 'kg', 'kilogramm': 'kg',
  'tek': 'tek', 'tekercs': 'tek',
  'tábla': 'tabla', 'tabla': 'tabla',
  'szál': 'szal', 'szal': 'szal',
  'karton': 'karton', 'csomag': 'csomag',
  'db/cs': 'db', 'db/#': 'db',
  'vödör': 'vodor', 'vdr': 'vodor',
  'l': 'L', 'liter': 'L',
  'm': 'm',
}
```

### Brand tier classification

```typescript
const PREMIUM_BRANDS = [
  'knauf', 'rigips', 'hansgrohe', 'grohe', 'bosch', 'viessmann', 'vaillant',
  'wienerberger', 'porotherm', 'baumit', 'mapei', 'rockwool', 'velux',
  'bramac', 'tondach', 'creaton', 'geberit', 'roca', 'duravit', 'jika',
  'isover', 'ursa', 'austrotherm', 'bachl', 'masterplast', 'dörken',
]
const STANDARD_BRANDS = [
  'poli-farbe', 'polifarbe', 'leier', 'galeco', 'colorferr', 'mofém', 'weber',
  'sakret', 'cemix', 'héra', 'dulux', 'trilak', 'supralux', 'sadolin',
  'belinka', 'caparol', 'ceresit', 'ytong', 'xella', 'silka', 'leier',
  'viko', 'schneider', 'legrand', 'tracon', 'menlo', 'pipelife',
]
// If brand not in either list → 'budget'
// If brand is null → null (don't guess)
```

---

## 7. runner.ts

```typescript
export async function runScrapeJob(options: {
  sourceSlug?: string   // if undefined: run all active sources
  dryRun?: boolean      // log products but don't write to DB
}) {
  // 1. Create pricing_scrape_runs row (status: 'running')
  // 2. For each source:
  //    a. Get adapter from adapters/index.ts
  //    b. Iterate scrape() generator — rate limit: 1 req/2s per domain
  //    c. For each ScrapedProduct:
  //       i.   normalize(product) → category, price_unit, brand_tier
  //       ii.  upsert pricing_products ON CONFLICT (source_id, external_id)
  //       iii. if price changed from previous: insert pricing_history row
  //       iv.  if product.location_stock: upsert pricing_stock rows
  //    d. Update pricing_scrape_runs counters
  // 3. After all sources: batch embed new/changed products (embed.ts)
  // 4. Update pricing_scrape_runs status = 'completed'
}
```

**Upsert pattern:**
```sql
INSERT INTO pricing_products (source_id, external_id, name, ...)
VALUES ($1, $2, $3, ...)
ON CONFLICT (source_id, external_id) DO UPDATE SET
  name = EXCLUDED.name,
  price_brutto = EXCLUDED.price_brutto,
  price_netto = EXCLUDED.price_netto,
  price_unit = EXCLUDED.price_unit,
  in_stock = EXCLUDED.in_stock,
  stock_raw = EXCLUDED.stock_raw,
  stock_quantity = EXCLUDED.stock_quantity,
  image_url = EXCLUDED.image_url,
  scraped_at = EXCLUDED.scraped_at,
  updated_at = NOW()
RETURNING id, (xmax = 0) as is_new,
  (price_brutto != EXCLUDED.price_brutto) as price_changed;
```

**History row — only on price change:**
```typescript
if (result.price_changed) {
  await admin.from('pricing_history').insert({
    product_id: result.id,
    price_brutto: product.price_brutto,
    price_netto: product.price_netto,
  })
}
```

---

## 8. embed.ts

```typescript
export async function embedNewProducts(options?: { limit?: number }) {
  // 1. Find products where embedding IS NULL
  //    AND category NOT IN ('egyeb', 'kertepites')  — skip irrelevant
  //    LIMIT 500 (batch per run)
  
  // 2. For each product, build embedding input:
  const input = `${product.name} ${product.brand ?? ''} ${product.category} ${
    product.description?.slice(0, 200) ?? ''
  }`.trim()
  
  // 3. Call OpenAI in batches of 100:
  const response = await openai.embeddings.create({
    model: 'text-embedding-3-small',
    input: inputs,       // array of strings
    dimensions: 512,     // IMPORTANT: stay within free tier
  })
  
  // 4. Update pricing_products.embedding + embedding_input
}
```

---

## 9. API Routes

### POST /api/pricing/scrape/route.ts
- Auth: superadmin only (`profile.role === 'superadmin'`)
- Body: `{ source?: string }`
- Runs job in background (`runScrapeJob(opts)` — do NOT await)
- Returns immediately: `{ run_id, status: 'started', message }`

### GET /api/pricing/products/route.ts
- Query params: `?category=&source=&in_stock=&q=&page=&limit=`
- Uses full-text search (`name_search @@ plainto_tsquery('simple', q)`) when `q` present
- Returns paginated product cards

### GET /api/pricing/search/route.ts
- Query: `?q=` (semantic) or `?text=` (full-text) or both (hybrid)
- Semantic: embed query → call `pricing_vector_search()`
- Hybrid: combine full-text rank + cosine similarity score

### POST /api/pricing/bom/route.ts
- Body: `{ query: string, mode: 'cheapest'|'one_place'|'best_material' }`
- Check cache first (`pricing_bom_cache` where `query_hash = sha256(normalized)` and `expires_at > now`)
- If miss: call Claude to decompose → vector search per item → aggregate
- Write to cache → return BOM

---

## 10. Rules

- Use `createAdminClient()` from `@/lib/supabase/admin` for ALL DB writes (bypasses RLS)
- For server-rendered sources: plain `fetch()` with `User-Agent: 'Mozilla/5.0 (compatible; pricing-bot/1.0)'`
- For JS-rendered sources (Praktiker, Tüzép Shop): Firecrawl MCP tool with `waitFor`
- Never abort a full run on a single product failure — catch per product, increment `products_errors`
- Rate limit: `await sleep(2000)` between requests to same domain
- After writing code: `npm run lint` + `npx vitest run tests/i18n.test.js`
- No new strings in JSX without translation keys (R8)
- No new `position:fixed` overlays — use `Modal` from `@/components/Modal.jsx` (R2)

---

## 11. Build & Test Order

1. `base.ts` — types + fetch helper
2. `normalize.ts` — category map, unit map, brand tier
3. `epitoanyag.ts` — first real adapter
4. `runner.ts` — orchestrator (upsert + history)
5. `embed.ts` — embedding pipeline
6. `app/api/pricing/scrape/route.ts` — trigger endpoint
7. Test: `POST /api/pricing/scrape { source: "epitoanyag" }`
   → check `pricing_scrape_runs` has a completed row
   → check `pricing_products` has rows from Építőanyag.hu
   → check name, price_brutto, price_unit, image_url, product_url all populated
8. `bauhaus.ts` — multi-store stock test
9. `praktiker.ts` — Firecrawl + rating parsing test
10. Build remaining adapters in order from §5d

---

## 12. Status Tracking (update this section as work progresses)

| Component | Status | Notes |
|---|---|---|
| Migration 169 | ✅ applied | |
| base.js | ✅ | |
| normalize.js | ✅ | |
| epitoanyag.js | ✅ | 227 products scraped; uses Firecrawl; JS infinite scroll |
| runner.js | ✅ | |
| embed.js | ✅ | |
| /api/pricing/scrape | ✅ | |
| /api/pricing/products | ✅ | |
| /api/pricing/bom | ✅ (poc) | |
| /superadmin/pricing-db UI | ✅ | |
| bauhaus.js | ✅ | 22 URLs × ~40 products; infinite scroll cap; sitemaps 403-blocked; Elasticsearch API needs Cloudflare cookies |
| praktiker.js | ✅ | Direct REST API — no Firecrawl; `perPage=100`; 118 confirmed category IDs; retry on 422; ~8min full run |
| merkapt.js | ⬜ | Next — heating/HVAC/sanitary specialist; covers padlófűtés gap |
| anda.js | ⬜ | |
| remaining adapters | ⬜ | |
| /api/pricing/search | ⬜ vector | Semantic search route |
