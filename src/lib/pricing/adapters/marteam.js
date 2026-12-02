/**
 * Adapter: Már-Team Tüzép (marteamtuzep.hu)
 *
 * Platform:   WooCommerce (Yoast SEO sitemap, Porto builder theme)
 * Products:   ~2500–3000 construction materials (insulation, roofing, bricks, timber, cement, drywall)
 * Discovery:  3 product sitemaps → filter /termek/ URLs
 * Extraction: JSON-LD Schema.org Product on each product page (standard WooCommerce)
 * Rate limit: 500ms between requests (single-location tüzép in Pomáz)
 *
 * WooCommerce JSON-LD shape:
 *   { "@type": "Product", name, sku, image, description,
 *     offers: { price, priceCurrency, availability, url } }
 */

import { pricingFetch, getMeta, parseHuf, decodeHtmlEntities, sleep } from '../base.js';

const BASE = 'https://marteamtuzep.hu';
const PRODUCT_SITEMAPS = [
  `${BASE}/product-sitemap.xml`,
  `${BASE}/product-sitemap2.xml`,
  `${BASE}/product-sitemap3.xml`,
];

/** Parse <loc> entries from sitemap XML, return only /termek/ product URLs */
function parseProductSitemap(xml) {
  const urls = [];
  const re = /<loc>\s*(https?:\/\/[^\s<]+)\s*<\/loc>/gi;
  let m;
  while ((m = re.exec(xml)) !== null) {
    const url = m[1].trim();
    if (url.includes('/termek/')) urls.push(url);
  }
  return urls;
}

/** Parse JSON-LD <script type="application/ld+json"> for a Product node */
function extractJsonLd(html) {
  const scriptRe = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = scriptRe.exec(html)) !== null) {
    try {
      let data = JSON.parse(m[1].trim());
      if (Array.isArray(data)) data = data.find(d => d?.['@type'] === 'Product') ?? null;
      if (!data) continue;
      if (data['@graph']) {
        const g = data['@graph'];
        data = Array.isArray(g) ? g.find(d => d?.['@type'] === 'Product') : null;
        if (!data) continue;
      }
      if (data['@type'] !== 'Product') continue;

      const offer = Array.isArray(data.offers) ? data.offers[0] : (data.offers ?? {});
      const image = Array.isArray(data.image) ? data.image[0] : data.image;

      return {
        name:         data.name || null,
        description:  data.description || null,
        sku:          data.sku || null,
        image:        typeof image === 'string' ? image : (image?.url ?? null),
        price:        offer.price != null ? String(offer.price) : null,
        availability: offer.availability || null,
        category:     Array.isArray(data.category) ? data.category[0] : (data.category || null),
      };
    } catch {}
  }
  return null;
}

/** Extract category label from WooCommerce breadcrumb HTML */
function extractCategory(html) {
  // WooCommerce breadcrumb: <span class="breadcrumb-trail-end">Category</span>
  // or JSON-LD breadcrumb
  const m = html.match(/class="[^"]*breadcrumb[^"]*item[^"]*"[^>]*>\s*<[^>]+>\s*([^<]{3,60})\s*</i)
    || html.match(/"name"\s*:\s*"([^"]{3,60})"\s*,\s*"item"\s*:\s*"https?:\/\/marteamtuzep\.hu\/termek-kategoria\//);
  return m ? decodeHtmlEntities(m[1].trim()) : null;
}

/** Heuristic brand from ALLCAPS prefix in name */
const BRAND_SKIP = new Set(['EPS', 'XPS', 'OSB', 'PVC', 'DN', 'LD', 'TT', 'RAL']);
function extractBrand(name) {
  if (!name) return null;
  const tokens = name.match(/\b([A-ZÁÉÍÓÖŐÚÜŰ][A-ZÁÉÍÓÖŐÚÜŰ0-9-]{2,})\b/g);
  return tokens?.find(b => !BRAND_SKIP.has(b)) ?? null;
}

