-- =============================================================================
-- Migration 169: Pricing DB
-- Hungary's most comprehensive construction materials price database.
-- Weekly-scraped, vector-searchable, AI-powered quote generation.
-- =============================================================================

-- Enable pgvector (safe to run even if already enabled)
CREATE EXTENSION IF NOT EXISTS vector;

-- =============================================================================
-- SOURCES — one row per scraped store
-- =============================================================================
CREATE TABLE public.pricing_sources (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug            TEXT UNIQUE NOT NULL,
  name            TEXT NOT NULL,
  url             TEXT NOT NULL,
  adapter_config  JSONB DEFAULT '{}',
  is_active       BOOLEAN NOT NULL DEFAULT true,
  last_scraped_at TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.pricing_sources ENABLE ROW LEVEL SECURITY;
CREATE POLICY "deny_all_direct_access" ON public.pricing_sources
  AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false);

-- =============================================================================
-- LOCATIONS — physical store addresses (Bauhaus ×4, Praktiker ×23, etc.)
-- =============================================================================
CREATE TABLE public.pricing_locations (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id UUID NOT NULL REFERENCES public.pricing_sources(id) ON DELETE CASCADE,
  name      TEXT NOT NULL,
  address   TEXT,
  city      TEXT,
  lat       DECIMAL(9,6),
  lng       DECIMAL(9,6),
  UNIQUE (source_id, name)
);

ALTER TABLE public.pricing_locations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "deny_all_direct_access" ON public.pricing_locations
  AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false);

-- =============================================================================
-- PRODUCTS — the main table (~25k construction-relevant rows)
-- =============================================================================
CREATE TABLE public.pricing_products (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id            UUID NOT NULL REFERENCES public.pricing_sources(id),

  -- Identity
  external_id          TEXT,            -- store's own SKU / cikkszám
  ean                  TEXT,            -- barcode if available
  name                 TEXT NOT NULL,
  name_search          TSVECTOR,        -- auto-updated by trigger below
  description          TEXT,
  brand                TEXT,
  brand_tier           TEXT CHECK (brand_tier IN ('premium', 'standard', 'budget')),

  -- Classification
  category_raw         TEXT,            -- exactly as scraped from source
  category             TEXT NOT NULL,   -- normalized (see taxonomy in architecture doc)
  trade                TEXT,            -- 'drywall'|'plumbing'|'electrical'|'painting'|...

  -- Pricing
  price_brutto         INTEGER NOT NULL,          -- HUF bruttó (always present)
  price_netto          INTEGER,                   -- HUF nettó (when available)
  price_unit           TEXT NOT NULL,             -- 'm2'|'db'|'zsak'|'fm'|'m3'|'T'|'q'|'kg'|'tek'|'tabla'|'szal'
  price_secondary      INTEGER,                   -- second price (e.g. Ft/kg alongside Ft/zsak)
  price_secondary_unit TEXT,
  price_valid_until    TIMESTAMPTZ,               -- from priceValidUntil Schema.org meta

  -- Media
  image_url            TEXT,
  product_url          TEXT NOT NULL,

  -- Stock
  stock_raw            TEXT,            -- "Raktáron", "213 darab", "Rendelhető"
  in_stock             BOOLEAN,
  stock_quantity       INTEGER,         -- parsed number if available

  -- Ratings (where source provides them — Praktiker, OBI, gepesz.hu)
  rating               DECIMAL(2,1),    -- 0.0–5.0
  rating_count         INTEGER,

  -- Specs (dimensions, weight, pallet size, etc.)
  specs                JSONB DEFAULT '{}',

  -- Vector for AI semantic search
  -- Using 512 dims (text-embedding-3-small with dimensions=512) to stay within
  -- Supabase free tier 500MB. Quality loss vs 1536 dims: ~1-2%, negligible here.
  embedding            vector(512),
  embedding_input      TEXT,            -- the text that was embedded

  -- Timestamps
  scraped_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  UNIQUE (source_id, external_id)
);

-- Full-text search (using 'simple' — better than 'hungarian' for product names)
CREATE INDEX pricing_products_name_search_idx
  ON public.pricing_products USING GIN (name_search);

