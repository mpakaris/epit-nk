/**
 * Adapter: Kézér Tüzép (kezertuzep.hu)
 *
 * Platform:   Custom PHP shop — fully server-rendered, no JS needed
 * Products:   ~200–500 trade materials (rebar, bricks, aggregates, timber, mortar)
 * Discovery:  GET /sitemap.xml → extract all /webaruhaz/[cat]/[id]/[slug] URLs
 * Extraction: JSON-LD first, then OG/meta tags fallback, then body text
 * Rate limit: 500ms between requests (small single-location site)
 *
 * NOTE: The original research used Firecrawl's metadata object which aggregates
 * JSON-LD, microdata, and meta tags into one flat map. Fields like "price" and
 * "product:id" come from JSON-LD/microdata, NOT from <meta name="price"> tags.
 * This adapter therefore tries JSON-LD first for all structured fields.
 */

import { pricingFetch, getMeta, parseHuf, decodeHtmlEntities, sleep } from '../base.js';

const BASE = 'https://www.kezertuzep.hu';
const SITEMAP_URL = `${BASE}/sitemap.xml`;

const DEBUG_FIRST_FAIL = false;
let debugFailLogged = 0;

/**
 * True only for product pages.
 * Products: /webaruhaz/[text-slug]/[NUMBER]/[product-slug]  ← text first, then number
 * Categories: /webaruhaz/[NUMBER]/[slug]                    ← number first → rejected
 */
function isProductUrl(url) {
  return /\/webaruhaz\/[^/\d][^/]*\/\d+\//.test(url);
}

/** Pull all product <loc> URLs from sitemap XML */
function parseSitemap(xml) {
  const urls = [];
  const re = /<loc>\s*(https?:\/\/[^\s<]+)\s*<\/loc>/gi;
  let m;
  while ((m = re.exec(xml)) !== null) {
    const url = m[1].trim();
    if (isProductUrl(url)) urls.push(url);
  }
  return urls;
}

/**
 * Parse all JSON-LD <script> blocks, return first Product object found.
 * Returns { name, description, image, price, sku, availability } or null.
 */
function extractJsonLd(html) {
  const scriptRe = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = scriptRe.exec(html)) !== null) {
    try {
      let data = JSON.parse(m[1].trim());
      // May be an array or a single object
      if (Array.isArray(data)) data = data.find(d => d?.['@type'] === 'Product') ?? data[0];
      if (!data) continue;

      // Unwrap @graph if present
      if (data['@graph']) {
        const graph = data['@graph'];
        data = Array.isArray(graph) ? graph.find(d => d?.['@type'] === 'Product') : null;
        if (!data) continue;
      }

      if (data['@type'] !== 'Product') continue;

      const offer = Array.isArray(data.offers) ? data.offers[0] : (data.offers ?? {});
      const image = Array.isArray(data.image) ? data.image[0] : data.image;
      const imageUrl = typeof image === 'string' ? image : (image?.url ?? null);

      return {
        name:         data.name        || null,
        description:  data.description || null,
        image:        imageUrl,
        price:        offer.price != null ? String(offer.price) : null,
        sku:          data.sku || data.productID || offer.sku || null,
        availability: offer.availability || null,
      };
    } catch {
      // malformed JSON-LD — skip block
    }
  }
  return null;
}

/**
 * Extract the main-category slug — always the segment right after /webaruhaz/.
 * Works for flat (/webaruhaz/cat/id/slug) and nested (/webaruhaz/cat/subcat/id/slug) paths.
 */
function categorySlugFromUrl(url) {
  try {
    const parts = new URL(url).pathname.split('/').filter(Boolean);
    return parts[1] || 'egyeb'; // ['webaruhaz', '<cat>', ...]
  } catch {
    return 'egyeb';
  }
}

