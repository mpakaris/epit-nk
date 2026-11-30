/**
 * Adapter: Építőanyag.hu
 *
 * Discovery strategy (confirmed from live page inspection):
 *  - Top-level category pages show subcategory tiles + ~24 products (JS infinite scroll)
 *  - Subcategory pages each show ~24 products per Firecrawl fetch
 *  - Pagination is JS-driven — no URL-based pages exist
 *  - Metadata contains `sku[]` and `priceValidUntil[]` arrays in product order
 *
 * Flow:
 *  1. Fetch category URL → extract subcategory URLs
 *  2. For each subcategory → fetch → extract 24 products + SKUs from metadata
 *  3. Skip back to step 1 if subcategory has further sub-subcategories
 *
 * Rate limit: 7 s between Firecrawl calls → ~8 req/min (free plan is 10/min).
 */

import { fcScrape } from '../firecrawl.js';
import { parseHuf, sleep } from '../base.js';

const BASE = 'https://epitoanyag.hu';

// Top-level construction categories — the adapter discovers their subcategories automatically
const TOP_CATEGORY_URLS = [
  `${BASE}/epitoanyag/ereszcsatorna-c651023`,
  `${BASE}/epitoanyag/vakolat-csemperagaszto-habarcs-cement-szilikon-c9596`,
  `${BASE}/epitoanyag/szigeteles/hoszigeteles-hangszigeteles-c9584`,
  `${BASE}/epitoanyag/falazoanyag`,
  `${BASE}/faanyag-c1425653`,
];

// Product URLs have a base64 ID segment: -pQ0Yxxx or -pR0Fxxx
const PRODUCT_URL_RE = /-p[A-Z][A-Za-z0-9_-]{8,}/;

function isProductUrl(url) {
  try {
    const u = new URL(url);
    if (!u.hostname.includes('epitoanyag.hu')) return false;
    return PRODUCT_URL_RE.test(u.pathname);
  } catch {
    return false;
  }
}

function isSubcategoryUrl(url) {
  try {
    const u = new URL(url);
    if (!u.hostname.includes('epitoanyag.hu')) return false;
    if (u.hash || u.search) return false;
    return /-c\d{3,}$/.test(u.pathname) && u.pathname.split('/').length >= 3;
  } catch {
    return false;
  }
}

