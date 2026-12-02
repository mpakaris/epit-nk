/**
 * Adapter: Gepesz Webaruhaz (gepesz.hu)
 *
 * Platform:   Custom PHP shop — fully server-rendered, plain fetch
 * Products:   Plumbing, HVAC, sanitary — taps, boilers, pumps, radiators, floor heating
 * Brands:     Mofem, Kludi, Hansgrohe, Grohe, Ravak, Geberit, Atlantic, Baxi, Dab, Fixtrend
 * Discovery:  Auto-discover categories from shop/list.php?menu=N (N=1..30)
 * Extraction: Product blocks from listing HTML; image URL from relative path
 * Pagination: &oldal=N (Hungarian "page"), 20 products per page
 * Rate limit: 500ms between requests
 *
 * Confirmed HTML structure (from live page probe):
 *   <a href="detailed.php?termek=84538">    <- RELATIVE URL (no leading /shop/)
 *     <img src="../connect/kepek_200/HAJ/HAJ_2112011115.png">
 *     <p class="nev">Product Name</p>
 *   </a>
 *   <p class="cikkszam">HAJ_2112011115</p>  <- SKU
 *   <p class="harmadik">157 790 Ft</p>      <- price
 *   <p class="zold">RAKTARON</p>            <- stock
 */

import { pricingFetch, parseHuf, decodeHtmlEntities, sleep } from '../base.js';

const BASE = 'https://gepesz.hu';
const LIST = `${BASE}/shop/list.php`;
const PRODUCTS_PER_PAGE = 20;

const MENU_IDS = [
  // Top-level categories (confirmed from homepage)
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 15, 16, 30, 31, 35, 70,
  // Subcategories (discovered from navigation HTML)
  19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29,
  32, 33, 34, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 49, 50, 51, 52, 53,
  96, 97, 98, 99, 100, 101,
  179, 180, 181, 182, 183, 184, 185, 186, 187,
  500,
];

function extractCategoryLabel(html) {
  const m = html.match(/<title[^>]*>([^<]{3,80})<\/title>/i);
  if (!m) return null;
  return decodeHtmlEntities(m[1].replace(/\s*[-|]\s*gepesz\.hu.*$/i, '').trim());
}

function extractListingProducts(html, categoryLabel) {
  const products = [];

  // Relative product links: href="detailed.php?termek=ID"
  const linkRe = /href="detailed\.php\?termek=(\d+)"/gi;
  const seen = new Set();
  const positions = [];

  let m;
  while ((m = linkRe.exec(html)) !== null) {
    const id = m[1];
    if (!seen.has(id)) {
      seen.add(id);
      positions.push({ id, pos: m.index });
    }
  }

  for (let i = 0; i < positions.length; i++) {
    const { id, pos } = positions[i];
    const nextPos = i + 1 < positions.length ? positions[i + 1].pos : pos + 2000;
    const block = html.slice(pos, nextPos);

    // Name: <p class="nev">Name</p>
    const nameM = block.match(/<p class="nev">([^<]{3,150})<\/p>/i);
    if (!nameM) continue;
    const name = decodeHtmlEntities(nameM[1].trim());

    // SKU: <p class="cikkszam">SKU</p>
    const skuM = block.match(/<p class="cikkszam">([^<]{3,40})<\/p>/i);
    const sku = skuM ? skuM[1].trim() : null;

    // Price: <p class="harmadik">157 790 Ft</p>
    const priceM = block.match(/<p class="harmadik">([\d\s\xa0]+)\s*Ft<\/p>/i);
    const priceBrutto = priceM ? parseHuf(priceM[1]) : null;
    if (!priceBrutto || priceBrutto < 1) continue;

    // Image: src="../connect/kepek_200/BRAND/BRAND_SKU.png" -> absolute
    const imgM = block.match(/src="\.\.\/connect\/kepek_200\/([^"]+\.(?:png|jpg))"/i);
    const imageUrl = imgM ? `${BASE}/connect/kepek_200/${imgM[1]}` : null;

    // Stock
    const inStock = /class="zold">\s*RAKT/i.test(block) ? true
      : /rendelhetoseg_szoveg/i.test(block) ? null
      : /ELFOGYOTT/i.test(block) ? false
      : null;
    const stockRaw = inStock === true ? 'Raktaron'
      : /rendelhetoseg/i.test(block) ? 'Rendelheto'
      : inStock === false ? 'Elfogyott' : null;

    const brand = sku ? brandFromCode(sku.split('_')[0]) : brandFromName(name);

    products.push({
      external_id: sku || `termek_${id}`,
      ean: null,
      name,
      description: null,
      brand,
      category_raw: categoryLabel,
      price_brutto: priceBrutto,
      price_netto: null,
      price_unit: 'db',
      price_secondary: null,
      price_secondary_unit: null,
      price_valid_until: null,
      image_url: imageUrl,
      product_url: `${BASE}/shop/detailed.php?termek=${id}`,
      stock_raw: stockRaw,
      in_stock: inStock,
      stock_quantity: null,
      rating: null,
      rating_count: null,
      specs: {},
    });
  }

  return products;
}

