# Material Pricing — PoC Spec & Research Log

> **Goal:** Build a construction material price database by crawling Hungarian hardware stores (Bauhaus, Praktiker, OBI + trade-specific shops). Use it to suggest median market prices when contractors build quotes.
>
> **Status:** Research confirmed ✅ — PoC build pending
> **Last updated:** 2026-11-30

---

## 1. Feasibility — What We Confirmed

### Bauhaus.hu scraping works

Tested with Firecrawl (`firecrawl_scrape`). Results:

- **Category listing pages** return 40 products per page with name, price/m², price/carton, and product URL.
- **Product detail pages** expose structured Open Graph meta tags: `product:price:amount` (number) and `product:price:currency` (always `HUF`) — parseable without fragile CSS selectors.
- Full specs available on detail pages: SKU, brand, dimensions, weight, store stock per location.
- No login required. Pages load correctly with Firecrawl's basic proxy.
- Note: a "company account blocked" banner appears but does not block content.

### Sample data extracted (Bauhaus tiles category, 2026-11-30)

| Product | SKU | Price | Unit |
|---|---|---|---|
| LAPIS NATURAL Greslap (60x120cm, 1.44m²) | 33503754 | 7 990 Ft | /m² |
| ARONA Greslap (szürke, 59.8x119.8cm) | 30792605 | 9 990 Ft | /m² |
| CALACATTA ROMA greslap (60x60cm) | — | 8 490 Ft | /m² |
| TRAVERTINO padlólap (30x60cm) | 28452427 | 3 990 Ft | /m² |
| METRO Falicsempe (10x20cm, fényes) | 30625598 | 6 989 Ft | /m² |
| PURE WOOD greslap (18.5x59.8cm) | 29872435 | 5 990 Ft | /m² |

### Confirmed product detail (Bauhaus, 2026-11-30)

```
Name:     VOLTOMAT HEATING Konvektor DUBBE (fehér, 2000W)
SKU:      27665365
Price:    11 990 Ft
Currency: HUF
Brand:    VOLTOMAT HEATING
Specs:    2000W, 20m², 3 power levels, 59×21×41.5cm, 3.98kg
Stock:    Csepel 103 · Szigetszentmiklós 101 · Maglód 55 · Dunakeszi 71
```

---

## 2. URL Patterns

### Bauhaus.hu

```
Homepage:         https://www.bauhaus.hu
Category page:    https://www.bauhaus.hu/[category-slug].html          (40 products/page)
Category page 2:  https://www.bauhaus.hu/[category-slug].html#page=2   (hash pagination — JS, requires waitFor:2000)
Product page:     https://www.bauhaus.hu/[cat]/[product-slug]/[SKU].html
```

**Pagination note (confirmed 2026-12):** `?p=N` query string is IGNORED — pagination is JavaScript hash-based (`#page=N`).
Bauhaus uses infinite scroll: `#page=2` appends pages 1+2 together (cumulative), not a true page replace.
Sitemaps are blocked (403 WAF). Subcategory nav links are JavaScript-only (not in HTML).
**Coverage cap: ~40 products per category URL.** The Elasticsearch API (`elastic.php`) would give full access
but requires Cloudflare session cookies — not accessible via plain HTTP or Firecrawl.

### Bauhaus category URLs used (22 confirmed)

See `src/lib/pricing/adapters/bauhaus.js` CATEGORY_CONFIGS for the full list.
Key sections: epitoanyag-felujitas (construction), padlo-es-fal (tiles/flooring), hutes-es-futes (heating),
furdoszoba-es-konyha (bathroom), ajto-es-ablak (doors/windows), lampa-es-elektromos-cikk (electrical).

---

### Praktiker.hu — What We Confirmed (2026-12)

**Store profile:** Largest Hungarian DIY/construction chain, 15,732 construction products, 23 stores nationwide.

**Key discovery: Direct REST API — no Firecrawl needed.**

The Next.js SSR page embeds full product data in `__NEXT_DATA__` JSON. The same data comes from a
public REST API that works with plain `fetch()`:

```
GET https://api.praktiker.hu/v1/category/items?query=&id=CATEGORY_ID&page=N&perPage=100&orderBy=
→ 200 OK — JSON: { products: [...], productCount: N, links: { next, last } }
```

**No authentication, no Firecrawl, no browser rendering needed.**

**Product JSON shape:**
```json
{
  "id": 406520,
  "name": "Baumit szárazbeton 25 kg",
  "price": { "price": 2199, "unitPrice": 88, "oldPrice": null },
  "photos": { "main": "https://webimg.praktiker.hu/...406520_01.png" },
  "stocks": { "321": true, "322": true, ... },
  "countStar": { "countStarred": 4.8, "countStar": 20 },
  "url": "/epites-felujitas/.../p/406520",
  "productItemUnit": "darab"
}
```

**Gotchas:**
- `price.price` is already a parsed integer (HUF) — no dot-separator parsing needed
- `productItemUnit` can be a non-string object — guard with `typeof === 'string'`
- `countStar` shape: `{ countStarred: 4.8, countStar: 20 }` (not `avg`/`count`)
- `stocks` is `{ storeId: boolean }` — count `true` values for in-stock store count
- Category IDs are **not sequential** — must be discovered from category portal pages
  (`/epites-felujitas/cp` → subcategory `href="/path/c/NNN"` links in HTML)

**Rate limiting:**
- 422 triggered at ~10 req/s (parallel batches). Sequential at 1 req/s is safe.
- Adapter retries 422/429 with 15s/30s backoff before giving up on a page.
- Full 118-category run takes ~8–10 minutes, ~400–500 total requests.

