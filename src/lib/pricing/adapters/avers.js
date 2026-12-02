/**
 * Adapter: Avers Építőanyag (aversepitoanyag.hu)
 *
 * Platform:   UNAS (Hungarian e-commerce platform) — server-rendered, plain fetch
 * Products:   Drywall, insulation, roofing, Mapei adhesives, steel fittings
 * Discovery:  3-level category tree:
 *               /Termekek → top categories → subcategories → leaf pages with products
 * Extraction: Product listing pages + individual product pages (UNAS schema.org microdata)
 * Pagination: ?oldal=N (UNAS standard)
 * Rate limit: 500ms between requests
 *
 * NOTE: Built from partial probe data (Firecrawl credits limited deeper probing).
 * Run with --dry-run first to verify price visibility and product extraction.
 * UNAS shows prices to anonymous users by default; login should NOT be required.
 *
 * Category URL pattern: /[Category-Slug] (capitalized kebab)
 * Product URL pattern:  /[product-slug]-[numeric-id]
 * Image URL pattern:    /r/[id].webp?time=[ts]  or  /img/[shop]/[path]/[id].webp
 */

import { pricingFetch, getMeta, parseHuf, decodeHtmlEntities, sleep } from '../base.js';

const BASE = 'https://www.aversepitoanyag.hu';

// Construction-relevant top-level categories with their known slugs + product counts
// Skip: Szerszámok (tools), Kertépítés (garden), Egyéb (misc), Rögzítéstechnika (hardware)
const TOP_CATEGORIES = [
  { url: `${BASE}/Epites-felujitas`,                        label: 'Építés / Felújítás',   category: 'alapanyag'  },
  { url: `${BASE}/hoszigeteles`,                            label: 'Hőszigetelés',          category: 'szigeteles' },
  { url: `${BASE}/mapei`,                                   label: 'Mapei',                 category: 'ragaszto'   },
  { url: `${BASE}/tetofedes`,                               label: 'Tetőfedés',             category: 'tetofedes'  },
  { url: `${BASE}/vasanyagok`,                              label: 'Vasanyagok / Szerelvények', category: 'acel'  },
  { url: `${BASE}/cement-mesz-homok-kavics`,                label: 'Cement / Mész / Homok', category: 'alapanyag'  },
  { url: `${BASE}/Betonerosito-muanyag-szalak`,             label: 'Betonerősítő szálak',   category: 'alapanyag'  },
];

/** True if URL looks like a subcategory (not a product page, not external) */
function isSubcategoryUrl(url) {
  try {
    const u = new URL(url);
    if (!u.hostname.includes('aversepitoanyag.hu')) return false;
    if (u.search || u.hash) return false;
    // Product pages have a numeric ID at the end: /slug-12345
    if (/\-\d{4,}$/.test(u.pathname)) return false;
    // Skip utility pages
    const skip = ['/shop_', '/spg/', '/ajanlatkeres', '/Blog', '/cplajtot', '/dekorajto', '/contact'];
    if (skip.some(s => u.pathname.includes(s))) return false;
    return u.pathname.length > 1;
  } catch {
    return false;
  }
}

/** True if URL looks like a product page: ends with -DIGITS */
function isProductUrl(url) {
  try {
    const u = new URL(url);
    if (!u.hostname.includes('aversepitoanyag.hu')) return false;
    return /\-\d{4,}$/.test(u.pathname) && !u.search;
  } catch {
    return false;
  }
}

/** Extract all subcategory + product URLs from a category page markdown */
function extractLinksFromHtml(html) {
  const subcats = new Set();
  const products = new Set();
  const re = /href="(https?:\/\/www\.aversepitoanyag\.hu\/[^"?\s#]+)"/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const url = m[1].split('?')[0];
    if (isProductUrl(url)) products.add(url);
    else if (isSubcategoryUrl(url)) subcats.add(url);
  }
  return { subcats: [...subcats], products: [...products] };
}

