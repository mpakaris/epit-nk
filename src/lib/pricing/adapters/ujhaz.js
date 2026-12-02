/**
 * Adapter: újHÁZ Centrum — Kelépker Kft. (ujhaz-epitoanyag.hu)
 *
 * Platform:   Custom PHP shop (Vector Kft.) — fully server-rendered
 * Products:   ~1000+ construction materials (insulation, roofing, masonry, sanitary, paving, windows)
 * Discovery:  Scrape each top-level category → collect /cat/subcat/ URLs → scrape listings
 * Extraction: ALL data from category listing page markdown — no extra product page fetches
 * Rate:       7s between Firecrawl calls (free plan ~10/min)
 *
 * Product block structure in listing markdown:
 *   [![SKU](img_url)](product_url?cid=N&cikkszam=UH-XXXXXX)
 *   [Product Name](product_url?cid=N&cikkszam=UH-XXXXXX)
 *   Cikkszám\n\nUH-XXXXXX
 *   Van raktáron / Nincs raktáron
 *   Nettó ár:\n\n\nPRICE Ft\n\n
 *   Bruttó ár:\n\n\nPRICE Ft\n\n
 *   UNIT\n\nKosárba
 *
 * Note: Products with "Egyedi ár" have no public price — skipped.
 */

import { fcScrape } from '../firecrawl.js';
import { parseHuf, sleep } from '../base.js';

const BASE = 'https://ujhaz-epitoanyag.hu';

// Top-level categories — scraped to discover subcategory pages
const TOP_CATEGORIES = [
  { url: `${BASE}/szigeteles`,                category: 'szigeteles',  label: 'Szigetelés' },
  { url: `${BASE}/tetofedes`,                 category: 'tetofedes',   label: 'Tetőfedés' },
  { url: `${BASE}/burkolas-szaniter`,         category: 'burkolat',    label: 'Burkolás / Szaniter' },
  { url: `${BASE}/kertepites`,                category: 'kertepites',  label: 'Kertépítés' },
  { url: `${BASE}/feluletkepzes`,             category: 'vakolat',     label: 'Felületképzés / Vakolat' },
  { url: `${BASE}/epitoanyag`,                category: 'alapanyag',   label: 'Építőanyag' },
  { url: `${BASE}/vizszereles-futestechnika`, category: 'vizszereles', label: 'Vízszerelés / Fűtés' },
  { url: `${BASE}/nyilaszaro`,                category: 'egyeb',       label: 'Nyílászáró' },
];

/**
 * True for a 2-segment subcategory listing URL on this site.
 * /cat/subcat/ → products are listed here
 * /cat/        → shows subcategory tiles, no product rows
 */
function isSubcategoryUrl(url) {
  try {
    const u = new URL(url);
    if (!u.hostname.includes('ujhaz-epitoanyag.hu')) return false;
    const parts = u.pathname.replace(/\/$/, '').split('/').filter(Boolean);
    return parts.length === 2 && !u.search;
  } catch {
    return false;
  }
}

/** Pull all /cat/subcat/ URLs from a top-level category page markdown */
function extractSubcategoryUrls(markdown) {
  const urls = new Set();
  const re = /\]\((https?:\/\/ujhaz-epitoanyag\.hu\/[^\s)"?#]+)\)/gi;
  for (const [, url] of markdown.matchAll(re)) {
    if (isSubcategoryUrl(url)) urls.add(url.replace(/\/$/, ''));
  }
  return [...urls];
}

/** SKU from URL query: ?cikkszam=UH-710270 → "UH-710270" */
function skuFromUrl(url) {
  try { return new URL(url).searchParams.get('cikkszam') || null; }
  catch { return null; }
}

/** Heuristic brand: first ALLCAPS token in name that isn't a generic abbreviation */
const BRAND_SKIP = new Set(['EPS', 'XPS', 'OSB', 'UH', 'PIR', 'FH', 'RAL', 'DN', 'PVC']);
function extractBrand(name) {
  const tokens = name.match(/\b([A-ZÁÉÍÓÖŐÚÜŰ][A-ZÁÉÍÓÖŐÚÜŰ0-9-]{2,})\b/g);
  return tokens?.find(b => !BRAND_SKIP.has(b)) ?? null;
}

/**
 * Extract all products from a category listing page markdown.
 * Returns array of ScrapedProduct objects.
 */
function extractProducts(markdown, categoryLabel) {
  if (!markdown) return [];

  const products = [];

  // Collect all unique product URLs (contain ?cid= and cikkszam=)
  // Each URL appears twice in the markdown: once for the image link, once for the name link.
  // We dedup by URL and record the first position in the text.
  const urlRe = /\((https:\/\/ujhaz-epitoanyag\.hu\/[^\s)]+cikkszam=[^)\s]+)\)/g;
  const seen = new Map();
  for (const m of markdown.matchAll(urlRe)) {
    if (!seen.has(m[1])) seen.set(m[1], m.index);
  }

  const urlList = [...seen.entries()].sort((a, b) => a[1] - b[1]);

  for (let i = 0; i < urlList.length; i++) {
    const [productUrl, startIdx] = urlList[i];
    const endIdx = i + 1 < urlList.length ? urlList[i + 1][1] : markdown.length;
    // Include 200 chars before the first occurrence to capture the image src above the link
    const block = markdown.slice(Math.max(0, startIdx - 200), endIdx);

    // Skip custom B2B pricing — no public price available
    if (block.includes('Egyedi ár')) continue;

    const sku = skuFromUrl(productUrl);
    if (!sku) continue;

    // Name: [Product Name](url?...cikkszam=...) — not the image alt link (which starts with !)
    const nameM = block.match(/\[([^\]]{5,120})\]\([^)]+cikkszam=[^)]+\)/);
    if (!nameM) continue;
    const name = nameM[1].trim();
    if (name.startsWith('!') || /^UH-/.test(name)) continue; // skip image-link alt matches

    // Static image URL derived from SKU — /cikkkep/ script requires a session and returns HTML.
    // The og:image on every product page is: /images/cikkkepek/elonezet/{SKU}.jpg
    const imageUrl = `${BASE}/images/cikkkepek/elonezet/${sku}.jpg`;

    // Nettó price
    const nettoM = block.match(/Nett[oó] [áa]r:[\s\S]{0,30}?([\d\s]+)\s*Ft/i);
    const priceNetto = nettoM ? parseHuf(nettoM[1]) : null;

    // Bruttó price — required
    const bruttoM = block.match(/Brutt[oó] [áa]r:[\s\S]{0,30}?([\d\s]+)\s*Ft/i);
    const priceBrutto = bruttoM ? parseHuf(bruttoM[1]) : null;
    if (!priceBrutto) continue;

    // Unit: standalone word on its own line between bruttó price and "Kosárba"
    const afterBrutto = bruttoM
      ? block.slice(block.indexOf(bruttoM[0]) + bruttoM[0].length)
      : '';
    const unitM = afterBrutto.match(/\n\s*([A-Za-z0-9áéíóöőúüűÁÉÍÓÖŐÚÜŰ]{1,10})\s*\n/);
    const priceUnit = unitM ? unitM[1].trim() : 'db';

    // Stock
    const inStock = block.includes('Van raktáron') ? true
      : block.includes('Nincs raktáron') ? false
      : null;

    // Keep full URL with cid/cikkszam params (needed for page load)
    products.push({
      external_id: sku,
      ean: null,
      name,
      description: null,
      brand: extractBrand(name),
      category_raw: categoryLabel,
      price_brutto: priceBrutto,
      price_netto: priceNetto,
      price_unit: priceUnit,
      price_secondary: null,
      price_secondary_unit: null,
      price_valid_until: null,
      image_url: imageUrl,
      product_url: productUrl,
      stock_raw: inStock === true ? 'Van raktáron' : inStock === false ? 'Nincs raktáron' : null,
      in_stock: inStock,
      stock_quantity: null,
      rating: null,
      rating_count: null,
      specs: {},
    });
  }

  return products;
}