-- Vector similarity index (ivfflat — good for 512 dims, ~25k rows)
CREATE INDEX pricing_products_embedding_idx
  ON public.pricing_products USING ivfflat (embedding vector_cosine_ops)
  WITH (lists = 100);

-- Filtering indexes
CREATE INDEX pricing_products_source_idx    ON public.pricing_products (source_id);
CREATE INDEX pricing_products_category_idx  ON public.pricing_products (category);
CREATE INDEX pricing_products_trade_idx     ON public.pricing_products (trade);
CREATE INDEX pricing_products_in_stock_idx  ON public.pricing_products (in_stock) WHERE in_stock = true;
CREATE INDEX pricing_products_brand_tier_idx ON public.pricing_products (brand_tier);
CREATE INDEX pricing_products_price_idx     ON public.pricing_products (price_brutto, price_unit);

-- Auto-update name_search on insert/update
CREATE OR REPLACE FUNCTION public.update_pricing_name_search()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.name_search := to_tsvector('simple',
    COALESCE(NEW.name, '') || ' ' ||
    COALESCE(NEW.brand, '') || ' ' ||
    COALESCE(NEW.category, '') || ' ' ||
    COALESCE(NEW.description, '')
  );
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

CREATE TRIGGER pricing_products_search_trigger
  BEFORE INSERT OR UPDATE ON public.pricing_products
  FOR EACH ROW EXECUTE FUNCTION public.update_pricing_name_search();

ALTER TABLE public.pricing_products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "deny_all_direct_access" ON public.pricing_products
  AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false);

-- =============================================================================
-- STOCK — per-location inventory (Bauhaus, Praktiker, Tímár Vasker multi-store)
-- =============================================================================
CREATE TABLE public.pricing_stock (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id  UUID NOT NULL REFERENCES public.pricing_products(id) ON DELETE CASCADE,
  location_id UUID NOT NULL REFERENCES public.pricing_locations(id) ON DELETE CASCADE,
  quantity    INTEGER,
  status      TEXT NOT NULL CHECK (status IN ('in_stock', 'orderable', 'out_of_stock')),
  scraped_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (product_id, location_id)
);

CREATE INDEX pricing_stock_product_idx  ON public.pricing_stock (product_id);
CREATE INDEX pricing_stock_location_idx ON public.pricing_stock (location_id);

ALTER TABLE public.pricing_stock ENABLE ROW LEVEL SECURITY;
CREATE POLICY "deny_all_direct_access" ON public.pricing_stock
  AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false);

-- =============================================================================
-- HISTORY — price over time (written only when price changes)
-- Powers: single-product charts, category market index, construction cost index
-- =============================================================================
CREATE TABLE public.pricing_history (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id   UUID NOT NULL REFERENCES public.pricing_products(id) ON DELETE CASCADE,
  price_brutto INTEGER NOT NULL,
  price_netto  INTEGER,
  scraped_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX pricing_history_product_time_idx
  ON public.pricing_history (product_id, scraped_at DESC);

CREATE INDEX pricing_history_scraped_at_idx
  ON public.pricing_history (scraped_at DESC);

ALTER TABLE public.pricing_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY "deny_all_direct_access" ON public.pricing_history
  AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false);

-- =============================================================================
-- SCRAPE RUNS — audit log per source per run
-- =============================================================================
CREATE TABLE public.pricing_scrape_runs (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id         UUID REFERENCES public.pricing_sources(id),
  started_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at      TIMESTAMPTZ,
  products_scraped  INTEGER NOT NULL DEFAULT 0,
  products_new      INTEGER NOT NULL DEFAULT 0,
  products_updated  INTEGER NOT NULL DEFAULT 0,
  products_errors   INTEGER NOT NULL DEFAULT 0,
  status            TEXT NOT NULL DEFAULT 'running'
                    CHECK (status IN ('running', 'completed', 'failed', 'partial')),
  error_log         JSONB DEFAULT '[]'
);

CREATE INDEX pricing_scrape_runs_source_idx ON public.pricing_scrape_runs (source_id);
CREATE INDEX pricing_scrape_runs_started_idx ON public.pricing_scrape_runs (started_at DESC);

