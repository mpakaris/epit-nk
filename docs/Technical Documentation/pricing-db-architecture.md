# Pricing DB — Full Architecture

> **Goal:** Hungary's most comprehensive construction materials price database.
> Scrapes 20+ sources weekly, powers AI quote generation and product search.
> Lives in Supabase Postgres + pgvector.
>
> **Status:** Architecture approved — ready to build
> **Last updated:** 2026-11-30

---

## 1. Big Picture

```
┌─────────────────────────────────────────────────────────────────────┐
│  WEEKLY SCRAPER  (Sunday 20:00–24:00, ~3–4h)                        │
│  Supabase Edge Function or Next.js cron route                        │
│  20+ adapters → fetch → parse → upsert → embed → history            │
└──────────────────────────┬──────────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────────────┐
│  SUPABASE POSTGRES                                                   │
│                                                                      │
│  pricing_sources          pricing_products (+ vector(1536))         │
│  pricing_locations        pricing_stock                             │
│  pricing_history          pricing_scrape_runs                       │
│  pricing_bom_cache                                                  │
└──────────────────────────┬──────────────────────────────────────────┘
                           │
              ┌────────────┴─────────────┐
              ▼                          ▼
┌─────────────────────┐    ┌──────────────────────────────────────────┐
│  PRODUCT BROWSER    │    │  AI QUOTE ENGINE                         │
│  /superadmin/       │    │  "Build 25m2 drywall" →                  │
│  pricing-poc        │    │  decompose → vector search → median →    │
│  Card grid, search, │    │  structured quote with line items        │
│  filters, image,    │    │                                          │
│  nettó/bruttó,      │    │  Powers /ajanlatok quote suggestions     │
│  stock, source      │    │  in the main app                        │
└─────────────────────┘    └──────────────────────────────────────────┘
```

---

## 2. Database Schema

### 2a. `pricing_sources` — one row per store

```sql
CREATE TABLE public.pricing_sources (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug            TEXT UNIQUE NOT NULL,   -- 'bauhaus', 'praktiker', 'merkapt'
  name            TEXT NOT NULL,          -- display name
  url             TEXT NOT NULL,          -- homepage
  adapter_config  JSONB,                  -- scraping strategy (see §4)
  is_active       BOOLEAN DEFAULT true,
  last_scraped_at TIMESTAMPTZ,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);
```

**Seed data (20 sources):**

| slug | name |
|---|---|
| bauhaus | Bauhaus |
| praktiker | Praktiker |
| obi | OBI |
| epitoanyag | Építőanyag.hu |
| marteam | Már-Team Tüzép |
| ujhaz | újHÁZ (Kelépker) |
| kezertuzep | Kézér Tüzép |
| bauplaza | BAUplaza |
| tuzepshop | Tüzép Shop |
| timarvasker | Tímár Vasker |
| merkapt | Merkapt Online |
| gepesz | Gépész Webáruház |
| netszerelveny | Netszerelveny.hu |
| anda | Anda Festékáruház |
| festekarena | FestékAréna |
| celon | Celon.hu |
| villanyonline | Villanyonline.hu |
| aversepitoanyag | Avers Építőanyag |
| vasanyag | Vasanyag.hu |
| epitoanyagar | Építőanyag Ár (reference) |

---

### 2b. `pricing_locations` — physical store addresses

```sql
CREATE TABLE public.pricing_locations (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id UUID NOT NULL REFERENCES public.pricing_sources(id),
  name      TEXT NOT NULL,         -- "Bauhaus Dunakeszi", "Tímár Vasker Fót"
  address   TEXT,
  city      TEXT,
  lat       DECIMAL(9,6),
  lng       DECIMAL(9,6),
  UNIQUE (source_id, name)
);
```

Populated manually from confirmed data. Bauhaus has 4+ locations, Tímár 7, Praktiker 23, OBI 15+.

---

### 2b-extra. Schema additions for rating + modes

