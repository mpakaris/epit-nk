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
        // 1. Structured column (migration 200) — most reliable
        // 2. Regex fallback on name — catches products added before migration
        // 3. No size found — link product anyway (image + name, price omitted)
        const kgCol = p.package_size_kg ? Number(p.package_size_kg) : null;
        const kgRx  = !kgCol && (() => { const m = p.name.match(/\b(\d+[,.]?\d*)\s*kg\b/i); return m ? parseFloat(m[1].replace(',', '.')) : null; })();
        const kg    = kgCol || kgRx;
        if (kg > 0) results.push({ unitPrice: p.price_brutto / kg, product: p });
        else        results.push({ unitPrice: null, product: p });
      } else if (itemUnit === 'l') {
        const lCol = p.package_size_l ? Number(p.package_size_l) : null;
        const lRx  = !lCol && (() => { const m = p.name.match(/\b(\d+[,.]?\d*)\s*l\b/i); return m ? parseFloat(m[1].replace(',', '.')) : null; })();
        const vol  = lCol || lRx;
        if (vol > 0) results.push({ unitPrice: p.price_brutto / vol, product: p });
        else         results.push({ unitPrice: null, product: p });
      } else if (itemUnit === 'zsák' || itemUnit === 'zsak') {
        results.push({ unitPrice: p.price_brutto, product: p });
      } else if (itemUnit === 'm²' || itemUnit === 'm2') {
        // Panels sold per sheet: derive m² price from dimensions in product name.
        const dim3 = p.name.match(/\b\d+[,.]?\d*\s*[×x]\s*(\d{3,4})\s*[×x]\s*(\d{3,4})\b/i);
        const dim2 = !dim3 && p.name.match(/\b(\d{3,4})\s*[×x]\s*(\d{3,4})\b/i);
        const match = dim3 || dim2;
        if (match) {
          const w = parseInt(dim3 ? dim3[1] : match[1]);
          const l = parseInt(dim3 ? dim3[2] : match[2]);
          const area = (w / 1000) * (l / 1000);
          if (area > 0.5) results.push({ unitPrice: p.price_brutto / area, product: p });
        } else {
          results.push({ unitPrice: null, product: p });
        }
      }
    }
  }
  return results;
}

// ── Knowledge Base context fetch ──────────────────────────────────────────────
//
// For each trade detected in the description, runs a vector similarity search
// against the knowledge_base table (MAPEI, Knauf, Rigips, Weber, Bekament PDFs)
// and returns a formatted context string for injection into the LLM prompt.
//
// This gives the LLM real material specs, consumption rates, and procedure steps
// instead of relying on hardcoded estimates in the prompt.
//
// trades: string[] — e.g. ['burkoló', 'vízszerelő', 'festő']
// queryText: the full description to embed for similarity search
// Returns: string (formatted context block, empty string on failure)