**Padlófűtés (underfloor heating):** NOT in Praktiker's catalog. Use Merkapt or Gépész.

**118 confirmed category IDs** — see `src/lib/pricing/adapters/praktiker.js` CATEGORY_CONFIGS.
Covers all contractor trades: alapozás, vakolás, gipszkarton, szigetelés, festés, burkolás,
faanyag, rögzítés, villanyszerelés, vízszerelés, fűtés, tető, fürdőszoba, lépcső, klíma, ajtó/ablak.

---

## 3. Target Stores — Phase 1

| Store | URL | Coverage | Status | Scrape method |
|---|---|---|---|---|
| Bauhaus | bauhaus.hu | General construction | ✅ confirmed | Category listing pages (40/page, server-rendered) |
| Kézér Tüzép | kezertuzep.hu | Builders merchant — bulk materials, timber, steel, masonry, drywall | ✅ confirmed | Sitemap → product pages |
| Tüzép Shop | tuzepshop.hu | Broad construction + tools, Porotherm/Ytong, insulation, gipszkarton, plumbing | ✅ confirmed | Category pages (`waitFor: 3000`) |
| Építőanyag.hu | epitoanyag.hu | Largest online catalog, 150 manufacturers, exact stock counts, dual unit prices | ✅ confirmed | Category pages (server-rendered, plain fetch) |
| BAUplaza | bauplaza.hu | Tüzéptelep, timber, concrete products, insulation, drywall, doors — Szigetszentmiklós area | ✅ confirmed | Category pages (server-rendered, plain fetch) |
| Tímár Vaskereskedelem | timarvasker.hu | Steel specialist — rebar, hollow sections, U/IPE/T steel, wire mesh, sheet metal, wire fence. 7 locations around Budapest | ✅ confirmed | Category pages (`/[cat]/k`, server-rendered) |
| Már-Team Tüzép | marteamtuzep.hu | Full-range tüzép in Pomáz — insulation, bricks, roofing, paving, drywall, timber, cement. WooCommerce. | ✅ confirmed | Product sitemap (3 parts) → product pages (server-rendered) |
| újHÁZ (Kelépker Kft.) | ujhaz-epitoanyag.hu | újHÁZ Centrum franchise — Tatabánya. Insulation, roofing, masonry, sanitary, paving, windows. Nettó+bruttó prices, UH- SKUs. ~200 franchise members nationwide. | ✅ confirmed | Category pages (server-rendered) |
| **Gépész Webáruház** | gepesz.hu | **Plumbing/HVAC specialist** — taps, pumps, radiators, boilers. 22 stores. Mofém, KLUDI, HANSGROHE, Grohe. | ✅ confirmed | Category pages (server-rendered) |
| **Szatmári Fürdőszoba** | szatmari.hu | Szaniter specialist — mosdók, WC-csészék, csaptelepek. Bruttó prices + SAP SKUs. 200+ mosdók, 230+ WC. Joomla-based. | ⚠️ proxy-blocked | Direct scrape fails (ERR_TUNNEL). Prices confirmed via Google index (22 899–39 900 Ft range). Use `fetch()` directly. |
| **Merkapt Online** | merkaptonline.hu | **Víz-gáz-fűtés-fürdőszoba specialist** — closes BOTH szaniter AND fűtés gaps. Kazánok (Supernova, Bosch), radiátorok, hőszivattyúk, padlófűtés, bojlerek, fan-coilok + mosdók, WC-k, kádak, zuhanytálcák, csaptelepek (Hansgrohe, HeinrichSchulte, Remer). Both regular and sale prices. Huge sitemap (1.88MB). | ✅ confirmed | Category pages + product pages (server-rendered, `/[cat]/[subcat]/[sku]-[slug]`) |
| **Netszerelveny.hu** | netszerelveny.hu | Plumbing wholesale — 3,962 products (pipes, fittings, valves). Single location (Demjén). | ✅ confirmed | Category pages (server-rendered) |
| **Avers Építőanyag** | aversepitoanyag.hu | Drywall, insulation, roofing, Mapei, vasanyagok. Exact "tábla" stock counts. UNAS platform. | ✅ confirmed | Category pages (server-rendered) |
| **Anda Festékáruház** | anda.hu | Hungary's largest paint stock — 25 stores nationwide. Páva/Hunor own brands + Poli-Farbe, Dulux, Belinka. Bruttó+nettó prices. | ✅ confirmed | Homepage + product pages (server-rendered, gzipped sitemap) |
| **FestékAréna** | festekarena.hu | **Paint & plaster specialist** — falfesték, vakolat, glett, Baumit/Dulux/Mapei/Poli-Farbe. Budapest. | ✅ confirmed | Product pages + category pages (Shoprenter, server-rendered) |
| **vasanyag.hu** | vasanyag.hu | Steel + gutters — betonacél, zártszelvény, hegesztett háló + ereszcsatorna. Nettó+bruttó. Erdőkertes + Budapest. | ✅ confirmed | Category pages (`/erdokertes/[cat]/[subcat]`, server-rendered) |
| **epitoanyagar.hu** | epitoanyagar.hu | 📊 Price aggregator — 69 materials, avg + range, 20 cities. Use as validation. | ✅ reference | Scrape `/[material]-ara/` pages |
| Winkler Tüzép | winklertuzep.hu | 20,000+ products, regional tüzép. UNAS-like custom platform. | ⚠️ partial | Subcategory URL pattern known, prices not yet extracted |
| **celon.hu** | celon.hu | Electrical specialist — switches, sockets, distribution, Panasonic/Schneider/Legrand. Single location. | ✅ confirmed | Category pages (server-rendered, `/[cat]-[id]/[product]-[id].html`) |
| Daniella Villamosság | daniella.hu | 44 stores, 33 years, electrical specialist. | ❌ login wall | B2B — prices require account login |
| **villanyonline.hu** | villanyonline.hu | Electrical — distribution boxes, switches, cables. VIKO, Legrand, Schneider. Bruttó + nettó prices. | ✅ confirmed | **3rd-level URLs only** — `/cat-id/subcat-id/subsubcat-id` |
| Praktiker | praktiker.hu | Largest construction range (15,732 products) — tiles, insulation, doors, windows, cement, drywall, electrical, plumbing, flooring. 23 stores nationwide | ✅ **adapter built** | **Direct REST API — no Firecrawl.** `api.praktiker.hu/v1/category/items?id=NNN&page=N&perPage=100` |
| OBI | obi.hu | General DIY + construction — tiles, adhesives, insulation, timber, windows. 15+ stores nationwide | ✅ confirmed | Product pages (server-rendered); category pages need store context |