```sql
-- Add to pricing_products:
rating          DECIMAL(2,1),     -- star rating 0.0–5.0 (where source provides it)
rating_count    INTEGER,          -- number of reviews
brand_tier      TEXT,             -- 'premium'|'standard'|'budget' (derived from brand)
```

Brand tier derived at scrape time from a known brand list:
- **premium**: Knauf, Rigips, Hansgrohe, Grohe, Bosch, Viessmann, Vaillant, Wienerberger/Porotherm, Baumit, Mapei, Rockwool, VELUX, Bramac
- **standard**: Poli-Farbe, Leier, Galeco, Colorferr, MOFÉM, Praktibau, Weber, Sakret, Ursa, Austrotherm
- **budget**: generic, house brands (Praktibau, Praktiker Electric, etc.)

---

### 2c. `pricing_products` — the main table (~50–70k rows)

```sql
CREATE TABLE public.pricing_products (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id             UUID NOT NULL REFERENCES public.pricing_sources(id),

  -- Identity
  external_id           TEXT,          -- store's own SKU (cikkszám)
  ean                   TEXT,          -- barcode if available
  name                  TEXT NOT NULL,
  name_search           TSVECTOR,      -- for full-text search (auto-updated via trigger)
  description           TEXT,
  brand                 TEXT,

  -- Classification
  category_raw          TEXT,          -- exactly as scraped
  category              TEXT NOT NULL, -- normalized (see §3)
  trade                 TEXT,          -- 'drywall'|'plumbing'|'electrical'|'painting'|...

  -- Pricing
  price_brutto          INTEGER NOT NULL,   -- HUF bruttó (always present)
  price_netto           INTEGER,            -- HUF nettó (when available)
  price_unit            TEXT NOT NULL,      -- normalized: 'm2'|'db'|'zsak'|'fm'|'m3'|'T'|'q'|'kg'|'tek'
  price_secondary       INTEGER,            -- second price (e.g. Ft/kg when primary is Ft/zsak)
  price_secondary_unit  TEXT,
  price_valid_until     TIMESTAMPTZ,        -- from priceValidUntil Schema.org meta

  -- Media
  image_url             TEXT,
  product_url           TEXT NOT NULL,

  -- Stock
  stock_raw             TEXT,              -- raw string: "Raktáron", "213 darab", "Rendelhető"
  in_stock              BOOLEAN,
  stock_quantity        INTEGER,           -- parsed number if available

  -- Extra specs
  specs                 JSONB,             -- {weight_kg, dimensions_cm, pallet_count, ...}

  -- Vector (AI search)
  embedding             vector(512),       -- OpenAI text-embedding-3-small, dimensions=512
  embedding_input       TEXT,              -- the text that was embedded (for debugging)
  -- NOTE: 512 dims instead of 1536 to stay within Supabase free tier (500MB).
  -- Quality loss is ~1-2% on retrieval benchmarks — unnoticeable for product search.
  -- API call: openai.embeddings.create({ model: "text-embedding-3-small", dimensions: 512, input: "..." })

  -- Timestamps
  scraped_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  UNIQUE (source_id, external_id)
);

-- Full-text search index
CREATE INDEX pricing_products_name_search_idx ON public.pricing_products USING GIN(name_search);

-- Vector similarity index (ivfflat, good for 512 dims on free tier)
CREATE INDEX pricing_products_embedding_idx ON public.pricing_products
  USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);
-- lists = 100 is appropriate for ~20-25k embedded rows

-- Category + source filtering
CREATE INDEX pricing_products_category_idx ON public.pricing_products (category, source_id);
CREATE INDEX pricing_products_trade_idx ON public.pricing_products (trade);
CREATE INDEX pricing_products_in_stock_idx ON public.pricing_products (in_stock);

-- Auto-update name_search on upsert
CREATE OR REPLACE FUNCTION update_pricing_name_search()
RETURNS TRIGGER AS $$
BEGIN
  NEW.name_search := to_tsvector('hungarian', COALESCE(NEW.name,'') || ' ' || COALESCE(NEW.description,'') || ' ' || COALESCE(NEW.brand,''));
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER pricing_products_search_trigger
  BEFORE INSERT OR UPDATE ON public.pricing_products
  FOR EACH ROW EXECUTE FUNCTION update_pricing_name_search();
```