export async function fetchKBContext(admin, openaiKey, trades, queryText) {
  if (!trades?.length || !queryText?.trim() || !openaiKey) return '';

  try {
    // Embed the query once
    const embedRes = await fetch('https://api.openai.com/v1/embeddings', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${openaiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'text-embedding-3-small', input: queryText.trim(), dimensions: 512 }),
    });
    if (!embedRes.ok) return '';
    const { data: [{ embedding }] } = await embedRes.json();

    // Map trade → KB source filter keywords for diversity
    const TRADE_TO_KB_SOURCES = {
      'burkoló':        null,           // all sources — Rigips, MAPEI, Weber all relevant
      'festő':          'festes',
      'gipszkartonos':  'knauf',
      'kőműves':        'vakolat',
      'parkettás':      'parketta',
      'vízszerelő':     'gep',
      'fűtésszerelő':   'gep',
      'villanyszerelő': 'gep',
      'ács':            null,
    };

    // Run parallel searches — one per trade, max 4 chunks each
    const searches = [...new Set(trades)].slice(0, 4).map(trade =>
      admin.rpc('knowledge_base_search', {
        query_embedding:  embedding,
        match_count:      6,
        filter_source:    TRADE_TO_KB_SOURCES[trade] ?? null,
        filter_doc_type:  null,
      }).then(({ data }) => ({ trade, chunks: data || [] }))
       .catch(() => ({ trade, chunks: [] }))
    );

    const results = await Promise.all(searches);

    // Deduplicate chunks across trades (same chunk can match multiple trades)
    const seen = new Set();
    const blocks = [];

    for (const { trade, chunks } of results) {
      const tradeChunks = chunks
        .filter(c => c.similarity > 0.45 && !seen.has(c.id))
        .slice(0, 3);

      if (!tradeChunks.length) continue;

      tradeChunks.forEach(c => seen.add(c.id));

      const lines = tradeChunks.map(c =>
        `  [${c.source.toUpperCase()} — ${c.document_name.replace(/\s*\(\d+\/\d+\)$/, '')}]\n  ${c.content.trim().slice(0, 400)}`
      );

      blocks.push(`${trade.toUpperCase()} — műszaki tudásbázis:\n${lines.join('\n\n')}`);
    }

    return blocks.length ? blocks.join('\n\n---\n\n') : '';
  } catch {
    return '';
  }
}

// workItems: array of { entry_type, unit, description }
// Returns: { [idx]: { unitPrice } } for labour/equipment items matched against labour_rates.
// Never throws — misses silently return nothing.
// Keywords that signal trade-specialist hourly work (higher fallback tier)
const TRADE_H_KW  = ['villany','elektromos','víz','vízvezeték','fűtés','kazán','gáz','gázvezeték'];
// Keywords that signal heavy m² work (tiling, demo, build-out — higher fallback tier)
const HEAVY_M2_KW = ['csempe','burkolat','járólap','padló','bontás','eltávolít','gipszkarton','parketta','laminált','vinyl','spc','mozaik','szigetelés'];
// Keywords that signal large per-piece installations (higher fallback tier)
const LARGE_DB_KW = ['radiátor','ajtó','ablak','kazán','bojler','klíma','szerelvény','bojler'];

function labourFallback(unit, descLower) {
  switch (unit) {
    case 'h':
      return TRADE_H_KW.some(kw => descLower.includes(kw)) ? 12000 : 9000;
    case 'm2':
    case 'm²':
      return HEAVY_M2_KW.some(kw => descLower.includes(kw)) ? 7500 : 3000;
    case 'db':
      return LARGE_DB_KW.some(kw => descLower.includes(kw)) ? 30000 : 12000;
    case 'm':   return 2500;
    case 'nap': return 60000;
    default:    return null;
  }
}

export async function fetchLabourRates(admin, workItems) {
  const results = {};

  const labourItems = workItems
    .map((item, idx) => ({ item, idx }))
    .filter(({ item }) => item.entry_type !== 'material' && item.unit);

  if (!labourItems.length) return results;

  let rates = [];
  try {
    const { data } = await admin
      .from('labour_rates')
      .select('keywords, unit, rate_huf')
      .eq('is_active', true);
    rates = data || [];
  } catch {
    // best-effort — fall through to fallback pricing
  }

  for (const { item, idx } of labourItems) {
    const descLower = (item.description || '').toLowerCase();
    const itemUnit  = (item.unit || '').toLowerCase().replace('²', '2');

    const match = rates.find(r => {
      const unitMatch = r.unit.toLowerCase().replace('²', '2') === itemUnit;
      const kwMatch   = r.keywords.some(kw => descLower.includes(kw.toLowerCase()));
      return unitMatch && kwMatch;
    });

    if (match) {
      results[idx] = { unitPrice: match.rate_huf };
    } else {
      const fallback = labourFallback(itemUnit, descLower);
      if (fallback != null) results[idx] = { unitPrice: fallback };
    }
  }

  return results;
}