ALTER TABLE public.pricing_scrape_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "deny_all_direct_access" ON public.pricing_scrape_runs
  AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false);

-- =============================================================================
-- BOM CACHE — AI-generated bill-of-materials, cached 7 days
-- =============================================================================
CREATE TABLE public.pricing_bom_cache (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  query        TEXT NOT NULL,
  query_hash   TEXT UNIQUE NOT NULL,   -- SHA-256 of normalized query
  mode         TEXT NOT NULL DEFAULT 'cheapest'
               CHECK (mode IN ('cheapest', 'one_place', 'best_material')),
  bom          JSONB NOT NULL,         -- see BOM shape comment below
  total_min    INTEGER,                -- cheapest possible total (HUF)
  total_max    INTEGER,                -- most expensive total (HUF)
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at   TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '7 days')
);

-- BOM JSONB shape:
-- {
--   "items": [{
--     "material": "Knauf gipszkarton tábla 12,5mm",
--     "qty": 24,
--     "unit": "db",
--     "basis": "25m2 × 2 / 2.4m2 × 1.1 waste",
--     "matches": [{
--       "product_id": "uuid",
--       "name": "...",
--       "source": "praktiker",
--       "price_brutto": 3775,
--       "unit": "tabla",
--       "in_stock": true,
--       "image_url": "...",
--       "rating": 4.8,
--       "brand_tier": "premium"
--     }],
--     "price_median": 3500,
--     "price_min": 2450,
--     "price_max": 4100,
--     "line_total": 84000
--   }],
--   "mode": "cheapest",
--   "basket_by_source": [{          -- only for mode=one_place
--     "source": "praktiker",
--     "source_name": "Praktiker",
--     "coverage": 0.86,
--     "items_found": 6,
--     "items_total": 7,
--     "basket_total": 47200,
--     "missing": ["glett anyag"]
--   }]
-- }

CREATE INDEX pricing_bom_cache_expires_idx ON public.pricing_bom_cache (expires_at);

ALTER TABLE public.pricing_bom_cache ENABLE ROW LEVEL SECURITY;
CREATE POLICY "deny_all_direct_access" ON public.pricing_bom_cache
  AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false);

-- =============================================================================
-- BASKET INDEX — 20 canonical products for the construction cost index widget
-- =============================================================================
CREATE TABLE public.pricing_basket_index (
  category   TEXT PRIMARY KEY,
  product_id UUID REFERENCES public.pricing_products(id) ON DELETE SET NULL,
  weight     DECIMAL(5,4) NOT NULL,   -- must sum to 1.0 across all rows
  label      TEXT NOT NULL            -- human-readable, e.g. "Cement 25kg"
);

-- Weights reflect approximate share of a typical renovation budget
INSERT INTO public.pricing_basket_index (category, product_id, weight, label) VALUES
  ('alapanyag',    NULL, 0.08, 'Cement 25kg'),
  ('falazoanyag',  NULL, 0.10, 'Falazótégla'),
  ('szigeteles',   NULL, 0.10, 'EPS 10cm homlokzati'),
  ('gipszkarton',  NULL, 0.08, 'Gipszkarton tábla 12,5mm'),
  ('burkolat',     NULL, 0.08, 'Greslap 60×60cm'),
  ('faanyag',      NULL, 0.06, 'Fenyő gerenda 10×10cm'),
  ('acel',         NULL, 0.07, 'Betonacél ø12mm 6fm'),
  ('festek',       NULL, 0.06, 'Beltéri falfesték 15L'),
  ('vakolat',      NULL, 0.06, 'Gépi vakolat 40kg'),
  ('ragaszto',     NULL, 0.04, 'Csemperagasztó 25kg'),
  ('vizszereles',  NULL, 0.05, 'PVC cső 110mm 1fm'),
  ('csaptelep',    NULL, 0.04, 'Mosdócsaptelep egykaros'),
  ('szaniter',     NULL, 0.04, 'WC-csésze'),
  ('futes',        NULL, 0.06, 'Acéllemez radiátor'),
  ('villany',      NULL, 0.04, 'NYM-J 3×1,5mm² kábel'),
  ('ereszcsatorna',NULL, 0.04, 'Horganyzott ereszcsatorna 2m');
