/**
 * Adapter: Praktiker.hu
 *
 * Discovery method: Direct REST API — NO Firecrawl needed.
 *   https://api.praktiker.hu/v1/category/items?id=CATEGORY_ID&page=N&perPage=100
 *
 * The Next.js SSR page embeds full product JSON in __NEXT_DATA__, and the
 * same API endpoint is callable with plain fetch(). Returns clean structured
 * JSON with pre-parsed prices, photo URLs, per-store stock booleans, ratings.
 *
 * Platform:   Next.js SSR → api.praktiker.hu REST API
 * Products:   15,732 total under /epites-felujitas (construction/renovation)
 * Pagination: page=N&perPage=100 — 100 items per request, follow links.next
 * Price:      product.price.price (integer HUF, already parsed — no dot-separator issues)
 * Unit price: product.price.unitPrice (second unit, e.g. Ft/kg)
 * Rating:     product.countStar.avg + countStar.count (or similar)
 * SKU:        product.id (= product.wt_cikkszam, 6-digit integer)
 * Image:      product.photos.main
 * Stock:      product.stocks — object of storeId → boolean
 * Rate limit: none observed; 1s sleep between requests is sufficient
 */

import { pricingFetch, sleep } from '../base.js';

const API = 'https://api.praktiker.hu/v1/category/items';
const BASE_URL = 'https://www.praktiker.hu';
const PER_PAGE = 100;