// workItems: array of { entry_type, unit, description }
// openaiKey: required for vector search; falls back to keyword search if absent
// Returns: { [idx]: { unitPrice, productId, productName, productUrl, productImageUrl } }
export async function fetchMaterialPrices(admin, workItems, { openaiKey } = {}) {
  const results = {};
  const materialItems = workItems
    .map((item, idx) => ({ item, idx }))
    .filter(({ item }) => item.entry_type === 'material' && item.unit);

  if (!materialItems.length) return results;

  // ── Vector search (primary) ──────────────────────────────────────────────────
  // Batch-embed all descriptions in one API call, then parallel vector searches.
  if (openaiKey) {
    try {
      const descriptions = materialItems.map(({ item }) => item.description || '');
      const embedRes = await fetch('https://api.openai.com/v1/embeddings', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${openaiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'text-embedding-3-small', input: descriptions, dimensions: 512 }),
      });

      if (embedRes.ok) {
        const { data: embeddings } = await embedRes.json();

        await Promise.all(materialItems.map(async ({ item, idx }, i) => {
          const embedding = embeddings[i]?.embedding;
          if (!embedding) return;

          const itemUnit = (item.unit || '').toLowerCase();

          const { data: products } = await admin.rpc('pricing_vector_search', {
            query_embedding: embedding,
            match_threshold: 0.55,  // cosine distance (0.55 = similarity ≥ 0.45)
            match_count: 20,
          });
          if (!products?.length) return;

          const normalised = normaliseToPerUnit(products, itemUnit);
          if (!normalised.length) return;

          // Extract meaningful keywords from the item description
          const itemKeywords = (item.description || '')
            .toLowerCase()
            .replace(/\([^)]*\)/g, '')
            .split(/[\s,+×x\/]+/)
            .map(w => w.replace(/[^a-záéíóöőúüűa-záéíóöőúüű-]/g, ''))
            .filter(w => w.length >= 4 && !SKIP_WORDS.has(w));

          // Re-rank by keyword overlap. HARD REJECT if no product has any keyword
          // overlap — prevents completely wrong matches (e.g. csemperagasztó →
          // WC-papír tartó just because both are in the bathroom product space).
          const scored = normalised.map(entry => {
            const pName = entry.product.name.toLowerCase();
            const matches = itemKeywords.filter(kw => pName.includes(kw)).length;
            const overlap = itemKeywords.length ? matches / itemKeywords.length : 0;
            const hasPrice = entry.unitPrice != null ? 0.001 : 0;
            return { ...entry, score: overlap + hasPrice };
          });
          scored.sort((a, b) => b.score - a.score);

          // Require at least one keyword match — no match means no product linked
          if (scored[0].score < 0.01) return;

          const { unitPrice, product } = scored[0];
          results[idx] = {
            unitPrice,
            productId:        product.id,
            productName:      product.name,
            productUrl:       product.product_url || null,
            productImageUrl:  product.image_url   || null,
          };
        }));

        return results;
      }
    } catch {
      // fall through to keyword search
    }
  }

  // ── Keyword search (fallback when no openaiKey or embed failed) ──────────────
  await Promise.all(materialItems.map(async ({ item, idx }) => {
    try {
      const keyword = extractSearchKeyword(item.description);
      if (!keyword || keyword.length < 3) return;

      const itemUnit = (item.unit || '').toLowerCase();

      const runQuery = async (pat) => {
        let q = admin.from('pricing_products')
          .select('id, name, price_brutto, price_unit, product_url, image_url')
          .filter('name', 'imatch', pat)
          .limit(12);
        if (itemUnit === 'db') q = q.eq('price_unit', 'db');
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

      const sorted = [...normalised].sort((a, b) => a.unitPrice - b.unitPrice);
      const { unitPrice, product } = sorted[Math.floor(sorted.length / 2)];
      results[idx] = {
        unitPrice,
        productId:        product.id,
        productName:      product.name,
        productUrl:       product.product_url || null,
        productImageUrl:  product.image_url   || null,
      };
    } catch {
      // best-effort
    }
  }));

  return results;
}