-- Note: product_id NULL until first scrape run links canonical products

ALTER TABLE public.pricing_basket_index ENABLE ROW LEVEL SECURITY;
CREATE POLICY "deny_all_direct_access" ON public.pricing_basket_index
  AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false);

-- =============================================================================
-- HELPER FUNCTIONS
-- =============================================================================

-- Vector similarity search (called from API routes)
CREATE OR REPLACE FUNCTION public.pricing_vector_search(
  query_embedding vector(512),
  match_threshold FLOAT DEFAULT 0.3,  -- cosine distance (lower = more similar)
  match_count     INT DEFAULT 10,
  filter_category TEXT DEFAULT NULL,
  filter_in_stock BOOLEAN DEFAULT NULL
)
RETURNS TABLE (
  id            UUID,
  name          TEXT,
  source_id     UUID,
  category      TEXT,
  trade         TEXT,
  price_brutto  INTEGER,
  price_netto   INTEGER,
  price_unit    TEXT,
  in_stock      BOOLEAN,
  image_url     TEXT,
  product_url   TEXT,
  brand         TEXT,
  brand_tier    TEXT,
  rating        DECIMAL,
  external_id   TEXT,
  similarity    FLOAT
)
LANGUAGE sql STABLE AS $$
  SELECT
    p.id, p.name, p.source_id, p.category, p.trade,
    p.price_brutto, p.price_netto, p.price_unit,
    p.in_stock, p.image_url, p.product_url,
    p.brand, p.brand_tier, p.rating, p.external_id,
    1 - (p.embedding <=> query_embedding) AS similarity
  FROM public.pricing_products p
  WHERE
    p.embedding IS NOT NULL
    AND (p.embedding <=> query_embedding) < match_threshold
    AND (filter_category IS NULL OR p.category = filter_category)
    AND (filter_in_stock IS NULL OR p.in_stock = filter_in_stock)
  ORDER BY p.embedding <=> query_embedding
  LIMIT match_count;
$$;

-- Category market index — weekly average price for a category
CREATE OR REPLACE FUNCTION public.pricing_category_index(
  p_category  TEXT,
  p_unit      TEXT,
  p_weeks     INT DEFAULT 52
)
RETURNS TABLE (
  week         DATE,
  avg_brutto   NUMERIC,
  min_brutto   INTEGER,
  max_brutto   INTEGER,
  sample_count BIGINT
)
LANGUAGE sql STABLE AS $$
  SELECT
    DATE_TRUNC('week', h.scraped_at)::DATE AS week,
    ROUND(AVG(h.price_brutto))             AS avg_brutto,
    MIN(h.price_brutto)                    AS min_brutto,
    MAX(h.price_brutto)                    AS max_brutto,
    COUNT(*)                               AS sample_count
  FROM public.pricing_history h
  JOIN public.pricing_products p ON p.id = h.product_id
  WHERE
    p.category   = p_category
    AND p.price_unit = p_unit
    AND h.scraped_at >= NOW() - (p_weeks || ' weeks')::INTERVAL
  GROUP BY DATE_TRUNC('week', h.scraped_at)
  ORDER BY week;
$$;

-- Construction cost index — weekly weighted basket value
CREATE OR REPLACE FUNCTION public.pricing_cost_index(
  p_weeks INT DEFAULT 52
)
RETURNS TABLE (
  week            DATE,
  index_value     NUMERIC,  -- weighted sum of basket prices
  index_base_100  NUMERIC   -- normalized: first week = 100
)
LANGUAGE sql STABLE AS $$
  WITH weekly AS (
    SELECT
      DATE_TRUNC('week', h.scraped_at)::DATE AS week,
      SUM(h.price_brutto * bi.weight)        AS weighted_sum
    FROM public.pricing_history h
    JOIN public.pricing_basket_index bi ON bi.product_id = h.product_id
    WHERE h.scraped_at >= NOW() - (p_weeks || ' weeks')::INTERVAL
    GROUP BY DATE_TRUNC('week', h.scraped_at)
    ORDER BY week
  ),
  base AS (
    SELECT weighted_sum AS base_value FROM weekly ORDER BY week LIMIT 1
  )
  SELECT
    w.week,
    ROUND(w.weighted_sum, 0)                           AS index_value,
    ROUND(w.weighted_sum / b.base_value * 100.0, 1)    AS index_base_100
  FROM weekly w, base b
  ORDER BY w.week;