### Kézér Tüzép — What We Confirmed (2026-11-30)

**Store profile:** Small tüzép (builders merchant) in Zagyvarékas, sells bulk/trade materials not found in big-box stores — rebar, hollow sections, bricks, aggregates, timber, drywall, bagged mortars. Excellent for trade-realistic pricing.

**Scraping approach:**
1. `GET /sitemap.xml` → parse all `/webaruhaz/[category]/[ID]/[slug]` URLs
2. Scrape each product page individually → extract from Open Graph meta tags

**Product page data (confirmed):**
```
meta: price          → "570"       (number string)
meta: priceCurrency  → "HUF"
meta: product:id     → "ID_1831"   (internal ID)
meta: availability   → "http://schema.org/InStock"
body: stock count    → "213 darab"
body: unit           → "/ db"
body: description    → dimensions, pallet count, etc.
```

**Category listing pages:** redirect to homepage — JS-rendered, not directly scrapeable as a list. Use sitemap instead to discover all product URLs.

**Sample prices extracted (2026-11-30):**

| Product | ID | Price | Unit | Category | Stock |
|---|---|---|---|---|---|
| Tégla VIABLOKK 10cm (600x200x100) | 1831 | 570 Ft | db | Falazó elemek | 213 db |
| Kőpor 0-4mm | 1918 | 2 500 Ft | q | Ömlesztett anyag | 206 q |
| Betonacél térháló 4x150x150 | 247 | 6 690 Ft | db | Betonvas, térháló | 128 db |
| Kő - fehér 0-22mm (dolomit) | 182 | 10 800 Ft | T | Ömlesztett anyag | 19 T |
| Zártszelvény 40x20x2 6fm | 715 | 5 600 Ft | szál | Zártszelvény | 127 szál |
| Barkácsléc L 20x20 | 1161 | 650 Ft | fm | Fűrészáru | 52 fm |
| Tégla B-30 (30x14x17) 184db/rkl | 71 | 430 Ft | db | Falazó elemek | 1290 db |
| Sóder 0-24mm osztályozott | 188 | 15 000 Ft | m3 | Ömlesztett anyag | 14 m3 |
| Flexibilis ragasztó MAPEI Kerabond T.Plus 25kg | 202 | 5 089,99 Ft | zs | Ragasztók | 52 zs |
| Tetőléc NORMÁL (2,5x5,0) 3,0m | 2284 | 630 Ft | db | Fűrészáru | 87 db |

**Known category URL slugs (from sitemap):**
```
/webaruhaz/fureszaruk-faanyagok-barkacslecek/   (timber, lumber, batten)
  subcategories: gerenda, szarufa, pallo, deszka-gyalult-deszka, tetolec, osb-lap, lamberia, ...
/webaruhaz/falazo-elemek-athidalok/              (bricks, lintels)
/webaruhaz/omlesztett-soder-kavics-ko-homok-fold/ (bulk aggregates)
/webaruhaz/zartszelveny-terhalo-betonvas-trapezlemez/  (steel sections, rebar, mesh)
  subcategories: betonvas-terhalo, zartszelveny, ...
/webaruhaz/zsakos-kiszerelesu-anyagok-adalekok/  (bagged cement, mortar, plaster)
  subcategories: ragasztok-habarcs-vakolat, ...
```

### epitoanyag.hu — What We Confirmed (2026-11-30)

**Store profile:** Established online építőanyag webshop, 28 years, 150 manufacturers, nationwide shipping. Probably the broadest catalog of any Hungarian online building materials store. Part of the Árukereső ecosystem with 915 verified reviews.

**Scraping approach:** Plain `fetch()` — fully server-rendered, no JS needed. Discover products via category pages.

**URL structure:** `https://epitoanyag.hu/[product-slug]-pVUgt[base64(numeric_id)]`
- `pVUgt` is a fixed prefix; the suffix is base64-encoded numeric ID
- Category URLs: `/[main-cat]-c[id]` or `/[main]/[sub]-c[id]`

**Outstanding extras vs other stores:**
- **Exact stock count** in body: "Raktáron: 1 417 zsák" — not just in/out boolean
- **Dual unit price** already normalized: "2 190 Ft/zsák" + "88 Ft/kg"
- **`priceValidUntil`** in Schema.org meta — built-in cache invalidation signal
- **Technical PDF datasheets** linked per product (safety sheet, spec sheet)
- **Schema.org structured data** throughout — `sku`, `priceCurrency`, `priceValidUntil`, `applicableCountry`