export async function* scrapeUjhaz(options = {}) {
  const maxProducts = options.maxProducts ?? 2000;
  const categoryOffset = options.categoryOffset ?? 0;
  const onSubcatDone = options.onSubcatDone ?? null;

  // Rotate top-level categories so each run starts at a different point
  const rotated = [
    ...TOP_CATEGORIES.slice(categoryOffset % TOP_CATEGORIES.length),
    ...TOP_CATEGORIES.slice(0, categoryOffset % TOP_CATEGORIES.length),
  ];

  const seenSkus = new Set();
  let total = 0;
  let subcatsScraped = 0;

  for (const topCat of rotated) {
    if (total >= maxProducts) break;

    // Step 1: Scrape top-level category to discover subcategory listing pages
    console.log(`[ujhaz] discovering subcategories: ${topCat.label}`);
    let topData;
    try {
      topData = await fcScrape(topCat.url, { formats: ['markdown'] });
    } catch (err) {
      console.warn(`[ujhaz] category fetch failed ${topCat.url}: ${err.message}`);
      await sleep(7000);
      continue;
    }

    const subcatUrls = extractSubcategoryUrls(topData.markdown ?? '');
    console.log(`[ujhaz] ${topCat.label}: ${subcatUrls.length} subcategories`);
    // Top-level pages contain a site-wide featured product carousel that appears on every
    // category page — extracting products here would create duplicates across all runs.
    // Products come only from subcategory pages.

    await sleep(7000);

    // Step 2: Scrape each subcategory listing page
    for (const subcatUrl of subcatUrls) {
      if (total >= maxProducts) break;

      const subcatLabel = subcatUrl.split('/').filter(Boolean).join(' / ');
      console.log(`[ujhaz] scraping ${subcatLabel}`);

      let data;
      try {
        data = await fcScrape(subcatUrl, { formats: ['markdown'] });
      } catch (err) {
        console.warn(`[ujhaz] subcat failed ${subcatUrl}: ${err.message}`);
        await sleep(7000);
        continue;
      }

      const products = extractProducts(data.markdown ?? '', subcatLabel);
      console.log(`[ujhaz] ${subcatLabel}: ${products.length} products`);

      for (const p of products) {
        if (total >= maxProducts) break;
        if (seenSkus.has(p.external_id)) continue;
        seenSkus.add(p.external_id);
        total++;
        yield p;
        console.log(`[ujhaz] #${total} "${p.name}" — ${p.price_brutto} Ft/${p.price_unit}`);
      }

      await sleep(7000);
    }

    // Signal one top-level category done — advance cursor by 1 in TOP_CATEGORIES,
    // not by subcategory count. This keeps the offset aligned with categoryCount=8
    // so each run starts at a distinct top-level category.
    subcatsScraped++;
    onSubcatDone?.();
  }

  console.log(`[ujhaz] done — ${total} products from ${subcatsScraped} subcategory pages`);
}

export const ujhazAdapter = {
  sourceSlug: 'ujhaz',
  scrape: scrapeUjhaz,
  categoryCount: TOP_CATEGORIES.length,
};