// Construction-relevant Praktiker category IDs.
// All IDs + names verified from live category pages (2026-12).
// Organised by trade — the way a contractor builds a quote.
// Excluded: bútor, textil, konyhai gép, kerti bútor, tüzelőanyag, kandalló, szezonális.
const CATEGORY_CONFIGS = [

  // ══ ALAPOZÁS / BETONOZÁS ══════════════════════════════════════════════
  { id: 204,  category: 'alapanyag',     label: 'Cement, esztrich, beton' },
  { id: 203,  category: 'falazoanyag',   label: 'Tégla' },
  { id: 1044, category: 'falazoanyag',   label: 'Zsalukő' },
  { id: 1045, category: 'alapanyag',     label: 'Mész' },
  { id: 1092, category: 'alapanyag',     label: 'Homok segédanyag' },

  // ══ VAKOLÁS / GLETTELÉS ═══════════════════════════════════════════════
  { id: 1046, category: 'vakolat',       label: 'Vakolat, habarcs' },
  { id: 205,  category: 'vakolat',       label: 'Gipsz' },
  { id: 206,  category: 'vakolat',       label: 'Aljzatkiegyenlítő' },
  { id: 1194, category: 'vakolat',       label: 'Glett' },
  { id: 1102, category: 'ragaszto',      label: 'Tapadóhíd' },

  // ══ GIPSZKARTON ═══════════════════════════════════════════════════════
  { id: 211,  category: 'gipszkarton',   label: 'Gipszkartonlap' },
  { id: 214,  category: 'gipszkarton',   label: 'Gipszkarton kiegészítő (CW/UW profil)' },

  // ══ SZIGETELÉS ════════════════════════════════════════════════════════
  { id: 217,  category: 'szigeteles',    label: 'Kőzetgyapot' },
  { id: 218,  category: 'szigeteles',    label: 'Üveggyapot' },
  { id: 622,  category: 'szigeteles',    label: 'Polisztirollap (EPS / XPS / Dryvit)' },
  { id: 1110, category: 'szigeteles',    label: 'Vízszigetelés' },
  { id: 219,  category: 'szigeteles',    label: 'Egyéb szigetelőanyag' },
  { id: 220,  category: 'szigeteles',    label: 'Szigetelés kiegészítő (párázáró fólia)' },

  // ══ FESTÉS ════════════════════════════════════════════════════════════
  { id: 237,  category: 'festek',        label: 'Falfesték' },
  { id: 238,  category: 'festek',        label: 'Vizes bázisú festék' },
  { id: 239,  category: 'festek',        label: 'Oldószeres festék' },
  { id: 241,  category: 'festek',        label: 'Alapozó, hígító, előkezelő' },
  { id: 242,  category: 'festek',        label: 'Festék spray' },
  { id: 1048, category: 'festek',        label: 'Lazúr' },
  { id: 1103, category: 'festek',        label: 'Lakk' },
  { id: 1104, category: 'festek',        label: 'Zománcfesték' },

  // ══ RAGASZTÓK / TÖMÍTŐK / KIEGÉSZÍTŐK ════════════════════════════════
  { id: 207,  category: 'ragaszto',      label: 'Csemperagasztó' },
  { id: 208,  category: 'ragaszto',      label: 'Fuga' },
  { id: 209,  category: 'ragaszto',      label: 'Akriltömítő' },
  { id: 210,  category: 'ragaszto',      label: 'Építési ragasztó' },
  { id: 1100, category: 'ragaszto',      label: 'Purhab' },
  { id: 1101, category: 'ragaszto',      label: 'Szilikon' },
  { id: 244,  category: 'ragaszto',      label: 'Ragasztószalag' },

  // ══ BURKOLAT — CSEMPE / KŐ ════════════════════════════════════════════
  { id: 287,  category: 'burkolat',      label: 'Falicsempe' },
  { id: 289,  category: 'burkolat',      label: 'Dekorcsempe' },
  { id: 290,  category: 'burkolat',      label: 'Beltéri padlólap, járólap' },
  { id: 291,  category: 'burkolat',      label: 'Kültéri padlólap, járólap' },
  { id: 293,  category: 'burkolat',      label: 'Lépcsőlap' },
  { id: 300,  category: 'burkolat',      label: 'Kő falburkolat' },

  // ══ BURKOLAT — PADLÓ ══════════════════════════════════════════════════
  { id: 303,  category: 'burkolat',      label: 'Laminált padló' },
  { id: 304,  category: 'burkolat',      label: 'Vinyl / SPC padló' },
  { id: 301,  category: 'burkolat',      label: 'Hajópadló' },
  { id: 309,  category: 'burkolat',      label: 'PVC padló' },
  { id: 312,  category: 'burkolat',      label: 'Padlóalátét' },
  { id: 313,  category: 'burkolat',      label: 'Padló lerakószett, kiegészítő' },

  // ══ FALBURKOLAT / MENNYEZET ═══════════════════════════════════════════
  { id: 314,  category: 'burkolat',      label: 'Lambéria' },
  { id: 320,  category: 'burkolat',      label: 'Mennyezeti burkolólap' },
  { id: 321,  category: 'egyeb',         label: 'Sarokléc' },
  { id: 322,  category: 'egyeb',         label: 'Élvédő' },
  { id: 1052, category: 'egyeb',         label: 'Szerelőajtó' },

  // ══ FAANYAG / LEMEZ ═══════════════════════════════════════════════════
  { id: 196,  category: 'faanyag',       label: 'OSB lap' },
  { id: 1098, category: 'faanyag',       label: 'Rétegelt lemez' },
  { id: 195,  category: 'faanyag',       label: 'Falap, falemez (MDF)' },
  { id: 200,  category: 'faanyag',       label: 'Léc, palló, gerenda fűrészelt' },
  { id: 201,  category: 'faanyag',       label: 'Léc, palló, gerenda gyalult' },

  // ══ RÖGZÍTÉSTECHNIKA ══════════════════════════════════════════════════
  { id: 164,  category: 'egyeb',         label: 'Tipli, dübel' },
  { id: 619,  category: 'egyeb',         label: 'Csavar' },
  { id: 166,  category: 'egyeb',         label: 'Szeg' },
  { id: 159,  category: 'egyeb',         label: 'Alátét és anya' },
  { id: 169,  category: 'egyeb',         label: 'Kötőelem, vasalat' },
  { id: 167,  category: 'egyeb',         label: 'Lemez, profil, szögvas' },

  // ══ VILLANYSZERELÉS ═══════════════════════════════════════════════════
  { id: 700,  category: 'villany',       label: 'Kábel' },
  { id: 702,  category: 'villany',       label: 'Villanykapcsoló' },
  { id: 998,  category: 'villany',       label: 'Csillárkapcsoló' },
  { id: 999,  category: 'villany',       label: 'Alternatív kapcsoló' },
  { id: 1000, category: 'villany',       label: 'Csatlakozóaljzat' },
  { id: 1083, category: 'villany',       label: 'Villanyszerelési keret' },
  { id: 705,  category: 'villany',       label: 'Villanyszerelési anyag' },

  // ══ VÍZSZERELÉS — CSŐ / IDOM ══════════════════════════════════════════
  { id: 272,  category: 'vizszereles',   label: 'PVC és KG lefolyócső, idom' },
  { id: 707,  category: 'vizszereles',   label: 'Rézcső, idom' },
  { id: 709,  category: 'vizszereles',   label: 'Ötrétegű cső, idom' },
  { id: 710,  category: 'vizszereles',   label: 'KPE és műanyag cső, idom' },
  { id: 712,  category: 'vizszereles',   label: 'Flexibilis cső, mosógép cső' },
  { id: 273,  category: 'vizszereles',   label: 'Szelep, golyóscsap, kifolyócsap' },
  { id: 276,  category: 'vizszereles',   label: 'Csapalkatrész, kiegészítő' },
  { id: 275,  category: 'vizszereles',   label: 'Tömítés' },
  { id: 277,  category: 'vizszereles',   label: 'Csőszigetelő' },
  { id: 713,  category: 'vizszereles',   label: 'Szifon, lefolyótechnika' },
  { id: 714,  category: 'vizszereles',   label: 'Vízszerelési segédanyag' },
  { id: 1061, category: 'vizszereles',   label: 'Bilincs, rögzítő' },
  { id: 274,  category: 'futes',         label: 'Fűtés szerelési anyag' },
  { id: 1109, category: 'vizszereles',   label: 'Keringető szivattyú' },

  // ══ FŰTÉS ═════════════════════════════════════════════════════════════
  { id: 253,  category: 'futes',         label: 'Elektromos fűtőtest, hősugárzó' },
  { id: 256,  category: 'futes',         label: 'Konvektor, fűtőpanel' },
  { id: 1105, category: 'futes',         label: 'Gázkonvektor' },
  { id: 1106, category: 'futes',         label: 'Fűtés tartozék' },
  { id: 50,   category: 'futes',         label: 'Bojler, vízmelegítő' },

  // ══ TETŐ ══════════════════════════════════════════════════════════════
  { id: 1091, category: 'tetofedes',     label: 'Tetőcserép' },
  { id: 223,  category: 'tetofedes',     label: 'Zsindely' },
  { id: 1047, category: 'tetofedes',     label: 'Hullámlemez' },
  { id: 1112, category: 'tetofedes',     label: 'Polikarbonát lemez' },
  { id: 225,  category: 'ereszcsatorna', label: 'Ereszcsatorna' },
  { id: 192,  category: 'tetofedes',     label: 'Fénycsatorna (tetővilágítás)' },

  // ══ FÜRDŐSZOBA — SZANITER ═════════════════════════════════════════════
  { id: 278,  category: 'szaniter',      label: 'Fali WC' },
  { id: 1113, category: 'szaniter',      label: 'Monoblokkos WC' },
  { id: 1114, category: 'szaniter',      label: 'Álló WC' },
  { id: 279,  category: 'szaniter',      label: 'WC tartály és tartozék' },
  { id: 427,  category: 'szaniter',      label: 'WC ülőke' },
  { id: 419,  category: 'szaniter',      label: 'Mosdókagyló' },
  { id: 416,  category: 'szaniter',      label: 'Kád' },
  { id: 418,  category: 'szaniter',      label: 'Kádparaván' },
  { id: 415,  category: 'szaniter',      label: 'Zuhanykabin' },
  { id: 417,  category: 'szaniter',      label: 'Zuhanytálca' },
  { id: 423,  category: 'szaniter',      label: 'Zuhanygarnitúra' },
  { id: 1115, category: 'szaniter',      label: 'Kád- és zuhanytálca tartozék' },

  // ══ FÜRDŐSZOBA — CSAPTELEP ════════════════════════════════════════════
  { id: 72,   category: 'csaptelep',     label: 'Csaptelep (összesen)' },
  { id: 397,  category: 'csaptelep',     label: 'Mosdó csaptelep' },

  // ══ FÜRDŐSZOBA — KIEGÉSZÍTŐK (törülközőtartó, szappantartó, stb.) ════
  { id: 433,  category: 'szaniter',      label: 'Falra szerelhető fürdőszoba kiegészítők' },

  // ══ SZELLŐZÉS ═════════════════════════════════════════════════════════
  { id: 282,  category: 'egyeb',         label: 'Elszívó ventilátor' },
  { id: 283,  category: 'egyeb',         label: 'Szellőzőcső, idom, rács' },

  // ══ AJTÓ / ABLAK ══════════════════════════════════════════════════════
  { id: 1087, category: 'egyeb',         label: 'Ajtó és kiegészítő' },
  { id: 1086, category: 'egyeb',         label: 'Ablak és kiegészítő' },
  { id: 1085, category: 'egyeb',         label: 'Velux tetőablak' },
  { id: 193,  category: 'egyeb',         label: 'Párkány (ablakpárkány)' },

  // ══ LÉPCSŐ / KORLÁT ═══════════════════════════════════════════════════
  { id: 190,  category: 'egyeb',         label: 'Padlásfeljáró' },
  { id: 1040, category: 'egyeb',         label: 'Lépcső' },
  { id: 1041, category: 'egyeb',         label: 'Korlát' },

  // ══ KLÍMA ═════════════════════════════════════════════════════════════
  { id: 285,  category: 'egyeb',         label: 'Split klíma' },

];