**Sample prices extracted (2026-11-30):**

| Product | SKU | Price | Unit | Bonus unit | Stock |
|---|---|---|---|---|---|
| Duna-Dráva cement 32,5 R, 25 kg | UH-001571 | 2 190 Ft | zsák | 88 Ft/kg | 1 417 zsák |
| Baumit szárazbeton 25 kg | UH-630640 | 1 570 Ft | zsák | 63 Ft/kg | Raktáron |
| újHÁZ Styrokleber polisztirol ragasztó 25 kg | UH-267549 | 2 710 Ft | zsák | 108 Ft/kg | Raktáron |
| Ursa DF 39 12,5 cm üveggyapot filc | UH-832817 | 1 230 Ft | m² | — | Raktáron |
| Dörken Delta-Reflex párazáró fólia 1,5×50m | UH-112894 | 1 275 Ft | m² | — | Raktáron |
| ABeton Borostyán térkő 40×40×6 cm | UH-436094 | 980 Ft | db | 6 125 Ft/m² | Raktáron |
| NAFI kerítésfedlap fehér 40×100×4 cm | UH-329439 | 11 430 Ft | fm | — | Raktáron |
| Semmelrock Rivago kerítéselem 20×40×16 cm | UH-264682 | 1 500 Ft | db | — | Raktáron |
| Fakro Komfort padlásfeljáró LWK 305 70×130 cm | UH-105287 | 93 500 Ft | db | — | Raktáron |

**Category URL structure (from homepage):**
```
/epitoanyag-c1425650              Építőanyag (main)
  /epitoanyag/vakolat-csemperagaszto-habarcs-cement-szilikon-c9596
    /epitoanyag/.../cement-c9610
  /epitoanyag/szigeteles/hoszigeteles-hangszigeteles-c9584
  /epitoanyag/tetofedes/tetocserep-tetocserep-kiegeszito-c9530
/kert-c1425654                    Kert
  /kert/terburkolat-c1428825
/belsoepiteszet-c1425652          Belsőépítészet
/faanyag-c1425653                 Faanyag
/nyilaszaro-c9573                 Nyílászáró
  /nyilaszaro/homlokzati-nyilaszaro-c1459596
/barkacs-c823197                  Barkács
```

---

### Phase 2 — Specialist & Regional Sources

#### Plumbing / HVAC / Sanitary — Full specialist

| Store | URL | Status | Notes |
|---|---|---|---|
| **Gépész Webáruház** | gepesz.hu | ✅ confirmed | 22 stores nationwide. Csaptelepek, szivattyúk, radiátorok, kondenzációs kazánok. Brands: Mofém, KLUDI, HANSGROHE, Grohe, Ravak. SKU: `MANUFACTURER_partno`. Server-rendered, no JS. 33 pages of taps alone. |
| **Netszerelveny.hu** | netszerelveny.hu | ✅ confirmed | 3,962 water/gas/heating fitting products. Single location: Demjén (near Eger). Prices confirmed (695–19,940 Ft range seen). Part of timarszerszam.hu network. Good for plumbing wholesale materials. |

**gepesz.hu sample prices (2026-11-30):**

| Product | SKU | Price | Stock |
|---|---|---|---|
| ARCO VITAQ Nano Dual kerti csap | ARC_00472 | 7 283 Ft | RAKTÁRON |
| MOFÉM Junior Evo mosdó csaptelep | MOF_150-0057-00 | 22 795 Ft | RAKTÁRON |
| MOFÉM Eurosztár mosogató csaptelep | MOF_142-0148-00 | 17 395 Ft | RAKTÁRON |
| KLUDI D-Vise mosdó csaptelep | KLU_371810590 | 28 990 Ft | RAKTÁRON |
| HANSGROHE Ibox Universal falsík alatti alaptest | HGR_01800180 | 44 490 Ft | RENDELHETŐ |
| ALBERTONI takarórózsa 3/4" | ALB_R50105 | 603 Ft | RAKTÁRON |

#### Electrical

**Key finding: Praktiker already covers electrical with 1,604 products across 81 pages.** A dedicated specialist is a bonus, not a necessity.

**Praktiker electrical confirmed (via `/epites-felujitas/villanyszereles/c/699`):**

| Product | SKU | Price |
|---|---|---|
| Mentavill kábelcsatorna öntapadós 10×8mm 2m | 235468 | 789 Ft (395 Ft/m) |
| Schneider Asfora egypólusú kapcsoló fehér | 299147 | 1 599 Ft |
| Mentavill földelt dugalj fehér | 223402 | 889 Ft |
| Mentavill dupla földelt dugalj | 223403 | 1 199 Ft |
| Kábeldob 25m fém talppal | 289855 | 12 990 Ft |
| Lengőcsatlakozó 20m 3×1,5mm² | 411116 | 8 999 Ft |
| Mentavill kábelkötegelő 98×2,5mm 100db | 66621 | 799 Ft |

Subcategories: villanyszerelési anyag · kábel · villanykapcsoló · csatlakozóaljzat · keret · alternatív kapcsoló · csillárkapcsoló. Brands: Schneider, Legrand, Mentavill, Tracon, Wago, Pipelife.