---

### 2d. `pricing_stock` — per-location stock (multi-store sources)

```sql
CREATE TABLE public.pricing_stock (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id  UUID NOT NULL REFERENCES public.pricing_products(id) ON DELETE CASCADE,
  location_id UUID NOT NULL REFERENCES public.pricing_locations(id),
  quantity    INTEGER,                 -- exact count if scraped
  status      TEXT NOT NULL,          -- 'in_stock'|'orderable'|'out_of_stock'
  scraped_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (product_id, location_id)   -- upsert target
);
```

Only populated for Bauhaus, Praktiker, Tímár Vasker — stores that expose per-location data.

---

### 2e. `pricing_history` — price over time

```sql
CREATE TABLE public.pricing_history (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id   UUID NOT NULL REFERENCES public.pricing_products(id) ON DELETE CASCADE,
  price_brutto INTEGER NOT NULL,
  price_netto  INTEGER,
  scraped_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX pricing_history_product_time_idx ON public.pricing_history (product_id, scraped_at DESC);
```

Written on every scrape run where `price_brutto` changed from previous value.

---

### 2f. `pricing_scrape_runs` — audit log

```sql
CREATE TABLE public.pricing_scrape_runs (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id         UUID REFERENCES public.pricing_sources(id),
  started_at        TIMESTAMPTZ NOT NULL,
  completed_at      TIMESTAMPTZ,
  products_scraped  INTEGER DEFAULT 0,
  products_new      INTEGER DEFAULT 0,
  products_updated  INTEGER DEFAULT 0,
  products_errors   INTEGER DEFAULT 0,
  status            TEXT DEFAULT 'running',  -- 'running'|'completed'|'failed'
  error_log         JSONB
);
```

---

### 2g. `pricing_bom_cache` — AI-generated BOMs cache

```sql
CREATE TABLE public.pricing_bom_cache (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  query        TEXT NOT NULL,           -- original user query
  query_hash   TEXT UNIQUE NOT NULL,    -- SHA-256 of normalized query
  bom          JSONB NOT NULL,          -- see §6 for shape
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at   TIMESTAMPTZ             -- 7 days after generation
);
```

---

## 3. Category & Trade Taxonomy

### Normalized categories (`category` field)

```
alapanyag       cement, beton, habarcs, estrich, adalékszer
falazoanyag     tégla, Ytong, Porotherm, Viablokk, zsalukő, áthidaló
szigeteles      EPS, kőzetgyapot, XPS, üveggyapot, PIR
gipszkarton     gk lap, profil (CW/UW/CD/UA), csavar, hézagoló szalag, fugázó
burkolat        csempe, greslap, járólap, térkő, parketta, laminált
faanyag         fűrészáru, OSB lap, gerenda, szarufa, tetőléc, deszka
acel            betonacél, zártszelvény, U-acél, IPE, laposacél, drótfonat, háló
festek          falfesték, homlokzatfesték, lazúr, alapozó, zománc
vakolat         glett, gépi vakolat, kézzel vetett, homlokzati, nemes
ragaszto        csemperagasztó, EPS ragasztó, gipszkarton ragasztó, fürdőszobai
vizszereles     cső (KPE, PVC, ötrétegű), idom, golyóscsap, szelep, bilincs
csaptelep       mosdó, mosogató, zuhany, kád, kerti
szaniter        WC-csésze, mosdókagyló, kád, zuhanytálca, piszoár
futes           kondenzációs kazán, hagyományos kazán, radiátor, padlófűtés, fan-coil
bojler          tárolós vízmelegítő, átfolyós, napkollektor
hoszivattyú     levegő-víz, talaj-víz
villany         kábel, kapcsoló, aljzat, kismegszakító, kábelcsatorna, doboz
ereszcsatorna   acél, alumínium, PVC eresz, lefolyócső, kiegészítők
tetofedes       tetőcserép, bitumenes lemez, fólia, hullámpala
kertepites      térkő, kerítéskő, támfal, járdalap
omlesztett      sóder, kavics, kő, homok, murva, tűzifa
egyeb           szerszám, munkavédelmi, vegyi áru
```