/** Fetch and parse one WooCommerce product page */
async function scrapeProduct(url) {
  let html;
  try {
    const res = await pricingFetch(url);
    html = await res.text();
  } catch (err) {
    console.warn(`[marteam] fetch error ${url}: ${err.message}`);
    return null;
  }

  const ld = extractJsonLd(html);

  const rawName = ld?.name || getMeta(html, 'og:title');
  if (!rawName) return null;
  const name = decodeHtmlEntities(rawName.replace(/\s*[|–—].*$/, '').trim());
  if (name.length < 3) return null;

  const priceBrutto = parseHuf(
    ld?.price || getMeta(html, 'price') || getMeta(html, 'product:price:amount')
  );
  if (!priceBrutto || priceBrutto < 1) {
    console.warn(`[marteam] skip (no price): ${url}`);
    return null;
  }

  const sku = ld?.sku || getMeta(html, 'product:id') || null;

  const rawAvail = ld?.availability || getMeta(html, 'availability') || '';
  const inStock = rawAvail ? rawAvail.toLowerCase().includes('instock') : null;

  const rawDesc = ld?.description || getMeta(html, 'og:description');
  const description = rawDesc ? decodeHtmlEntities(rawDesc) : null;

  let imageUrl = ld?.image || getMeta(html, 'og:image') || null;
  if (imageUrl && !imageUrl.startsWith('http')) imageUrl = `${BASE}${imageUrl}`;

  const categoryLabel = ld?.category || extractCategory(html) || 'egyeb';

  // WooCommerce doesn't expose unit in structured data — extract from body
  const unitM = html.match(/Ft\s*\/\s*([A-Za-z0-9áéíóöőúüűÁÉÍÓÖŐÚÜŰ]{1,10})/i);
  const priceUnit = unitM ? unitM[1].trim() : 'db';

  return {
    external_id: sku,
    ean: null,
    name,
    description,
    brand: extractBrand(name),
    category_raw: String(categoryLabel),
    price_brutto: priceBrutto,
    price_netto: null,
    price_unit: priceUnit,
    price_secondary: null,
    price_secondary_unit: null,
    price_valid_until: null,
    image_url: imageUrl,
    product_url: url,
    stock_raw: inStock === true ? 'Raktáron' : inStock === false ? 'Elfogyott' : null,
    in_stock: inStock,
    stock_quantity: null,
    rating: null,
    rating_count: null,
    specs: {},
  };
}

export async function* scrapeMarteam(options = {}) {
  const maxProducts = options.maxProducts ?? 5000;

  // Collect all product URLs from 3 sitemaps
  const allUrls = [];
  for (const sitemapUrl of PRODUCT_SITEMAPS) {
    console.log(`[marteam] fetching sitemap: ${sitemapUrl}`);
    try {
      const res = await pricingFetch(sitemapUrl);
      const xml = await res.text();
      const urls = parseProductSitemap(xml);
      console.log(`[marteam]   → ${urls.length} product URLs`);
      allUrls.push(...urls);
    } catch (err) {
      console.warn(`[marteam] sitemap failed ${sitemapUrl}: ${err.message}`);
    }
    await sleep(500);
  }

  // Dedup (URLs shouldn't overlap between sitemaps, but just in case)
  const uniqueUrls = [...new Set(allUrls)];
  console.log(`[marteam] total: ${uniqueUrls.length} unique product URLs`);

  let total = 0;
  for (const url of uniqueUrls) {
    if (total >= maxProducts) break;

    const product = await scrapeProduct(url);
    if (product) {
      total++;
      yield product;
      if (total % 50 === 0) console.log(`[marteam] #${total} "${product.name}"`);
    }

    await sleep(500);
  }

  console.log(`[marteam] done — ${total} products`);
}

export const marteamAdapter = {
  sourceSlug: 'marteam',
  scrape: scrapeMarteam,
  categoryCount: 3, // 3 sitemaps = 3 "cursor positions"
};