/** Parse JSON-LD for a Product node */
function extractJsonLd(html) {
  const scriptRe = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = scriptRe.exec(html)) !== null) {
    try {
      let data = JSON.parse(m[1].trim());
      if (Array.isArray(data)) data = data.find(d => d?.['@type'] === 'Product') ?? null;
      if (!data || data['@type'] !== 'Product') continue;
      const offer = Array.isArray(data.offers) ? data.offers[0] : (data.offers ?? {});
      const image = Array.isArray(data.image) ? data.image[0] : data.image;
      return {
        name:         data.name || null,
        description:  data.description || null,
        sku:          data.sku || null,
        image:        typeof image === 'string' ? image : (image?.url ?? null),
        price:        offer.price != null ? String(offer.price) : null,
        availability: offer.availability || null,
      };
    } catch {}
  }
  return null;
}

/** Extract product data from UNAS product listing page HTML */
function extractListingProducts(html, categoryLabel) {
  const products = [];

  // UNAS product links: href="/product-name-ID"
  const linkRe = /href="(https?:\/\/www\.aversepitoanyag\.hu\/[^"?\s#]+-\d{4,})"/gi;
  const seen = new Set();
  const positions = [];
  let m;
  while ((m = linkRe.exec(html)) !== null) {
    const url = m[1];
    if (!seen.has(url)) { seen.add(url); positions.push({ url, pos: m.index }); }
  }

  for (let i = 0; i < positions.length; i++) {
    const { url, pos } = positions[i];
    const endPos = i + 1 < positions.length ? positions[i + 1].pos : pos + 1500;
    const block = html.slice(Math.max(0, pos - 100), endPos);

    // Name from alt text or link text
    const nameM = block.match(/alt="([^"]{5,150})"/i)
      || block.match(/<a[^>]*>([^<]{5,150})<\/a>/i);
    if (!nameM) continue;
    const name = decodeHtmlEntities(nameM[1].trim());
    if (!name || name.length < 3) continue;

    // Price: "2 450 Ft" or "2 450 Ft/tábla"
    const priceM = block.match(/([\d][\d\s ]{0,10})\s*Ft/i);
    const priceBrutto = priceM ? parseHuf(priceM[1]) : null;
    if (!priceBrutto || priceBrutto < 1) continue;

    // Unit: price_unit from "Ft/unit" pattern
    const unitM = block.match(/Ft\s*\/\s*([A-Za-z0-9áéíóöőúüűÁÉÍÓÖŐÚÜŰ]{1,15})/i);
    const priceUnit = unitM ? unitM[1].trim() : 'db';

    // Stock: Raktáron / quantity in native units (e.g. "480 tábla")
    const stockM = block.match(/(\d+)\s*(tábla|tá|db|m2|zsák|szál|fm|tek|kg)/i);
    const inStock = block.toLowerCase().includes('raktáron') || block.toLowerCase().includes('készleten')
      ? true : block.toLowerCase().includes('elfogyott') ? false : null;

    // Image: UNAS product images: /r/ID.webp
    const imgM = block.match(/src="(https?:\/\/www\.aversepitoanyag\.hu\/[^"]+\.(?:webp|jpg|png)[^"]*)"/i);
    const imageUrl = imgM ? imgM[1] : null;

    // ID from URL for external_id
    const idM = url.match(/-(\d{4,})$/);
    const externalId = idM ? idM[1] : null;

    products.push({
      external_id: externalId,
      ean: null,
      name,
      description: null,
      brand: null,
      category_raw: categoryLabel,
      price_brutto: priceBrutto,
      price_netto: null,
      price_unit: priceUnit,
      price_secondary: null,
      price_secondary_unit: null,
      price_valid_until: null,
      image_url: imageUrl,
      product_url: url,
      stock_raw: stockM ? `${stockM[1]} ${stockM[2]}` : (inStock === true ? 'Raktáron' : inStock === false ? 'Elfogyott' : null),
      in_stock: inStock,
      stock_quantity: stockM ? parseInt(stockM[1], 10) : null,
      rating: null,
      rating_count: null,
      specs: {},
    });
  }

  return products;
}