### Trade mapping (`trade` field — for BOM generation)

```
drywall         gipszkarton, profil, csavar, ragaszto, vakolat (glett)
tiling          burkolat, ragaszto, fugázó, szegélykő, vakolat alapozó
insulation      szigeteles, ragaszto (EPS), hálósöveg, vakolat
waterproofing   vizszigeteles, bitumenes, kenhető
plastering      vakolat, alapozó, glett
structural      falazoanyag, alapanyag, acel, fodemsz.
roofing         tetofedes, faanyag, ereszcsatorna
plumbing        vizszereles, csaptelep, szaniter
heating         futes, bojler, hoszivattyú, padlófűtés
electrical      villany
painting        festek, vakolat, oldószer
general         minden egyéb
```

---

## 4. Adapter Architecture

Each source has a config object in `adapter_config` (JSONB):

```json
{
  "discovery": "category-pages",
  "category_urls": [
    "https://epitoanyag.hu/epitoanyag/ereszcsatorna-c651023",
    "..."
  ],
  "js_render": false,
  "wait_for_ms": 0,
  "pagination": {
    "type": "query-param",
    "param": "page",
    "max_pages": 50
  },
  "extract": {
    "name":        { "from": "meta",  "key": "og:title" },
    "price_brutto":{ "from": "meta",  "key": "price" },
    "price_netto": { "from": "body",  "pattern": "Nettó ár:.*?(\\d[\\d\\.]+)" },
    "unit":        { "from": "body",  "pattern": "/ (\\w+)" },
    "image_url":   { "from": "meta",  "key": "og:image" },
    "external_id": { "from": "meta",  "key": "sku" },
    "in_stock":    { "from": "meta",  "key": "availability", "map": "InStock" }
  }
}
```

**JS rendering needed:** Praktiker, Tüzép Shop, (marked in adapter config). These run via Firecrawl with `waitFor`. All others use direct `fetch()`.

---

## 5. Weekly Scrape Job (Sunday 20:00)

```
20:00 → Start cron
20:00–20:30 → Scrape: Építőanyag.hu (largest, 10k+ products) — 4 workers
20:30–21:30 → Scrape: Praktiker + OBI (JS, slower) — 2 workers each
21:30–22:30 → Scrape: Bauhaus + all tüzéps — 4 workers
22:30–23:00 → Scrape: Specialists (merkapt, gepesz, anda, etc.) — 6 workers
23:00–23:30 → Embedding generation (new + changed products) — batch OpenAI calls
23:30–00:00 → Price history write, stale flag cleanup, run log finalize
```

**Rate limits per domain:** 1 req / 2s max. Parallel workers per domain: max 2.

**Upsert logic:**
```sql
INSERT INTO pricing_products (...) VALUES (...)
ON CONFLICT (source_id, external_id) DO UPDATE SET
  price_brutto = EXCLUDED.price_brutto,
  price_netto  = EXCLUDED.price_netto,
  in_stock     = EXCLUDED.in_stock,
  stock_raw    = EXCLUDED.stock_raw,
  stock_quantity = EXCLUDED.stock_quantity,
  image_url    = EXCLUDED.image_url,
  scraped_at   = EXCLUDED.scraped_at,
  updated_at   = NOW();
```

History row written only when `price_brutto` changed:
```sql
INSERT INTO pricing_history (product_id, price_brutto, price_netto)
SELECT id, price_brutto, price_netto FROM pricing_products
WHERE id = $1
  AND price_brutto != $2;  -- $2 = old price
```

---

## 6. Three Quote Modes

### Mode 1 — Best Price Overall 🏷️
*"Find me the cheapest option for each material, regardless of where"*

For each BOM line item:
```sql
SELECT DISTINCT ON (embedding <=> $item_embedding)
  p.*, s.name as source_name
FROM pricing_products p
JOIN pricing_sources s ON s.id = p.source_id
WHERE p.in_stock = true
ORDER BY embedding <=> $item_embedding, p.price_brutto ASC
LIMIT 5;
-- Return: cheapest match per item from any source
```