/** Extract subcategory URLs from a category page's markdown */
function extractSubcategoryUrls(markdown) {
  const urls = new Set();
  const re = /\]\((https?:\/\/(?:www\.)?epitoanyag\.hu\/[^\s)"]+)/gi;
  for (const [, url] of markdown.matchAll(re)) {
    if (isSubcategoryUrl(url)) urls.add(url.split('?')[0]);
  }
  return [...urls];
}

/**
 * Build a map of productUrl → thumbnailUrl from raw HTML.
 * Product anchors: <a href="product-url"><img src/data-src="thumb"></a>
 */
function buildImageMapFromHtml(html) {
  const map = {};
  if (!html) return map;
  const anchorRe = /<a[^>]+href=["']([^"']*epitoanyag\.hu[^"']*|\/[^"']{5,})["'][^>]*>/gi;
  let am;
  while ((am = anchorRe.exec(html)) !== null) {
    let href = am[1];
    if (!href.startsWith('http')) href = `${BASE}${href}`;
    href = href.split('?')[0];
    if (!isProductUrl(href) || map[href]) continue;
    const slice = html.slice(am.index, am.index + 800);
    const imgM = slice.match(/<img[^>]+(?:data-src|src)=["']([^"']{10,})["'][^>]*>/i);
    if (!imgM) continue;
    const dataSrcM = imgM[0].match(/data-src=["']([^"']+)["']/i);
    const srcM     = imgM[0].match(/\bsrc=["']([^"']+)["']/i);
    const imgSrc   = dataSrcM?.[1] || srcM?.[1] || null;
    if (!imgSrc || imgSrc.includes('.svg') || imgSrc.startsWith('data:')) continue;
    map[href] = imgSrc.startsWith('http') ? imgSrc : `${BASE}${imgSrc}`;
  }
  return map;
}

/**
 * Extract products from a listing page.
 * Returns array of ScrapedProduct — one per product card found.
 * SKUs come from metadata.sku[] (Schema.org structured data, in product order).
 */
function extractProducts(markdown, html, metadata, categoryLabel) {
  const products = [];
  if (!markdown) return products;

  const imageMap = buildImageMapFromHtml(html);

  // SKUs from Schema.org metadata — in the same order as products on the page
  const skuList = Array.isArray(metadata?.sku) ? metadata.sku : [];
  const validUntilList = Array.isArray(metadata?.priceValidUntil) ? metadata.priceValidUntil : [];

  // [^\s)"] stops at whitespace/quote — captures URL only, not the optional "title" that follows
  const linkRe = /\[([^\]]{3,120})\]\((https?:\/\/(?:www\.)?epitoanyag\.hu\/[^\s)"]{5,})/gi;
  let m;
  let productIndex = 0;

  while ((m = linkRe.exec(markdown)) !== null) {
    const rawName = m[1].trim();
    const url = m[2].split('?')[0];

    if (!isProductUrl(url)) continue;
    if (rawName.startsWith('http') || rawName.length < 4) continue;
    if (rawName.startsWith('!')) continue;

    const nameLower = rawName.toLowerCase().trim();
    if (/^(megnézem|megnezem|részletek|reszletek|tovább|tovabb|kosárba|kosarba|megveszem|bővebben|bovebben|view|details|more)$/.test(nameLower)) continue;

    // Context: 500 before (image is ~300 chars before name link) + 600 after
    const ctxStart = Math.max(0, m.index - 500);
    const context = markdown.slice(ctxStart, m.index + 600);

    // Price: "350\xa0Ft\n/ db" — \xa0 is non-breaking space used by this site
    //   = non-breaking space ( )
    const priceRe = /(\d[\d\s ]{0,8})[\s ]*Ft[\s \n]*[\/|][\s ]*([\wáéíóöőúüűÁÉÍÓÖŐÚÜŰ]{1,15})/i;
    const priceM = context.match(priceRe);
    if (!priceM) continue;

    const priceBrutto = parseHuf(priceM[1]);
    if (!priceBrutto || priceBrutto < 10 || priceBrutto > 50_000_000) continue;
    const priceUnit = priceM[2].trim().toLowerCase();

    // Image: HTML map first (catches lazy-loaded data-src), markdown fallback
    let imageUrl = imageMap[url] || null;
    if (!imageUrl) {
      for (const imgM of context.matchAll(/!\[[^\]]*\]\((https?:\/\/[^)]+)\)/gi)) {
        const src = imgM[1];
        if (src.includes('.svg') || src.startsWith('data:')) continue;
        imageUrl = src;
        break;
      }
    }

    // Stock
    const ctxLower = context.toLowerCase();
    const inStock = ctxLower.includes('raktáron') || ctxLower.includes('készleten')
      ? true
      : ctxLower.includes('nem rendelhető') || ctxLower.includes('elfogyott')
        ? false
        : null;

    // SKU and priceValidUntil from metadata arrays (in product order)
    const externalId = skuList[productIndex] || null;
    const priceValidUntil = validUntilList[productIndex] || null;

    products.push({
      external_id: externalId,
      ean: null,
      name: rawName,
      description: null,
      brand: null,
      category_raw: categoryLabel,
      price_brutto: priceBrutto,
      price_netto: null,
      price_unit: priceUnit,
      price_secondary: null,
      price_secondary_unit: null,
      price_valid_until: priceValidUntil,
      image_url: imageUrl,
      product_url: url,
      stock_raw: inStock === true ? 'Raktáron' : inStock === false ? 'Elfogyott' : null,
      in_stock: inStock,
      stock_quantity: null,
      rating: null,
      rating_count: null,
      specs: {},
    });

    productIndex++;
  }

  return products;
}

export async function* scrapeEpitoanyag(options = {}) {
  const maxProducts = options.maxProducts ?? 120;
  const categoryOffset = options.categoryOffset ?? 0;
  const onSubcatDone = options.onSubcatDone ?? null;
  let total = 0;

  // Rotate the category list so this run starts at a different entry
  const rotated = [
    ...TOP_CATEGORY_URLS.slice(categoryOffset),
    ...TOP_CATEGORY_URLS.slice(0, categoryOffset),
  ];

  for (const catUrl of rotated) {
    if (total >= maxProducts) break;

    // Step 1: fetch the top-level category to discover subcategories
    let catData;
    try {
      catData = await fcScrape(catUrl, { formats: ['markdown'] });
    } catch (err) {
      console.error(`[epitoanyag] category fetch error: ${catUrl}`, err.message);
      continue;
    }

    const subcategoryUrls = extractSubcategoryUrls(catData.markdown ?? '');
    const categoryLabel = catUrl.split('/').pop().replace(/-c\d+$/, '').replace(/-/g, ' ');

    // If no subcategories found, treat the category page itself as a leaf
    const pagesToScrape = subcategoryUrls.length > 0 ? subcategoryUrls : [catUrl];
    console.log(`[epitoanyag] ${categoryLabel}: ${pagesToScrape.length} subcategories`);

    await sleep(7000);

    // Step 2: scrape each subcategory page
    for (const pageUrl of pagesToScrape) {
      if (total >= maxProducts) break;

      let data;
      try {
        data = await fcScrape(pageUrl, { formats: ['markdown', 'html'] });
      } catch (err) {
        console.error(`[epitoanyag] subcategory fetch error: ${pageUrl}`, err.message);
        await sleep(7000);
        continue;
      }

      const subLabel = pageUrl.split('/').pop().replace(/-c\d+$/, '').replace(/-/g, ' ');
      const products = extractProducts(
        data.markdown ?? '',
        data.html ?? '',
        data.metadata ?? {},
        subLabel || categoryLabel
      );

      console.log(`[epitoanyag] ${subLabel}: ${products.length} products`);

      for (const product of products) {
        if (total >= maxProducts) break;
        total++;
        yield product;
      }

      onSubcatDone?.();
      await sleep(7000);
    }
  }
}

export const epitoanyagAdapter = {
  sourceSlug: 'epitoanyag',
  scrape: scrapeEpitoanyag,
  categoryCount: TOP_CATEGORY_URLS.length,
};