/** Fetch a category page, discover subcats + products, handle pagination */
async function* scrapeCategoryPage(url, label, maxProducts) {
  let page = 1;
  let total = 0;
  const seenUrls = new Set();

  while (total < maxProducts) {
    const pageUrl = page === 1 ? url : `${url}?oldal=${page}`;
    let html;
    try {
      const res = await pricingFetch(pageUrl);
      html = await res.text();
    } catch (err) {
      console.warn(`[avers] fetch error ${pageUrl}: ${err.message}`);
      break;
    }

    const products = extractListingProducts(html, label);
    console.log(`[avers] ${label} p${page}: ${products.length} products`);

    let newOnPage = 0;
    for (const p of products) {
      if (total >= maxProducts) break;
      if (seenUrls.has(p.product_url)) continue;
      seenUrls.add(p.product_url);
      total++;
      newOnPage++;
      yield p;
    }

    if (products.length < 24 || newOnPage === 0) break; // UNAS default is 24/page
    page++;
    await sleep(500);
  }
}

export async function* scrapeAvers(options = {}) {
  const maxProducts = options.maxProducts ?? 5000;
  const categoryOffset = options.categoryOffset ?? 0;
  const onSubcatDone = options.onSubcatDone ?? null;

  const rotated = [
    ...TOP_CATEGORIES.slice(categoryOffset % TOP_CATEGORIES.length),
    ...TOP_CATEGORIES.slice(0, categoryOffset % TOP_CATEGORIES.length),
  ];

  const seenUrls = new Set();
  let total = 0;

  for (const topCat of rotated) {
    if (total >= maxProducts) break;

    console.log(`[avers] discovering: ${topCat.label}`);

    // Fetch top-level category to find subcategories
    let topHtml;
    try {
      const res = await pricingFetch(topCat.url);
      topHtml = await res.text();
    } catch (err) {
      console.warn(`[avers] top-cat failed ${topCat.url}: ${err.message}`);
      await sleep(500);
      continue;
    }

    const { subcats, products: directProducts } = extractLinksFromHtml(topHtml);
    console.log(`[avers] ${topCat.label}: ${subcats.length} subcats, ${directProducts.length} direct products`);

    // Some top categories have products directly (no deeper levels)
    for await (const p of scrapeCategoryPage(topCat.url, topCat.label, maxProducts - total)) {
      if (seenUrls.has(p.product_url)) continue;
      seenUrls.add(p.product_url);
      total++;
      yield p;
    }
    await sleep(500);

    // Scrape subcategories (level 2 and 3)
    for (const subcatUrl of subcats) {
      if (total >= maxProducts) break;

      let subcatHtml;
      try {
        const res = await pricingFetch(subcatUrl);
        subcatHtml = await res.text();
      } catch (err) {
        console.warn(`[avers] subcat failed ${subcatUrl}: ${err.message}`);
        await sleep(500);
        continue;
      }

      const { subcats: leafCats } = extractLinksFromHtml(subcatHtml);
      const subcatLabel = subcatUrl.split('/').pop().replace(/-/g, ' ');

      if (leafCats.length > 0) {
        // Level 2 → has deeper level 3 leaf categories
        for (const leafUrl of leafCats) {
          if (total >= maxProducts) break;
          const leafLabel = leafUrl.split('/').pop().replace(/-/g, ' ');
          for await (const p of scrapeCategoryPage(leafUrl, `${topCat.label} / ${leafLabel}`, maxProducts - total)) {
            if (seenUrls.has(p.product_url)) continue;
            seenUrls.add(p.product_url);
            total++;
            yield p;
            console.log(`[avers] #${total} "${p.name}" — ${p.price_brutto} Ft/${p.price_unit}`);
          }
          await sleep(500);
        }
      } else {
        // This subcategory IS the leaf — scrape it directly
        for await (const p of scrapeCategoryPage(subcatUrl, `${topCat.label} / ${subcatLabel}`, maxProducts - total)) {
          if (seenUrls.has(p.product_url)) continue;
          seenUrls.add(p.product_url);
          total++;
          yield p;
          console.log(`[avers] #${total} "${p.name}" — ${p.price_brutto} Ft/${p.price_unit}`);
        }
        await sleep(500);
      }

      onSubcatDone?.();
    }
  }

  console.log(`[avers] done — ${total} products`);
}

export const aversAdapter = {
  sourceSlug: 'aversepitoanyag',
  scrape: scrapeAvers,
  categoryCount: TOP_CATEGORIES.length,
};