Output per line item: cheapest in-stock price, source, link.
Quote total = sum of cheapest per item (may come from 5 different stores).

---

### Mode 2 — Best Price 1 Place 🏪
*"Which 3 stores can supply the most of my list at the best combined price?"*

This solves the contractor's real problem: **one trip / one order**.

```
Algorithm:
1. For each BOM item: find best match at each source (vector search, threshold > 0.75)
2. For each source: calculate
   - coverage = items_found / total_items  (e.g. 5/6 = 83%)
   - basket_total = sum of matched item prices
   - missing = list of items not found at this source
3. Score = coverage × (1 - price_rank/n_sources)
4. Return top 3 sources sorted by score
```

```sql
-- Materialized view for basket scoring (recalculated during scrape)
-- Runtime calculation per query:
WITH basket AS (
  SELECT unnest($item_ids::uuid[]) as product_id
),
source_coverage AS (
  SELECT 
    p.source_id,
    s.name,
    COUNT(DISTINCT b.product_id) as items_covered,
    SUM(p.price_brutto) as basket_total
  FROM basket b
  JOIN pricing_products p ON p.embedding <=> (
    SELECT embedding FROM pricing_products WHERE id = b.product_id LIMIT 1
  ) < 0.3  -- cosine distance threshold
  JOIN pricing_sources s ON s.id = p.source_id
  WHERE p.in_stock = true
  GROUP BY p.source_id, s.name
)
SELECT *, items_covered::float / $total_items as coverage
FROM source_coverage
ORDER BY coverage DESC, basket_total ASC
LIMIT 3;
```

**UI output:**
```
#1  Praktiker      ████████████ 6/6 items   47 200 Ft  → "Complete basket"
#2  OBI            ██████████░░ 5/6 items   43 100 Ft  → "Missing: glett"
#3  Építőanyag.hu  █████████░░░ 4/6 items   38 900 Ft  → "Missing: 2 items"
```

---

### Mode 3 — Best Material ⭐
*"Find the most reputable / highest rated option, regardless of price"*

Scoring per match:
```
score = (rating/5 × 0.4) + (brand_tier_score × 0.4) + (price_percentile_inverted × 0.2)

brand_tier_score: premium=1.0, standard=0.6, budget=0.2
price_percentile_inverted: 1.0 = most expensive in category (proxy for quality)
```

```sql
SELECT p.*, s.name as source_name,
  (COALESCE(p.rating, 3.0) / 5.0 * 0.4 +
   CASE p.brand_tier WHEN 'premium' THEN 1.0 WHEN 'standard' THEN 0.6 ELSE 0.2 END * 0.4 +
   PERCENT_RANK() OVER (PARTITION BY p.category ORDER BY p.price_brutto) * 0.2
  ) as quality_score
FROM pricing_products p
JOIN pricing_sources s ON s.id = p.source_id
WHERE p.embedding <=> $item_embedding < 0.3
ORDER BY quality_score DESC
LIMIT 3;
```

**UI output per item:**
```
Knauf gipszkarton impregnált  ⭐4.9  PREMIUM  4 100 Ft/tábla  Praktiker
Rigips gipszkarton RF         ⭐4.7  PREMIUM  3 900 Ft/tábla  Bauhaus
Baumit gipszkarton            ⭐4.5  STANDARD 3 400 Ft/tábla  Építőanyag.hu
```

---

## 6b. Price History — Three Views

### View 1: Single product timeline
*"How has this specific product's price changed?"*

```sql
SELECT scraped_at::date as date, price_brutto, price_netto
FROM pricing_history
WHERE product_id = $product_id
ORDER BY scraped_at;
```
→ Line chart. Useful for: "Is Baumit szárazbeton getting more expensive?"

---

### View 2: Category market index
*"What is the market price trend for this material category?"*

