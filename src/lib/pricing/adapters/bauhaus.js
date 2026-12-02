/**
 * Adapter: Bauhaus.hu
 *
 * Platform:   Magento with JavaScript infinite scroll
 * Coverage:   One fetch per category URL → ~40 top products per URL
 * Pagination: NOT used. Bauhaus infinite scroll is cumulative, sitemaps are blocked (403),
 *             and subcategory nav links are JavaScript-only. Coverage comes from more URLs.
 * Price:      "7\xa0990\xa0Ft/m2" + "11\xa0506\xa0Ft /karton" — \xa0 = non-breaking space
 * Image:      HTML <img> /media/catalog/product/ paths — SKU appears in filename
 * SKU:        Last path segment before .html (6-8 digits); null when not present in URL
 * Stock:      Per-store table (Csepel/Sziget/Maglód/Dunakeszi) is on product detail pages only
 *             → handled by the /api/pricing/enrich route
 *
 * Adding more coverage: append entries to CATEGORY_CONFIGS.
 * Unknown URLs are safe to add — empty/404 pages yield 0 products and are silently skipped.
 */

import { fcScrape } from '../firecrawl.js';
import { sleep } from '../base.js';

const BASE = 'https://www.bauhaus.hu';

// Each entry = 1 Firecrawl call → ~40 products (Bauhaus top-ranked for that category).
// Grouped by section. Unknown slugs are tried and silently skipped if they return nothing.
const CATEGORY_CONFIGS = [

  // ── Építőanyag / Felújítás ──────────────────────────────────────────────
  // Top-level section page (mixed bestsellers from all construction subcategories)
  { slug: '/epitoanyag-felujitas.html',                                    category: 'alapanyag',   label: 'Építőanyag / Felújítás' },
  // Confirmed subcategories (from agent brief + test)
  { slug: '/epitoanyag-felujitas/festek-lakk-ragaszto.html',               category: 'festek',      label: 'Festék / Lakk / Ragasztó' },
  { slug: '/epitoanyag-felujitas/szigeteles.html',                         category: 'szigeteles',  label: 'Szigetelés' },
  { slug: '/epitoanyag-felujitas/villanyszereles.html',                    category: 'villany',     label: 'Villanyszerelés' },
  { slug: '/epitoanyag-felujitas/szerelesi-anyag-cso-idom.html',           category: 'vizszereles', label: 'Szerelési anyag / Cső' },
  { slug: '/epitoanyag-felujitas/teto.html',                               category: 'tetofedes',   label: 'Tető' },
  { slug: '/epitoanyag-felujitas/epitoanyag-faanyag.html',                 category: 'alapanyag',   label: 'Építőanyag / Faanyag' },
  // Likely subcategories — skipped if 404
  { slug: '/epitoanyag-felujitas/gipszkarton.html',                        category: 'gipszkarton', label: 'Gipszkarton' },
  { slug: '/epitoanyag-felujitas/vakolat-gletteles.html',                  category: 'vakolat',     label: 'Vakolat / Glettelés' },
  { slug: '/epitoanyag-felujitas/padlokeszites.html',                      category: 'burkolat',    label: 'Padlókészítés' },

  // ── Padló és Fal ───────────────────────────────────────────────────────
  // Top-level (mixed tiles, laminate, vinyl, wall panels)
  { slug: '/padlo-es-fal.html',                                            category: 'burkolat',    label: 'Padló és Fal' },
  // Confirmed subcategories
  { slug: '/padlo-es-fal/csempe-es-jarolap.html',                         category: 'burkolat',    label: 'Csempe / Járólap' },
  { slug: '/padlo-es-fal/vinyl-padlo-es-laminalt-padlo/laminalt-padlo.html', category: 'burkolat', label: 'Laminált padló' },
  // Subcategory slugs discovered from product URLs (3-level paths)
  { slug: '/padlolap-es-greslap.html',                                     category: 'burkolat',    label: 'Padlólap / Greslap' },
  { slug: '/falicsempe.html',                                              category: 'burkolat',    label: 'Falicsempe' },
  { slug: '/dekorcsempe.html',                                             category: 'burkolat',    label: 'Dekorcsempe' },

  // ── Hűtés és Fűtés ─────────────────────────────────────────────────────
  // Top-level (mixed heating/cooling)
  { slug: '/hutes-es-futes.html',                                          category: 'futes',       label: 'Hűtés és Fűtés' },
  // Confirmed subcategory
  { slug: '/hutes-es-futes/futokeszulek.html',                             category: 'futes',       label: 'Fűtőkészülékek' },

  // ── Fürdőszoba és Konyha ───────────────────────────────────────────────
  { slug: '/furdoszoba-es-konyha.html',                                    category: 'szaniter',    label: 'Fürdőszoba / Konyha' },

  // ── Ajtó és Ablak ──────────────────────────────────────────────────────
  { slug: '/ajto-es-ablak.html',                                           category: 'egyeb',       label: 'Ajtó és Ablak' },
  { slug: '/ajto-es-ablak/belteri-ajto.html',                              category: 'egyeb',       label: 'Beltéri ajtó' },

  // ── Lámpa és Elektromos Cikk ───────────────────────────────────────────
  { slug: '/lampa-es-elektromos-cikk.html',                                category: 'villany',     label: 'Lámpa / Elektromos' },

];

// 6–8 digit SKU at end of URL before .html
const SKU_FROM_URL_RE = /\/(\d{6,8})\.html$/;

/**
 * Build SKU → image URL map from raw HTML.
 * Catalog product image filenames contain or start with the SKU.
 */