| Store | URL | Status | Notes |
|---|---|---|---|
| **Praktiker** (electrical) | praktiker.hu/epites-felujitas/villanyszereles/c/699 | ✅ already confirmed | 1,604 products, 81 pages, 23 stores. Covers switches, sockets, cable trays, junction boxes, cables, Schneider/Legrand. **Sufficient for PoC.** |
| **celon.hu** | celon.hu | ✅ confirmed | Specialist electrical: Moduláris készülékek, Kapcsolók-Konnektorok, Energiaelosztás és szerelés, Segédanyagok, Vezeték kötéstechnika. Brands: Panasonic, Schneider Electric, Legrand. Server-rendered, prices confirmed. URL: `/[cat]-[id]/[product-slug]-[id].html` |
| **villanyonline.hu** | villanyonline.hu | ✅ confirmed | Products only appear at **3rd-level URLs** (`/cat/subcat/subsubcat`). Levels 1–2 are navigation-only. Bruttó + nettó prices, Cikkszám, manufacturer. Server-rendered. |

**villanyonline.hu sample prices (süllyesztett kiselosztók, 2026-11-30):**

| Product | Cikkszám | Bruttó | Nettó | Stock |
|---|---|---|---|---|
| MSK 4 süllyesztett kiselosztó 4 modul VIKO IP40 | 90916004 | 1 020 Ft | 803 Ft | Raktáron |
| MSK 2 süllyesztett kiselosztó 2 modul VIKO IP40 | 90916002 | 855 Ft | 673 Ft | Raktáron |
| MSK 6 süllyesztett kiselosztó 6 modul VIKO IP40 | 90916006 | 2 010 Ft | 1 583 Ft | Raktáron |
| MSK 8 süllyesztett kiselosztó 8 modul | — | 2 750 Ft | 2 165 Ft | Raktáron |
| MSK 12 süllyesztett kiselosztó 12 modul | — | 4 055 Ft | 3 193 Ft | Raktáron |

**URL structure (critical — products only at level 3):**
```
Level 1 (navigation): /villanyszerelesi-anyagok-163
Level 2 (navigation): /villanyszerelesi-anyagok-163/lakaselosztok-165
Level 3 (products ✅): /villanyszerelesi-anyagok-163/lakaselosztok-165/sullyesztett-167
```
Adapter must enumerate all level-3 URLs — no sitemap, so must crawl level-2 pages to discover level-3 subcategory links.
| **1000volt.hu** | 1000volt.hu | ❌ bot-blocked | Anti-bot CAPTCHA (Mediacenter.hu). 403 even with stealth proxy. Skip. |
| **daniella.hu** | daniella.hu | ❌ login wall | B2B — 44 stores but prices are account-specific. Not scrapeable. Skip. |

**celon.hu sample prices (Kapcsolók-Konnektorok, 2026-11-30):**

| Product | Price | Stock |
|---|---|---|
| THEA OPTIMA Szerelőkeret 2 modulos — Panasonic | 192 Ft | Raktáron |
| ASFORA Egyes keret fehér EPH5800121 — Schneider Electric | 197 Ft (orig. 203 Ft) | Raktáron |

Note: electrical components are inherently cheap (192–800 Ft range for frames, connectors). This is correct — contractors price electrical labour separately and only need material cost reference.

#### More Regional Tüzéps

| Store | URL | Status | Notes |
|---|---|---|---|
| **Winkler Tüzép** | winklertuzep.hu | ⚠️ partial | "20,000+ products". Category structure confirmed: EPS/kőzetgyapot/üveggyapot subcategories visible. `priceCurrency: HUF` in metadata. URL pattern: `/shop/[Cat]-kategoria_[Subcat]-alkategoria`. Products are in subcategory pages — needs correct product page URL format. |
| **Avers Építőanyag** | aversepitoanyag.hu | ✅ confirmed | UNAS platform. Drywall, insulation, roofing, Mapei products, vasanyagok. Exact stock in "tábla" units. Single location. |

**aversepitoanyag.hu sample prices (gipszkarton, 2026-11-30):**

| Product | Price | Stock |
|---|---|---|
| Normál gipszkarton 1200x2000x12,5cm | 2 450 Ft/tábla | 480 tá |
| Impregnált gipszkarton 1200x2000x12,5cm | 3 775 Ft/tábla | 103 tá |
| Tűzgátló gipszkarton 1200x2000x12,5cm | 3 720 Ft/tábla | 138 tá |
| Hajlítható gipszkarton 1200x2600x6,5cm | 10 770 Ft/tábla | 6 tá |

#### Paint, Plaster & Coatings (Festék / Vakolat)

| Store | URL | Status | Notes |
|---|---|---|---|
| **Anda Festékáruház** | anda.hu | ✅ confirmed | **25 stores nationwide**. Own brands: Páva (homlokzatfesték, beltéri festék), Hunor (ragasztók, tömítők). Plus Poli-Farbe, Dulux, Belinka, Bori, Coror, Dunaplaszt. Bruttó+nettó prices on homepage. Sitemap: `sitemap1.xml.gz` (gzipped). URL adapter note: homepage uses obfuscated `landing.ashx?d=...` tracking links — real product URLs are `/[product-slug]`. |
| **FestékAréna** | festekarena.hu | ✅ confirmed | Dedicated paint specialist, since 1991. Shoprenter platform. Categories: Falfestés, Fémfestés, Fafestés, Hőszigetelő rendszerek (→ vakolat!), Glettek/Gipszek, Speciális festékek. Brands: Baumit, Poli-Farbe, Dulux, Supralux/Trilak, Mapei, Caparol, Sadolin. Single location Budapest + nationwide delivery. |
| straubingerkft.hu | straubingerkft.hu | ❌ skip | Site contains injected casino spam text — likely compromised. Not a reliable source regardless of product range. |