const BRAND_CODES = {
  MOF: 'Mofem', KLU: 'Kludi', RAK: 'Ravak', GEB: 'Geberit',
  HGR: 'Hansgrohe', GRO: 'Grohe', ATL: 'Atlantic', BAX: 'Baxi',
  DAB: 'Dab', FIX: 'Fixtrend', ALB: 'Albertoni', HEI: 'Heimeier',
  WIL: 'Wilo', GRU: 'Grundfos', FLO: 'Florentina', HAJ: 'Hajdu',
  ARI: 'Ariston', DIM: 'Dimroth', HER: 'Herz', GOS: 'Goshe',
};

function brandFromCode(code) {
  return BRAND_CODES[code] ?? code;
}

const BRAND_SKIP = new Set(['EPS', 'XPS', 'OSB', 'PVC', 'DN', 'LD', 'RAL']);
function brandFromName(name) {
  if (!name) return null;
  const tokens = name.match(/\b([A-Z][A-Z0-9-]{2,})\b/g);
  return tokens?.find(b => !BRAND_SKIP.has(b)) ?? null;
}

async function fetchListingPage(menuId, page, knownLabel) {
  const url = `${LIST}?menu=${menuId}${page > 1 ? `&kezd=${page}` : ''}`;
  let html;
  try {
    const res = await pricingFetch(url);
    html = await res.text();
  } catch (err) {
    console.warn(`[gepesz] fetch error menu=${menuId} p${page}: ${err.message}`);
    return { label: knownLabel, products: [], hasMore: false };
  }

  const label = knownLabel || extractCategoryLabel(html) || `menu_${menuId}`;
  const products = extractListingProducts(html, label);
  const hasMore = products.length >= PRODUCTS_PER_PAGE;

  return { label, products, hasMore };
}

export async function* scrapeGepesz(options = {}) {
  const maxProducts = options.maxProducts ?? 20000;
  const categoryOffset = options.categoryOffset ?? 0;
  const onSubcatDone = options.onSubcatDone ?? null;

  const rotated = [
    ...MENU_IDS.slice(categoryOffset % MENU_IDS.length),
    ...MENU_IDS.slice(0, categoryOffset % MENU_IDS.length),
  ];

  const seenIds = new Set();
  let total = 0;

  for (const menuId of rotated) {
    if (total >= maxProducts) break;

    let page = 1;
    let label = null;

    console.log(`[gepesz] menu=${menuId}`);

    while (total < maxProducts) {
      const { label: pageLabel, products, hasMore } = await fetchListingPage(menuId, page, label);
      label = pageLabel;

      if (page === 1) console.log(`[gepesz] menu=${menuId} "${label}": ${products.length} on p1`);

      let newOnPage = 0;
      for (const p of products) {
        if (total >= maxProducts) break;
        if (seenIds.has(p.external_id)) continue;
        seenIds.add(p.external_id);
        total++;
        newOnPage++;
        yield p;
        if (total <= 5) console.log(`[gepesz] #${total} "${p.name}" — ${p.price_brutto} Ft (${p.external_id})`);
      }

      if (!hasMore || newOnPage === 0) break;
      page++;
      await sleep(500);
    }

    onSubcatDone?.();
    await sleep(500);
  }

  console.log(`[gepesz] done — ${total} products`);
}

export const gepeszAdapter = {
  sourceSlug: 'gepesz',
  scrape: scrapeGepesz,
  categoryCount: MENU_IDS.length,
};