$$;

-- =============================================================================
-- SEED DATA — pricing_sources
-- =============================================================================
INSERT INTO public.pricing_sources (slug, name, url, adapter_config) VALUES

-- General construction / big-box
('bauhaus',        'Bauhaus',              'https://www.bauhaus.hu',
  '{"discovery":"category-pages","js_render":false,"has_per_location_stock":true}'),

('praktiker',      'Praktiker',            'https://www.praktiker.hu',
  '{"discovery":"category-pages","js_render":true,"wait_for_ms":3000,"has_per_location_stock":true}'),

('obi',            'OBI',                  'https://www.obi.hu',
  '{"discovery":"category-pages","js_render":false,"has_per_location_stock":true}'),

-- Builders merchants (tüzép)
('epitoanyag',     'Építőanyag.hu',        'https://epitoanyag.hu',
  '{"discovery":"category-pages","js_render":false,"has_price_valid_until":true}'),

('marteam',        'Már-Team Tüzép',       'https://marteamtuzep.hu',
  '{"discovery":"sitemap","platform":"woocommerce","js_render":false}'),

('ujhaz',          'újHÁZ Centrum (Kelépker)', 'https://ujhaz-epitoanyag.hu',
  '{"discovery":"category-pages","js_render":false,"has_netto_price":true}'),

('kezertuzep',     'Kézér Tüzép',          'https://www.kezertuzep.hu',
  '{"discovery":"sitemap","js_render":false,"trade_units":true}'),

('bauplaza',       'BAUplaza',             'https://bauplaza.hu',
  '{"discovery":"sitemap","js_render":false,"null_price_text":"Ár nélkül"}'),

('tuzepshop',      'Tüzép Shop',           'https://www.tuzepshop.hu',
  '{"discovery":"sitemap","js_render":true,"wait_for_ms":3000,"has_netto_price":true}'),

-- Steel specialist
('timarvasker',    'Tímár Vaskereskedelem','https://timarvasker.hu',
  '{"discovery":"category-pages","js_render":false,"has_per_location_stock":true,"locations":7}'),

-- Plumbing / HVAC / Sanitary
('merkapt',        'Merkapt Online',       'https://merkaptonline.hu',
  '{"discovery":"category-pages","js_render":false,"has_sale_price":true}'),

('gepesz',         'Gépész Webáruház',     'https://gepesz.hu',
  '{"discovery":"category-pages","js_render":false,"sku_format":"BRAND_partnumber"}'),

('netszerelveny',  'Netszerelveny.hu',     'https://netszerelveny.hu',
  '{"discovery":"category-pages","js_render":false}'),

-- Paint / coatings
('anda',           'Anda Festékáruház',    'https://www.anda.hu',
  '{"discovery":"sitemap-gz","js_render":false,"has_netto_price":true,"sitemap":"sitemap1.xml.gz"}'),

('festekarena',    'FestékAréna',          'https://www.festekarena.hu',
  '{"discovery":"category-pages","platform":"shoprenter","js_render":false}'),

-- Electrical
('celon',          'Celon.hu',             'https://www.celon.hu',
  '{"discovery":"category-pages","js_render":false,"url_pattern":"/{cat}-{id}/{product}-{id}.html"}'),

('villanyonline',  'Villanyonline.hu',     'https://www.villanyonline.hu',
  '{"discovery":"category-pages","js_render":false,"depth":3,"has_netto_price":true}'),

-- Drywall / insulation specialist
('aversepitoanyag','Avers Építőanyag',     'https://www.aversepitoanyag.hu',
  '{"discovery":"category-pages","platform":"unas","js_render":false,"stock_unit":"tabla"}'),

-- Steel + gutters
('vasanyag',       'Vasanyag.hu',          'https://www.vasanyag.hu',
  '{"discovery":"category-pages","js_render":false,"has_netto_price":true}'),