**festekarena.hu sample prices (2026-11-30):**

| Product | Price | Note |
|---|---|---|
| Supralux GEMINI magasfényű parkettalakk 2,5 L | 17 851 Ft | orig. 18 990 Ft |
| Sadolin QUICKSTEP fényes parkettalakk | 6 101 Ft | orig. 6 490 Ft |
| Baumit KlimaGlätte légáteresztő glettanyag | 7 490 Ft | Készleten |
| Baumit Nivello Duo önterülő aljzatkiegyenlítő | 4 890 Ft | Készleten |
| Dulux EasyCare mosás dörzsálló falfesték | 7 981 Ft | orig. 8 490 Ft |
| Mapei Purtop Easy T vízszigetelő bevonat | 74 990 Ft | Készleten |

**URL structure:** `/[product-name-slug]-[product_id]` — no subcategory depth issue.

**What's key for contractors:** The `/szakmunkak_345/homlokzati_szigeteles_277/homlokzati_vakolatok_nemesvakolatok_310` path covers external plaster/coatings (Baumit, Poli-Farbe) which is exactly what goes on a renovation quote.

---

#### Ereszcsatorna (Gutters / Rainwater)

| Store | URL | Status | Notes |
|---|---|---|---|
| **Építőanyag.hu** (ereszcsatorna) | epitoanyag.hu/epitoanyag/ereszcsatorna-c651023 | ✅ confirmed | **577 products**, brands: Colorferr (acél + alu), Galeco (PVC + STAL). All subcategories: acél, PVC, alumínium, ereszalja, kiegészítő. `priceValidUntil` metadata. Same platform already confirmed. |
| **Vasanyag.hu** | vasanyag.hu/erdokertes/badogostermekek/ereszcsatorna | ✅ confirmed | Vas-Fémker Kft., Erdőkertes + Budapest (Lőrinci út). **Nettó + bruttó prices**. Full steel + metal specialist with gutter section. Also covers: betonacél, zártszelvény, hegesztett háló — overlaps with Tímár Vasker, adds 2nd location. |

**Epitoanyag.hu ereszcsatorna sample prices (2026-11-30):**

| Product | SKU | Price |
|---|---|---|
| Colorferr 25 horganyzott ereszcsatorna 2m | CF124625-2000 | 1 790 Ft/db |
| Colorferr alu 33 ereszcsatorna 0,6mm RAL8017 rézbarna 2fm | CF264633-2000-60-8017 | 4 450 Ft/db |
| Colorferr alu 33 ereszcsatorna 0,6mm RAL7016 antracit 6fm | CR264633-6000-60-7016 | 13 180 Ft/db |
| Colorferr 33 horganyzott lefolyócső 1m | CF120210-1000 | 1 240 Ft/db |
| Galeco PVC 150 barna végzáró | GAL-RE150-V-ZP | 1 275 Ft/db |
| Galeco STAL barna 150 belső szeglet 90° | GAL-RS150-V-LW090 | 7 430 Ft/db |
| Colorferr 33 horganyzott véglemez | CF126033-SP | 200 Ft/db |
| Colorferr popszegecs 3,2×8mm | COLORDV281100-8017 | 20 Ft/db |

**vasanyag.hu sample prices (ereszcsatorna, nettó/bruttó):**

| Product | Nettó | Bruttó |
|---|---|---|
| Aluminium szines Betorkollócsonk 33 B | 1 567 Ft | 1 990 Ft |

---

#### Regional coverage — decision: not needed

Hungary is small enough (~93,000 km²) that regional price variation (typically 3–8%) is within normal price fluctuation. National sources already provide nationwide pricing:
- **Praktiker** 23 stores, **OBI** 15+ stores, **Anda** 25 stores — all publish single national online prices
- **újHÁZ Centrum** ~200 franchise members scattered nationwide — effectively national tüzép coverage from one adapter
- Quote estimation tolerates 3–8% variance; regional price precision is not a PoC requirement

**Decision: skip regional-only sources for now.** Add if contractors specifically request regional breakdown later.

---

#### Reference / Validation Source

| Source | URL | Type | Notes |
|---|---|---|---|
| **Építőanyag ár** | epitoanyagar.hu | 📊 Aggregator | NOT a webshop — a price reference site. 69 construction materials, market average + range (min-max), updated quarterly. 20 Hungarian cities with regional price adjustments. KSH statistics integration. **Use as validation layer** to cross-check scraped medians. |

**epitoanyagar.hu reference prices (2026 Q3):**

| Material | Avg price | Range | Unit |
|---|---|---|---|
| Cement | 2 300 Ft | 2 000–2 750 | zsák 25kg |
| Betonacél | 430 Ft | 300–450 | kg |
| Tégla | 320 Ft | 259–485 | db |
| Ytong | 1 480 Ft | 599–3 259 | db |
| Gipszkarton | 3 100 Ft | 2 150–4 100 | lap |
| Kőzetgyapot | 5 850 Ft | 2 490–9 750 | m² |
| EPS | 3 730 Ft | 2 260–5 112 | m² |
| Térkő | 6 200 Ft | 4 600–8 000 | m² |

---

## 4. Scraping Architecture

### One adapter per store

Each store has its own adapter — a small config that describes how to extract data. Adapters live in `src/lib/pricing/adapters/`. Since we target a fixed, hand-picked URL list (not open-ended crawling), adapters rarely need to change.