/**
 * Fetch one page from the Praktiker API, with retry on 422/429.
 * 422 = rate-limited (triggered by rapid parallel requests).
 * 429 = explicit too-many-requests.
 * Both resolve with a backoff wait and one retry before giving up.
 */
async function fetchPage(categoryId, page, attempt = 1) {
  const url = `${API}?query=&id=${categoryId}&page=${page}&perPage=${PER_PAGE}&orderBy=`;
  if (attempt === 1) console.log(`[praktiker] GET id=${categoryId} p${page}`);

  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; pricing-bot/1.0)',
      'Accept': 'application/json',
      'Accept-Language': 'hu-HU,hu;q=0.9',
    },
  });

  if (res.status === 422 || res.status === 429) {
    if (attempt >= 3) throw new Error(`HTTP ${res.status} after ${attempt} attempts`);
    const wait = attempt * 15_000; // 15s, then 30s
    console.warn(`[praktiker] ${res.status} on id=${categoryId} p${page} — waiting ${wait / 1000}s (attempt ${attempt})`);
    await sleep(wait);
    return fetchPage(categoryId, page, attempt + 1);
  }

  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for id=${categoryId} p${page}`);
  }

  const json = await res.json();
  console.log(`[praktiker] id=${categoryId} p${page}: ${json.products?.length ?? 0}/${json.productCount} products`);
  return json;
}

/**
 * Map one API product object to our ScrapedProduct shape.
 */
function mapProduct(p, config) {
  const price = p.price ?? {};
  const photos = p.photos ?? {};
  // countStar shape: { countStarred: 4.8, countStar: 20 }
  const countStar = p.countStar ?? {};

  // Stock: stocks is an object of storeId → boolean
  // Count how many stores have it in stock
  const stockEntries = Object.values(p.stocks ?? {});
  const inStockCount = stockEntries.filter(Boolean).length;
  const inStock = inStockCount > 0 ? true : stockEntries.length > 0 ? false : null;

  // Unit: productItemUnit can be a string, object, or missing — coerce safely
  const rawUnit = (typeof p.productItemUnit === 'string' ? p.productItemUnit : 'db').toLowerCase();
  const priceUnit = rawUnit === 'darab' ? 'db' : rawUnit;

  // Secondary unit price (e.g. Ft/kg alongside Ft/darab)
  const priceSecondary = price.unitPrice && price.unitPrice !== price.price ? price.unitPrice : null;
  // Derive secondary unit from product name heuristic (kg, m2, l, etc.)
  let priceSecondaryUnit = null;
  if (priceSecondary) {
    const name = (p.name || '').toLowerCase();
    if (name.includes('kg') || name.includes(' kg')) priceSecondaryUnit = 'kg';
    else if (name.includes('m2') || name.includes('m²')) priceSecondaryUnit = 'm2';
    else if (name.includes(' l ') || name.includes(' liter')) priceSecondaryUnit = 'L';
    else priceSecondaryUnit = 'egység';
  }

  // Product URL — stored in p.url as a path
  const productUrl = p.url ? `${BASE_URL}${p.url}` : null;
  if (!productUrl) return null;

  // Rating: { countStarred: 4.8, countStar: 20 }
  const rating = countStar.countStarred > 0 ? countStar.countStarred : null;
  const ratingCount = countStar.countStar ?? 0;

  return {
    external_id: String(p.id),
    ean: null,
    name: p.name,
    description: null,
    brand: null,
    category_raw: config.label,
    price_brutto: price.price,
    price_netto: null,
    price_unit: priceUnit,
    price_secondary: priceSecondary,
    price_secondary_unit: priceSecondaryUnit,
    price_valid_until: null,
    image_url: photos.main?.split('?')[0] ?? null,
    product_url: productUrl,
    stock_raw: inStockCount > 0 ? `Készleten ${inStockCount} áruházban` : 'Nincs készleten',
    in_stock: inStock,
    stock_quantity: inStockCount || null,
    rating: (typeof rating === 'number' && rating > 0) ? rating : null,
    rating_count: ratingCount,
    specs: {},
  };
}

export async function* scrapePraktiker(options = {}) {
  const maxProducts = options.maxProducts ?? 15000;
  const categoryOffset = options.categoryOffset ?? 0;

  console.log(`[praktiker] starting — maxProducts=${maxProducts} categoryOffset=${categoryOffset} categories=${CATEGORY_CONFIGS.length}`);

  const rotated = [
    ...CATEGORY_CONFIGS.slice(categoryOffset % CATEGORY_CONFIGS.length),
    ...CATEGORY_CONFIGS.slice(0, categoryOffset % CATEGORY_CONFIGS.length),
  ];

  // Global dedup: same SKU appears in both parent and child category
  const seenIds = new Set();
  let total = 0;

  for (const config of rotated) {
    if (total >= maxProducts) break;

    console.log(`[praktiker] category: ${config.label} (id=${config.id})`);
    let page = 1;

    while (total < maxProducts) {
      let data;
      try {
        data = await fetchPage(config.id, page);
      } catch (err) {
        console.warn(`[praktiker] skipping ${config.label} p${page}: ${err.message}`);
        await sleep(1000);
        break;
      }

      const items = data.products ?? [];
      console.log(`[praktiker] ${config.label} p${page}: ${items.length} items in response`);

      if (items.length > 0) {
        const sample = items[0];
        console.log(`[praktiker] sample product: id=${sample.id} name="${sample.name}" price=${sample.price?.price} url=${sample.url} productItemUnit=${JSON.stringify(sample.productItemUnit)}`);
      }

      let newOnPage = 0;
      let skippedNoPrice = 0;

      for (const p of items) {
        if (total >= maxProducts) break;
        const id = String(p.id);
        if (seenIds.has(id)) continue;
        seenIds.add(id);

        const product = mapProduct(p, config);
        if (!product || !product.price_brutto) {
          skippedNoPrice++;
          console.log(`[praktiker] skipped (no price/url): id=${p.id} name="${p.name}" price=${JSON.stringify(p.price)}`);
          continue;
        }

        newOnPage++;
        total++;
        yield product;
      }

      console.log(`[praktiker] ${config.label} p${page}: ${newOnPage} yielded, ${skippedNoPrice} skipped (total ${total})`);

      // Stop when last page
      if (items.length < PER_PAGE || !data.links?.next) {
        console.log(`[praktiker] ${config.label} done (items=${items.length} < ${PER_PAGE} or no next)`);
        break;
      }

      page++;
      await sleep(1000);
    }

    await sleep(1000);
  }

  console.log(`[praktiker] finished — total yielded: ${total}`);
}

export const praktikerAdapter = {
  sourceSlug: 'praktiker',
  scrape: scrapePraktiker,
  categoryCount: CATEGORY_CONFIGS.length,
};