/** "falazo-elemek-athidalok" → "Falazo Elemek Athidalok" */
function labelFromSlug(slug) {
  return slug.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

/**
 * Extract bruttó price — tries in order:
 *   1. JSON-LD offers.price
 *   2. <meta name/property="price"> or "product:price:amount"
 *   3. Body text: "Ár: 570 Ft" or "570\xa0Ft"
 */
function extractPrice(html, ld) {
  // 1. JSON-LD
  if (ld?.price) {
    const n = parseHuf(ld.price);
    if (n && n > 0) return n;
  }

  // 2. Various meta tag name conventions
  for (const key of ['price', 'product:price:amount', 'og:price:amount']) {
    const val = getMeta(html, key);
    if (val) {
      const n = parseHuf(val);
      if (n && n > 0) return n;
    }
  }

  // 3. Body text — "Ár: 570 Ft" / "570 Ft" near the top of the page
  // Use a generous window (first 8000 chars) to stay in product detail area
  const bodySlice = html.slice(0, 8000);
  const bodyM = bodySlice.match(/(?:[Áá]r:?\s*)?([\d\xa0\s]{1,10})\s*Ft\b/);
  if (bodyM) {
    const n = parseHuf(bodyM[1]);
    if (n && n > 100) return n; // sanity: > 100 Ft to avoid picking up nav numbers
  }

  return null;
}

/**
 * Extract price unit.
 * The site renders: <span class="price_unit"> / db</span> — a separate element
 * from the price, so the plain "Ft / unit" pattern can't match across the tag.
 * Try the class-based selector first, then fall back to plain text.
 */
function extractUnit(html) {
  const classM = html.match(/class="price_unit"[^>]*>\s*\/\s*([A-Za-z0-9áéíóöőúüűÁÉÍÓÖŐÚÜŰ]{1,10})/i);
  if (classM) return classM[1].trim();
  const textM = html.match(/Ft\s*\/\s*([A-Za-z0-9áéíóöőúüűÁÉÍÓÖŐÚÜŰ]{1,10})/i);
  return textM ? textM[1].trim() : 'db';
}

/** "Nettó ár: 433 Ft" → 433 */
function extractNetto(html) {
  const m = html.match(/[Nn]ett[oó][^0-9]{0,30}([\d\s,.]+?)\s*Ft/);
  return m ? parseHuf(m[1]) : null;
}

/**
 * Extract stock status and quantity.
 * The site renders quantity in a sibling div:
 *   <div class="text">Raktáron:</div>
 *   <div class="value">25                 darab</div>
 * Try the split-div pattern first, then fall back to plain text / keywords.
 */
function extractStock(html) {
  // Split-div pattern: "Raktáron:" label + separate "value" div with count + unit
  const splitM = html.match(/Raktáron:[\s\S]{0,120}?<div[^>]*class="value"[^>]*>\s*([\d\s]+)\s*([A-Za-záéíóöőúüűÁÉÍÓÖŐÚÜŰ]{1,10})\s*<\/div>/i);
  if (splitM) {
    const qty = parseInt(splitM[1].replace(/\s/g, ''), 10);
    return { stock_raw: `Raktáron: ${qty} ${splitM[2].trim()}`, stock_quantity: isNaN(qty) ? null : qty };
  }
  // Plain text fallback: "Raktáron: 213 darab"
  const plainM = html.match(/Raktáron:?\s*([\d\s]{1,10})\s*([A-Za-záéíóöőúüűÁÉÍÓÖŐÚÜŰ]{1,10})/i);
  if (plainM) {
    const qty = parseInt(plainM[1].replace(/\s/g, ''), 10);
    return { stock_raw: `Raktáron: ${qty} ${plainM[2].trim()}`, stock_quantity: isNaN(qty) ? null : qty };
  }
  if (/Raktáron/i.test(html)) return { stock_raw: 'Raktáron', stock_quantity: null };
  if (/Elfogyott|nem rendelhető/i.test(html)) return { stock_raw: 'Elfogyott', stock_quantity: 0 };
  return { stock_raw: null, stock_quantity: null };
}

/**
 * Heuristic brand: ALLCAPS token in product name (MAPEI, VIABLOKK, etc.)
 * Skips generic abbreviations that aren't brands.
 */
const BRAND_SKIP = new Set(['EPS', 'XPS', 'OSB', 'PVC', 'KG', 'UW', 'CW', 'CD', 'RAL', 'DN', 'LD', 'NO']);

function extractBrand(name) {
  if (!name) return null;
  const tokens = name.match(/\b([A-ZÁÉÍÓÖŐÚÜŰ][A-ZÁÉÍÓÖŐÚÜŰ0-9-]{2,})\b/g);
  if (!tokens) return null;
  return tokens.find(b => !BRAND_SKIP.has(b)) ?? null;
}

/** Fetch and parse one product page; returns ScrapedProduct or null */
async function scrapeProduct(url) {
  let html;
  try {
    const res = await pricingFetch(url);
    html = await res.text();
  } catch (err) {
    console.warn(`[kezertuzep] fetch error ${url}: ${err.message}`);
    return null;
  }

  // JSON-LD extraction — preferred source for structured fields
  const ld = extractJsonLd(html);

  // Name: JSON-LD > og:title > <title>
  const rawName = ld?.name || getMeta(html, 'og:title') || getMeta(html, 'title');
  if (!rawName) {
    console.warn(`[kezertuzep] skip (no name): ${url}`);
    return null;
  }
  const name = decodeHtmlEntities(rawName.replace(/\s*[|–—].*$/, '').trim());
  if (name.length < 3) return null;

  // Price — required
  const priceBrutto = extractPrice(html, ld);
  if (!priceBrutto) {
    console.warn(`[kezertuzep] skip (no price): ${url} | ld.price=${ld?.price ?? 'n/a'} | meta.price=${getMeta(html, 'price') ?? 'n/a'}`);
    // On first few failures, dump a snippet so we can see what we're dealing with
    if (DEBUG_FIRST_FAIL && debugFailLogged < 2) {
      debugFailLogged++;
      const snippet = html.slice(0, 2000).replace(/\s+/g, ' ');
      console.warn(`[kezertuzep] HTML snippet (${url}):\n${snippet}\n---`);
    }
    return null;
  }

  // SKU: JSON-LD > meta product:id ("ID_1831" → "1831")
  const rawId = ld?.sku || getMeta(html, 'product:id');
  const externalId = rawId ? String(rawId).replace(/^ID_/i, '') : null;

  // Availability: JSON-LD > meta availability
  const rawAvail = ld?.availability || getMeta(html, 'availability') || '';
  const inStockMeta = rawAvail ? rawAvail.toLowerCase().includes('instock') : null;

  // Description + image
  const rawDesc = ld?.description || getMeta(html, 'og:description');
  const description = rawDesc ? decodeHtmlEntities(rawDesc) : null;

  let imageUrl = ld?.image || getMeta(html, 'og:image') || null;
  if (imageUrl && !imageUrl.startsWith('http')) imageUrl = `${BASE}${imageUrl}`;

  const { stock_raw, stock_quantity } = extractStock(html);
  const catSlug = categorySlugFromUrl(url);
  const inStock = inStockMeta ?? (stock_quantity != null ? stock_quantity > 0 : null);

  return {
    external_id: externalId,
    ean: null,
    name,
    description,
    brand: extractBrand(name),
    category_raw: labelFromSlug(catSlug),
    price_brutto: priceBrutto,
    price_netto: extractNetto(html),
    price_unit: extractUnit(html),
    price_secondary: null,
    price_secondary_unit: null,
    price_valid_until: null,
    image_url: imageUrl,
    product_url: url,
    stock_raw: stock_raw ?? (inStock === true ? 'Raktáron' : inStock === false ? 'Elfogyott' : null),
    in_stock: inStock,
    stock_quantity,
    rating: null,
    rating_count: null,
    specs: {},
  };
}

export async function* scrapeKezertuzep(options = {}) {
  const maxProducts = options.maxProducts ?? 2000;

  console.log('[kezertuzep] fetching sitemap...');
  let sitemapXml;
  try {
    const res = await pricingFetch(SITEMAP_URL);
    sitemapXml = await res.text();
  } catch (err) {
    console.error('[kezertuzep] sitemap fetch failed:', err.message);
    return;
  }

  const urls = parseSitemap(sitemapXml);
  console.log(`[kezertuzep] ${urls.length} product URLs found in sitemap`);

  let total = 0;
  let skipped = 0;
  for (const url of urls) {
    if (total >= maxProducts) break;

    const product = await scrapeProduct(url);
    if (product) {
      total++;
      yield product;
      console.log(`[kezertuzep] #${total} "${product.name}" — ${product.price_brutto} Ft/${product.price_unit} (${product.category_raw})`);
    } else {
      skipped++;
    }

    await sleep(500);
  }

  console.log(`[kezertuzep] done — ${total} products, ${skipped} skipped`);
}

export const kezertuzepAdapter = {
  sourceSlug: 'kezertuzep',
  scrape: scrapeKezertuzep,
  categoryCount: 5,
};