```js
// adapter shape
{
  source: 'kezertuzep',          // DB source key
  discoveryMethod: 'sitemap',    // 'sitemap' | 'category-pages' | 'fixed-urls'
  discoveryUrl: 'https://www.kezertuzep.hu/sitemap.xml',
  urlFilter: (url) => url.includes('/webaruhaz/') && /\/\d+\//.test(url),
  extract: {
    name:     { from: 'meta',  key: 'name' },
    price:    { from: 'meta',  key: 'price' },           // number string in HUF
    currency: { from: 'meta',  key: 'priceCurrency' },
    id:       { from: 'meta',  key: 'product:id' },
    inStock:  { from: 'meta',  key: 'availability',
                map: v => v.includes('InStock') },
    category: { from: 'meta',  key: 'category' },        // OG tag
    unit:     { from: 'body',  pattern: /\/ (\w+)/ },    // "570 Ft / db"
    stock:    { from: 'body',  pattern: /Raktáron:\s*([\d,]+) (\w+)/ },
  }
}
```

```js
// bauhaus adapter (different — category listing pages, not product pages)
{
  source: 'bauhaus',
  discoveryMethod: 'category-pages',
  categoryUrls: [
    'https://www.bauhaus.hu/padlo-es-fal/csempe-es-jarolap.html',
    'https://www.bauhaus.hu/padlo-es-fal/vinyl-padlo-es-laminalt-padlo/laminalt-padlo.html',
    // ...
  ],
  extract: {
    // 40 products per page, extracted from listing markdown
    // price/m2 and price/karton both captured
    name:     { from: 'body', pattern: /## \[(.+?)\]/ },
    price:    { from: 'meta', key: 'price' },
    currency: { from: 'meta', key: 'product:price:currency' },
  }
}
```

### Why this works

- **Fixed URLs = stable behaviour.** We're not crawling unknown pages; we control the list.
- **Per-store adapters = easy to fix.** If Bauhaus changes their layout, we update one adapter.
- **Scraping is opt-in per category.** We only pull categories relevant to construction trades.
- **No JS rendering needed** for the pages we've confirmed. If a future store requires it, `waitFor` is a per-adapter option.

---

## 5. Confirmed Field Map — Per Store

All fields verified on live product pages (2026-11-30).

| Field | Bauhaus | Kézér Tüzép | Tüzép Shop |
|---|---|---|---|
| **name** | `meta: og:title` | `meta: og:title` | `meta: og:title` |
| **description** | `meta: og:description` (full) | `meta: og:description` | `meta: og:description` |
| **price_huf** | `meta: price` (karton price) + `meta: product:price:amount` | `meta: price` | body text `549 Ft` |
| **price_per_unit** | body `7 990 Ft/m2` (second price) | body `570 Ft / db` | body `549 Ft` + `Nettó ár: 433 Ft` |
| **price_net_huf** | — | — | body `Nettó ár: 433 Ft` ✅ |
| **unit** | body `/m2` or `/karton` | body `/ db`, `/ T`, `/ m3` | body `db` |
| **stock** | body table (per store location) | body `Raktáron: 213 darab` | body `Készlet: Raktáron` |
| **image_url** | `meta: og:image` ✅ | `meta: og:image` ✅ | `meta: og:image` ✅ |
| **sku** | body `Cikkszám: 33503754` | `meta: product:id = ID_1831` | body `Cikkszám: 800907` |
| **brand** | body manufacturer section | — | body `Wienerberger` via link |
| **ean** | — | — | body `EAN: 2000000001753` ✅ |

**Notable extras:**
- Bauhaus: dual price (per m² AND per karton/box), full specs table (dimensions, weight, PEI rating, slip resistance), per-store stock counts
- Tüzép Shop: both bruttó + nettó price, EAN barcode, weight, 100db/raklap pallet info
- Kézér Tüzép: stock in native units (q, T, m3, szál, fm), availability directly in body

---

## 6. Data Model

### Table: `pricing_products`

```sql
CREATE TABLE public.pricing_products (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source        TEXT NOT NULL,           -- 'bauhaus' | 'kezertuzep' | 'tuzepshop' | ...
  sku           TEXT,                    -- store article number / cikkszám
  ean           TEXT,                    -- barcode (available on tuzepshop)
  name          TEXT NOT NULL,
  description   TEXT,                    -- og:description — short product summary
  category      TEXT NOT NULL,           -- e.g. 'falazoanyagok', 'gipszkarton'
  trade         TEXT,                    -- 'tiling' | 'plumbing' | 'drywall' | 'general'
  brand         TEXT,                    -- manufacturer / gyártó
  price_huf     INTEGER NOT NULL,        -- bruttó price in HUF (what contractor pays)
  price_net_huf INTEGER,                 -- nettó price (tuzepshop provides this)
  price_unit    TEXT NOT NULL,           -- 'm2' | 'db' | 'karton' | 'T' | 'm3' | 'fm' | 'szál' | 'q'
  stock_raw     TEXT,                    -- raw stock string: 'Raktáron', '213 darab', 'Rendelhető'
  in_stock      BOOLEAN,                 -- derived from stock_raw
  image_url     TEXT,                    -- og:image URL
  url           TEXT NOT NULL,
  specs         JSONB,                   -- extra: dimensions, weight, PEI, slip resistance, etc.
  embedding     vector(1536),            -- pgvector for semantic search
  scraped_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (source, sku)
);

ALTER TABLE public.pricing_products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "superadmin_only" ON public.pricing_products
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'superadmin'));
```

### Table: `pricing_locations`

One row per physical store / warehouse. Scraped once, updated rarely.