function buildSkuImageMap(html) {
  const map = {};
  if (!html) return map;
  for (const imgUrl of (html.match(/https:\/\/www\.bauhaus\.hu\/media\/catalog\/product\/[^"'\s]+\.(?:webp|jpe?g|png)/gi) || [])) {
    const filename = imgUrl.split('/').pop().replace(/\.[^.]+$/, '');
    const skuM = filename.match(/(\d{6,8})/);
    if (skuM && !map[skuM[1]]) map[skuM[1]] = imgUrl;
  }
  return map;
}

/**
 * Parse a Bauhaus price using \xa0 as thousands separator.
 * "7\xa0990" → 7990. Rejects multiline artifacts like "2\n   7\xa0990".
 */
function parseBauhausPrice(raw) {
  if (!raw) return null;
  const cleaned = String(raw).replace(/\xa0/g, '').replace(/\s/g, '').replace(/[^\d]/g, '');
  const n = parseInt(cleaned, 10);
  return isNaN(n) ? null : n;
}

/**
 * Extract products from one listing page.
 * Returns [] on any error so the caller can skip gracefully.
 */
function extractProducts(markdown, html, config) {
  if (!markdown) return [];
  try {
    const skuImageMap = buildSkuImageMap(html);
    const products = [];

    // Product heading pattern:
    // "## [PRODUCT NAME](https://www.bauhaus.hu/[path]/SKU.html)"
    // followed by price lines: "7\xa0990\xa0Ft/m2" and "11\xa0506\xa0Ft /karton"
    const headingRe = /## \[([^\]]{3,120})\]\((https:\/\/www\.bauhaus\.hu\/[^)]+\.html)\)/g;
    let m;

    while ((m = headingRe.exec(markdown)) !== null) {
      const name = m[1].trim();
      const productUrl = m[2];

      // Skip shallow navigation-only links (top-level category pages)
      if (productUrl.split('/').length < 5) continue;

      const skuM = SKU_FROM_URL_RE.exec(productUrl);
      const externalId = skuM ? skuM[1] : null;

      // Look at the next 500 chars for price lines
      const context = markdown.slice(m.index, m.index + 500);

      // \xa0-strict price regex — avoids multiline number artifacts
      const priceRe = /(\d{1,3}(?:\xa0\d{3})*|\d{1,6})\xa0Ft\s*(\/\s*([a-zA-Z2áéíóöőúüű]{1,10}))/g;
      let priceBrutto = null;
      let priceUnit = 'db';
      let priceSecondary = null;
      let priceSecondaryUnit = null;

      let pm;
      while ((pm = priceRe.exec(context)) !== null) {
        const val = parseBauhausPrice(pm[1]);
        const rawUnit = pm[3]?.trim().toLowerCase() || 'db';
        if (!val || val < 10 || val > 50_000_000) continue;
        if (priceBrutto === null) {
          priceBrutto = val;
          priceUnit = rawUnit;
        } else if (priceSecondary === null) {
          priceSecondary = val;
          priceSecondaryUnit = rawUnit;
          break;
        }
      }

      if (!priceBrutto) continue;

      products.push({
        external_id: externalId,
        ean: null,
        name,
        description: null,
        brand: null,
        category_raw: config.label,
        price_brutto: priceBrutto,
        price_netto: null,
        price_unit: priceUnit,
        price_secondary: priceSecondary,
        price_secondary_unit: priceSecondaryUnit,
        price_valid_until: null,
        image_url: externalId ? (skuImageMap[externalId] ?? null) : null,
        product_url: productUrl,
        stock_raw: null,
        in_stock: null,
        stock_quantity: null,
        rating: null,
        rating_count: null,
        specs: {},
      });
    }

    return products;
  } catch (err) {
    console.error('[bauhaus] extractProducts error:', err.message);
    return [];
  }
}

export async function* scrapeBauhaus(options = {}) {
  const maxProducts = options.maxProducts ?? 1000;
  const categoryOffset = options.categoryOffset ?? 0;

  // Rotate so successive partial runs cover different categories
  const rotated = [
    ...CATEGORY_CONFIGS.slice(categoryOffset % CATEGORY_CONFIGS.length),
    ...CATEGORY_CONFIGS.slice(0, categoryOffset % CATEGORY_CONFIGS.length),
  ];

  // Global dedup: same product URL can appear in multiple category pages
  const seenUrls = new Set();
  let total = 0;

  for (const config of rotated) {
    if (total >= maxProducts) break;

    const url = `${BASE}${config.slug}`;

    let data;
    try {
      data = await fcScrape(url, { formats: ['markdown', 'html'] });
    } catch (err) {
      // 404, network error, Firecrawl error — log and skip, never abort the run
      console.warn(`[bauhaus] skipping ${config.label} (${err.message})`);
      await sleep(7000);
      continue;
    }

    const products = extractProducts(data.markdown ?? '', data.html ?? '', config);
    let newFromCategory = 0;

    for (const product of products) {
      if (total >= maxProducts) break;
      if (seenUrls.has(product.product_url)) continue;
      seenUrls.add(product.product_url);
      newFromCategory++;
      total++;
      yield product;
    }

    console.log(`[bauhaus] ${config.label}: ${newFromCategory} new / ${products.length} scraped (total ${total})`);
    await sleep(7000);
  }
}

export const bauhausAdapter = {
  sourceSlug: 'bauhaus',
  scrape: scrapeBauhaus,
  categoryCount: CATEGORY_CONFIGS.length,
};