```sql
SELECT
  DATE_TRUNC('week', h.scraped_at) AS week,
  ROUND(AVG(h.price_brutto)) AS avg_price,
  MIN(h.price_brutto) AS min_price,
  MAX(h.price_brutto) AS max_price,
  COUNT(DISTINCT h.product_id) AS product_count
FROM pricing_history h
JOIN pricing_products p ON p.id = h.product_id
WHERE p.category = $category          -- e.g. 'gipszkarton'
  AND p.price_unit = $unit            -- e.g. 'tabla' — only compare same unit
GROUP BY week
ORDER BY week;
```
→ Area chart with min/max band. Example: "Gipszkarton tábla: 3 100 Ft avg, was 2 800 Ft 6 months ago (+10.7%)."

---

### View 3: Construction cost index (homepage widget)
*"Overall construction material inflation"*

A fixed basket of ~20 representative materials (1 from each category), indexed to Week 1 = 100:

```sql
-- basket_index table (seed manually, 1 canonical product per category)
CREATE TABLE pricing_basket_index (
  category   TEXT PRIMARY KEY,
  product_id UUID REFERENCES pricing_products(id),
  weight     DECIMAL(4,3)  -- e.g. cement 0.08, gipszkarton 0.07, ...
);

-- Weekly index calculation
SELECT
  DATE_TRUNC('week', h.scraped_at) AS week,
  SUM(h.price_brutto * bi.weight) AS weighted_index
FROM pricing_history h
JOIN pricing_basket_index bi ON bi.product_id = h.product_id
GROUP BY week
ORDER BY week;
```

→ Single line "Construction Cost Index" widget. 
→ Shows: **+7.2% vs 6 months ago**, **+12.4% vs 1 year ago**.
→ Nobody else has this data in Hungary. Genuinely unique.

---

## 7. AI Quote Engine

### Flow

```
User: "Gipszkartonozok egy 25m2-es falat, mindkét oldalán"

Step 1: BOM decomposition (Claude Sonnet, system prompt below)
  → [
      { material: "Gipszkarton tábla 12,5mm", qty: 24, unit: "db", basis: "25m2×2 / 2.4m2 × 1.1 waste" },
      { material: "CW 50 profil", qty: 120, unit: "fm", basis: "25/0.6×1 × 2.6m ceiling" },
      { material: "UW 50 profil", qty: 40, unit: "fm", basis: "perimeter × 2 sides" },
      { material: "Gipszkarton csavar TN 3.5×35", qty: 500, unit: "db" },
      { material: "Rezgéscsillapító szalag 30mm", qty: 40, unit: "fm" },
      { material: "Gipszkarton fugázó szalag", qty: 50, unit: "fm" },
      { material: "Glett anyag", qty: 2, unit: "vödör" }
    ]

Step 2: Vector search per line item
  → embed("Gipszkarton tábla 12,5mm 1200×2000")
  → SELECT * FROM pricing_products
     ORDER BY embedding <=> $query_embedding
     LIMIT 10
  → filter: in_stock = true (optional)
  → group by source → take cheapest per source

Step 3: Price aggregation
  → median price across sources
  → min / max range
  → best available source

Step 4: Quote line output
  → { material, qty, unit, unit_price_median, unit_price_min, unit_price_max, total_brutto, sources[] }
```

### BOM decomposition system prompt

```
Te egy tapasztalt magyar építőipari anyagszakértő vagy.
Kapod a feladatot és visszaadsz egy JSON bill-of-materials listát.

Szabályok:
- Mindig adj meg kb. 10-15% hulladékot a vágási veszteségre
- Felhasználj egységes mértékegységeket: db, fm, m2, m3, zsák, tekercs, vödör
- Sorold fel AZ ÖSSZES szükséges anyagot, beleértve a kiegészítőket is
- Legyél praktikus: milyen méretű kiszerelésben vásárolják ezeket a boltban?
- Ne sorold fel a munkadíjat, csak az anyagokat

Output JSON formátum:
[{
  "material": "termék neve magyarul (a boltban keresett formában)",
  "qty": 24,
  "unit": "db",
  "basis": "számítás leírása"
}]
```