```sql
CREATE TABLE public.pricing_locations (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source     TEXT NOT NULL,          -- 'bauhaus' | 'praktiker' | 'obi' | ...
  name       TEXT NOT NULL,          -- "Bauhaus Dunakeszi", "Kézér Tüzép Zagyvarékas"
  address    TEXT,
  city       TEXT,
  lat        DECIMAL(9,6),
  lng        DECIMAL(9,6),
  is_single  BOOLEAN DEFAULT false,  -- true = only location for this store
  UNIQUE (source, name)
);
```

**Known locations (2026-11-30):**

| source | name | address | multi? |
|---|---|---|---|
| bauhaus | Bauhaus Csepel (raktár) | Budapest, Csepel | ✅ multi |
| bauhaus | Bauhaus Szigetszentmiklós | Szigetszentmiklós | ✅ multi |
| bauhaus | Bauhaus Maglód | Maglód | ✅ multi |
| bauhaus | Bauhaus Dunakeszi | Dunakeszi | ✅ multi |
| kezertuzep | Kézér Tüzép | 5051 Zagyvarékas, Külterület | single |
| tuzepshop | Tüzép Shop | Budapest | single |
| epitoanyag | Építőanyag.hu | 2132 Göd, Ady Endre út 121. | single |

> Praktiker and OBI (untested) will add 20+ locations each across Hungary.

---

### Table: `pricing_stock`

Per-location stock, refreshed on every scrape. Only populated for multi-location stores; single-location stores use `pricing_products.stock_raw` directly.

```sql
CREATE TABLE public.pricing_stock (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id  UUID NOT NULL REFERENCES public.pricing_products(id) ON DELETE CASCADE,
  location_id UUID NOT NULL REFERENCES public.pricing_locations(id) ON DELETE CASCADE,
  quantity    INTEGER,                -- exact count if available, NULL if only status known
  status      TEXT NOT NULL,         -- 'in_stock' | 'orderable' | 'out_of_stock'
  scraped_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (product_id, location_id)   -- upsert target
);
```

**Example rows for LAPIS NATURAL greslap (Bauhaus):**

| product | location | quantity | status |
|---|---|---|---|
| LAPIS NATURAL 60x120cm | Bauhaus Csepel | 555 | orderable |
| LAPIS NATURAL 60x120cm | Bauhaus Szigetszentmiklós | 414 | in_stock |
| LAPIS NATURAL 60x120cm | Bauhaus Maglód | 81 | in_stock |
| LAPIS NATURAL 60x120cm | Bauhaus Dunakeszi | 594 | in_stock |

---

### Table: `pricing_history`

```sql
CREATE TABLE public.pricing_history (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id  UUID REFERENCES public.pricing_products(id) ON DELETE CASCADE,
  price_huf   INTEGER NOT NULL,
  scraped_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

## 5. Architecture

### Crawl flow

```
1. Firecrawl scrapes category listing page (40 products/page)
2. For each product: extract name, price, unit, URL, SKU from listing
3. Optionally: scrape product detail page for brand + specs (slower, more credits)
4. Upsert into pricing_products (ON CONFLICT (source, sku) DO UPDATE price_huf, scraped_at)
5. Insert into pricing_history (track price over time)
6. Generate embedding for each new/updated product (OpenAI text-embedding-3-small)
```

### Scheduled updates

- Nightly cron via Supabase Edge Function or Next.js cron route
- Only re-scrape products whose `scraped_at` is older than 24h
- Flag price changes > 10% for review

### Quote price suggestion

```
1. Contractor types quote line item, e.g. "60x120 greslap, 25m²"
2. Embed the query text
3. pgvector similarity search → top 5 matching products
4. Return median price/m² across results
5. Show as suggestion: "Piaci ár: ~8 490 Ft/m² (Bauhaus, 2026-11-30)"
```

---

## 6. PoC Scope — `/superadmin/pricing-poc`

### What to build

- **Manual scrape trigger:** input a Bauhaus category URL → scrape 1 page → show extracted products
- **Products table:** name, SKU, price, unit, source, scraped_at
- **Semantic search:** type a query → show top 5 vector-matched products + their prices
- **Price history:** chart showing price changes over time for a selected product

### What is NOT in the PoC

- Scheduled crawling (manual only)
- Praktiker / OBI (Bauhaus only)
- Quote integration (Phase 2)
- Public-facing UI (superadmin only)

---

## 7. Open Questions

1. **Pagination:** Does Bauhaus use `#page=2` or `?p=2` for pages beyond the first 40 products?
2. **Category URL mapping:** Need correct slugs for plumbing, drywall, insulation, electrical on Bauhaus.
3. **Robots.txt / ToS:** Check whether scraping for internal business intelligence is permitted.
4. **Embedding model:** `text-embedding-3-small` (1536-dim) or `text-embedding-3-large` (3072-dim)?
5. **Credit cost:** Each Firecrawl scrape = 1 credit. 836 tiles products = ~21 pages = 21 credits just for listings. Full spec scrapes would be 836 credits. Strategy: listing-only by default, detail-on-demand.

---

## 8. Next Steps

- [ ] Map all remaining Bauhaus construction category URLs
- [ ] Test Praktiker.hu and OBI.hu scrapability
- [ ] Confirm Bauhaus pagination URL structure (page 2)
- [ ] Write migration file for `pricing_products` + `pricing_history`
- [ ] Build `/superadmin/pricing-poc` page
- [ ] Wire up manual scrape → extract → upsert flow
- [ ] Add pgvector + embedding generation
- [ ] Test semantic search with 5–10 real quote line items