-- Reference / validation (not a real webshop — scrape aggregated prices)
('epitoanyagar',   'Építőanyag Ár (referencia)', 'https://epitoanyagar.hu',
  '{"discovery":"fixed-urls","type":"reference","scrape_pages":["cement-ara","betonacel-ara","tegla-ara","gipszkarton-ara","kozetgyapot-ara","eps-ara","terko-ara","osb-lap-ara","soder-ara"]}');

-- =============================================================================
-- SEED DATA — pricing_locations (known confirmed locations)
-- =============================================================================
-- Bauhaus
INSERT INTO public.pricing_locations (source_id, name, city, address)
SELECT s.id, loc.name, loc.city, loc.address
FROM public.pricing_sources s,
  (VALUES
    ('Bauhaus Csepel (Raktár)', 'Budapest', 'Budapest, Csepel'),
    ('Bauhaus Szigetszentmiklós', 'Szigetszentmiklós', 'Szigetszentmiklós'),
    ('Bauhaus Maglód', 'Maglód', 'Maglód'),
    ('Bauhaus Dunakeszi', 'Dunakeszi', 'Dunakeszi')
  ) AS loc(name, city, address)
WHERE s.slug = 'bauhaus';

-- Tímár Vasker (7 confirmed GPS locations)
INSERT INTO public.pricing_locations (source_id, name, city, address, lat, lng)
SELECT s.id, loc.name, loc.city, loc.address, loc.lat, loc.lng
FROM public.pricing_sources s,
  (VALUES
    ('Tímár Vasker Fót',            'Fót',           '2151 Fót, Galamb József u. 1.',                    47.5997, 19.1870),
    ('Tímár Vasker Szada',          'Szada',          '2111 Szada, Dózsa Gy. u. 151.',                   47.6420, 19.3011),
    ('Tímár Vasker Vecsés',         'Vecsés',         '2220 Vecsés, Széchenyi utca 80.',                 47.4144, 19.2351),
    ('Tímár Vasker Érd',            'Érd',            '2030 Érd, Velencei út 18.',                       47.3761, 18.9111),
    ('Tímár Vasker Budakeszi',      'Budakeszi',      '2092 Budakeszi, Bianka u. 10.',                   47.4994, 18.9136),
    ('Tímár Vasker Pilisvörösvár',  'Pilisvörösvár',  '2085 Pilisvörösvár, Ipari Park, Szent László u. 6.', 47.6156, 18.9303),
    ('Tímár Vasker Tatabánya',      'Tatabánya',      '2800 Tatabánya, Erdész u. 1.',                    47.5836, 18.3920)
  ) AS loc(name, city, address, lat, lng)
WHERE s.slug = 'timarvasker';

-- Single-location stores
INSERT INTO public.pricing_locations (source_id, name, city, address)
SELECT s.id, loc.name, loc.city, loc.address
FROM public.pricing_sources s
JOIN (VALUES
  ('kezertuzep',     'Kézér Tüzép',              'Zagyvarékas',        '5051 Zagyvarékas, Külterület'),
  ('tuzepshop',      'Tüzép Shop',               'Budapest',           'Budapest'),
  ('epitoanyag',     'Építőanyag.hu (Göd)',       'Göd',                '2132 Göd, Ady Endre út 121.'),
  ('bauplaza',       'BAUplaza Szigetszentmiklós','Szigetszentmiklós',  'Szigetszentmiklós'),
  ('marteam',        'Már-Team Tüzép (Pomáz)',    'Pomáz',              'Pomáz'),
  ('merkapt',        'Merkapt Online',            'Budapest',           'Budapest'),
  ('gepesz',         'Gépész Webáruház',          'Budapest',           'Budapest'),
  ('netszerelveny',  'Netszerelveny.hu',          'Demjén',             '3395 Demjén, Dózsa György utca 15.'),
  ('anda',           'Anda Festékáruház',         'Budapest',           '1106 Budapest, Tarkarét utca 2.'),
  ('festekarena',    'FestékAréna',               'Budapest',           'Budapest'),
  ('vasanyag',       'Vasanyag.hu (Erdőkertes)',  'Erdőkertes',         '2113 Erdőkertes, Fő utca 17-19.')
) AS loc(slug, name, city, address) ON s.slug = loc.slug;