### BOM cache

Same query (normalized) → return cached BOM if < 7 days old.
Cache key: `SHA-256(query.toLowerCase().trim())`.

---

## 7. Product Card — Standard Format

Every product displayed with:

```
┌─────────────────────────────────────┐
│  [image_url]              [source]  │
│                           BAUHAUS   │
│  Knauf gipszkarton tábla           │
│  impregnált 12,5mm 1200×2000       │
│                                     │
│  BRUTTÓ: 3 775 Ft / tábla          │
│  Nettó:  2 972 Ft                   │
│                                     │
│  ✅ Raktáron   SKU: GK-IMP-125     │
│                                     │
│  [Megnézem ↗]                      │
└─────────────────────────────────────┘
```

**Fields shown:** image, source name, product name, bruttó price + unit, nettó price (if available), stock status, SKU, link to source.

**Missing field handling:**
- No image → placeholder with category icon
- No nettó → show only bruttó
- No SKU → omit
- `in_stock = false` → grey card, "Rendelhető" badge

---

## 8. Supabase Table Summary

| Table | Est. rows | Key indexes |
|---|---|---|
| `pricing_sources` | 20 | slug UNIQUE |
| `pricing_locations` | ~70 | source_id |
| `pricing_products` | ~60,000 | (source_id, external_id) UNIQUE, GIN name_search, ivfflat embedding |
| `pricing_stock` | ~200,000 | (product_id, location_id) UNIQUE |
| `pricing_history` | ~500k/yr | (product_id, scraped_at) |
| `pricing_scrape_runs` | ~1,000/yr | source_id, started_at |
| `pricing_bom_cache` | ~5,000 | query_hash UNIQUE |

**Storage estimate (Supabase FREE tier — 500MB limit):**

| Component | Size |
|---|---|
| Products table data (~25k construction-relevant rows) | ~25 MB |
| Embeddings (512 dims × 4 bytes × 25k rows) | ~51 MB |
| Locations, sources, runs | ~2 MB |
| Price history (1 year at 10% weekly change rate) | ~20 MB |
| BOM cache | ~2 MB |
| **Total** | **~100 MB** ✅ |

**Key decisions to stay within free tier:**
1. `vector(512)` not `vector(1536)` — OpenAI text-embedding-3-small supports `dimensions: 512` natively, ~1-2% quality loss, negligible for this use case
2. Embed **construction-relevant products only** (~20-25k) — skip garden decor, Christmas trees, kitchen appliances, power tools from big-box stores
3. Categories to embed: alapanyag, falazoanyag, szigeteles, gipszkarton, burkolat, faanyag, acel, festek, vakolat, ragaszto, vizszereles, csaptelep, szaniter, futes, bojler, hoszivattyú, villany, ereszcsatorna, tetofedes
4. Categories to skip (no embedding needed): kerti dísz, karácsony, bútor, konyha, autó

---

## 9. API Routes (Next.js)

```
GET  /api/pricing/products          List products (paginated, filterable)
GET  /api/pricing/products/:id      Single product detail
GET  /api/pricing/search?q=...      Full-text + vector hybrid search
POST /api/pricing/bom               AI BOM generation { query: string }
GET  /api/pricing/categories        Category list with product counts
GET  /api/pricing/sources           Source list with last_scraped_at
POST /api/pricing/scrape/trigger    Manual trigger (superadmin only)
GET  /api/pricing/history/:id       Price history for a product
```

---

## 10. Build Order

1. **Migration** — create all tables + indexes + trigger
2. **Seed** — insert pricing_sources + pricing_locations
3. **Adapters** — write one adapter per source, test with 5 products each
4. **Scraper runner** — orchestrates all adapters, writes to DB
5. **Embedding pipeline** — batch embed new/changed products after scrape
6. **API routes** — search, list, BOM
7. **Frontend** — `/superadmin/pricing-poc` product browser
8. **BOM engine** — Claude integration with caching
9. **Cron job** — Sunday 20:00 schedule
10. **Quote integration** — suggest prices in `/ajanlatok` quote line items
