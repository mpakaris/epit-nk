// Shared material price lookup for survey item generation routes.
// Queries pricing_products by keyword extracted from item description,
// normalises db-priced products (price per bag/bucket → price per kg/l),
// and returns a map of { [itemIndex]: pricePerUnit (HUF) }.
// Never throws — all failures return null prices silently.

const SKIP_WORDS = new Set(['régi','új','meglévő','fennmaradó','teljes','a','az','és','vagy','is','nem','összes']);
const VERB_TAILS = ['alkalmazása','felhordása','eltávolítása','beépítése','fektetése','kiépítése','csiszolása','lakkozása','festése','vakolása','fugázása','ítása','ítése'];

function extractSearchKeyword(description) {
  let text = (description || '')
    .replace(/\([^)]*\)/g, '')
    .replace(/\d+[,.]?\d*\s*(m²|m2|kg|l|db|cm|mm|fm|m)/gi, '')
    .trim();
  for (const tail of VERB_TAILS) {
    if (text.toLowerCase().endsWith(tail)) { text = text.slice(0, -tail.length).trim(); break; }
  }
  return text.split(/\s+/)
    .map(w => w.replace(/[^a-záéíóöőúüűA-ZÁÉÍÓÖŐÚÜŰ-]/g, ''))
    .filter(w => w.length >= 3 && !SKIP_WORDS.has(w.toLowerCase()))
    .slice(0, 2).join(' ');
}

function buildPattern(keyword) {
  return keyword
    .replace(/[.+*?^${}()|[\]\\]/g, '\\$&')
    .replace(/[aá]/gi, '[aá]')
    .replace(/[eé]/gi, '[eé]')
    .replace(/[ií]/gi, '[ií]')
    .replace(/[oóöő]/gi, '[oóöő]')
    .replace(/[uúüű]/gi, '[uúüű]');
}

// Returns [{ unitPrice, product }] — keeps the product reference alongside its normalised price
function normaliseToPerUnit(products, itemUnit) {
  const results = [];
  for (const p of products) {
    const pu = p.price_unit;
    if (pu === 'm2' && (itemUnit === 'm²' || itemUnit === 'm2')) {
      results.push({ unitPrice: p.price_brutto, product: p });
    } else if (pu === itemUnit) {
      results.push({ unitPrice: p.price_brutto, product: p });
    } else if (pu === 'db') {
      if (itemUnit === 'kg') {
        const m = p.name.match(/\b(\d+[,.]?\d*)\s*kg\b/i);
        if (m) { const kg = parseFloat(m[1].replace(',', '.')); if (kg > 0) results.push({ unitPrice: p.price_brutto / kg, product: p }); }
      } else if (itemUnit === 'l') {
        const m = p.name.match(/\b(\d+[,.]?\d*)\s*l\b/i);
        if (m) { const vol = parseFloat(m[1].replace(',', '.')); if (vol > 0) results.push({ unitPrice: p.price_brutto / vol, product: p }); }
      } else if (itemUnit === 'zsák' || itemUnit === 'zsak') {
        results.push({ unitPrice: p.price_brutto, product: p });
      }
    }
  }
  return results;
}

// workItems: array of { entry_type, unit, description }
// Returns: { [idx]: { unitPrice } } for labour/equipment items matched against labour_rates.
// Never throws — misses silently return nothing.
export async function fetchLabourRates(admin, workItems) {
  const results = {};

  const labourItems = workItems
    .map((item, idx) => ({ item, idx }))
    .filter(({ item }) => item.entry_type !== 'material' && item.unit);

  if (!labourItems.length) return results;

  try {
    // Fetch all active rates once
    const { data: rates } = await admin
      .from('labour_rates')
      .select('keywords, unit, rate_huf')
      .eq('is_active', true);

    if (!rates?.length) return results;

    for (const { item, idx } of labourItems) {
      const descLower = (item.description || '').toLowerCase();
      const itemUnit  = (item.unit || '').toLowerCase().replace('²', '2');

      const match = rates.find(r => {
        const unitMatch = r.unit.toLowerCase().replace('²', '2') === itemUnit;
        const kwMatch   = r.keywords.some(kw => descLower.includes(kw.toLowerCase()));
        return unitMatch && kwMatch;
      });

      if (match) results[idx] = { unitPrice: match.rate_huf };
    }
  } catch {
    // best-effort
  }

  return results;
}

// workItems: array of { entry_type, unit, description }
// Returns: { [idx]: { unitPrice, productId, productName, productUrl, productImageUrl } }
export async function fetchMaterialPrices(admin, workItems) {
  const results = {};
  const materialItems = workItems
    .map((item, idx) => ({ item, idx }))
    .filter(({ item }) => item.entry_type === 'material' && item.unit);

  if (!materialItems.length) return results;

  await Promise.all(materialItems.map(async ({ item, idx }) => {
    try {
      const keyword  = extractSearchKeyword(item.description);
      if (!keyword || keyword.length < 3) return;

      const itemUnit = (item.unit || '').toLowerCase();

      const runQuery = async (pat) => {
        let q = admin.from('pricing_products')
          .select('id, name, price_brutto, price_unit, product_url, image_url')
          .filter('name', 'imatch', pat)
          .limit(12);
        if (itemUnit === 'm²' || itemUnit === 'm2') q = q.eq('price_unit', 'm2');
        else if (itemUnit === 'db') q = q.eq('price_unit', 'db');
        const { data } = await q;
        return data || [];
      };

      let products = await runQuery(buildPattern(keyword));
      if (!products.length && keyword.includes(' ')) {
        products = await runQuery(buildPattern(keyword.split(' ')[0]));
      }
      if (!products.length) return;

      const normalised = normaliseToPerUnit(products, itemUnit);
      if (!normalised.length) return;

      // Pick the median by unit price
      const sorted = [...normalised].sort((a, b) => a.unitPrice - b.unitPrice);
      const { unitPrice, product } = sorted[Math.floor(sorted.length / 2)];

      results[idx] = {
        unitPrice,                              // per-unit price (Ft/kg, Ft/m², …)
        productId:        product.id,
        productName:      product.name,
        productUrl:       product.product_url || null,
        productImageUrl:  product.image_url   || null,
      };
    } catch {
      // best-effort — never crash the route
    }
  }));

  return results;
}
