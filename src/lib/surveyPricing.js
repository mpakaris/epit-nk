import { openaiChat, openaiEmbed, openaiEmbedBatch } from '@/lib/aiService';
import { MODELS } from '@/lib/aiModels';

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

// Extract the product length in metres from a product name.
// Handles: "3000mm" (profil), "4 m" (lumber/pipes), "2,5 m" etc.
// Returns null if no reliable length found.
function extractLengthM(name) {
  // 1. Explicit meter value: "4 m", "2,5 m" — find the LAST one (avoids cross-sections like "80x70 mm ... 4 m")
  const mMatches = [...name.matchAll(/(?<!\d)(\d+[,.]?\d*)\s*m(?!m|\d)/gi)];
  if (mMatches.length) {
    const val = parseFloat(mMatches[mMatches.length - 1][1].replace(',', '.'));
    if (val >= 1 && val <= 20) return val; // sanity: 1–20 m product lengths only
  }
  // 2. Large mm value in name: "3000mm", "4000mm" — 4+ digits to exclude thicknesses like "12,5mm"
  const mmMatches = [...name.matchAll(/(?<!\d)(\d{4,})\s*mm/gi)];
  if (mmMatches.length) {
    const mm = parseInt(mmMatches[mmMatches.length - 1][1]);
    if (mm >= 1000 && mm <= 10000) return mm / 1000;
  }
  return null;
}

// Returns [{ unitPrice, product }] — keeps the product reference alongside its normalised price.
// unitPrice may be null when conversion isn't possible; the product is still linked.
function normaliseToPerUnit(products, itemUnit) {
  const results = [];
  // Normalise unit strings for comparison (m² → m2, lowercase, trim)
  const iUnit = (itemUnit || '').toLowerCase().replace('²', '2').trim();
  const isM2  = iUnit === 'm2';
  const isM   = iUnit === 'm';
  const isKg  = iUnit === 'kg';
  const isL   = iUnit === 'l';
  const isZsak = iUnit === 'zsak' || iUnit === 'zsák';

  for (const p of products) {
    const pu    = (p.price_unit || '').toLowerCase().replace('²', '2').trim();
    const price = p.price_brutto;

    // ── Direct unit match ─────────────────────────────────────────────────
    if (pu === iUnit) {
      results.push({ unitPrice: price, product: p });
      continue;
    }

    // fm (futóméter) = m: profiles, corner boards, lumber sold per linear metre
    if (pu === 'fm' && isM) {
      results.push({ unitPrice: price, product: p });
      continue;
    }

    // ── db (per piece) conversions ────────────────────────────────────────
    if (pu === 'db') {
      if (isKg) {
        const kg = p.package_size_kg
          ? Number(p.package_size_kg)
          : (() => { const m = p.name.match(/\b(\d+[,.]?\d*)\s*kg\b/i); return m ? parseFloat(m[1].replace(',', '.')) : null; })();
        results.push({ unitPrice: kg > 0 ? price / kg : null, product: p });

      } else if (isL) {
        const lCol = p.package_size_l ? Number(p.package_size_l) : null;
        const lRx  = !lCol && (() => { const m = p.name.match(/\b(\d+[,.]?\d*)\s*l\b(?!iter)/i); return m ? parseFloat(m[1].replace(',', '.')) : null; })();
        // ml fallback: "310 ml" → 0.31 l
        const mlRx = !(lCol || lRx) && (() => { const m = p.name.match(/\b(\d+)\s*ml\b/i); return m ? parseInt(m[1]) / 1000 : null; })();
        const vol  = lCol || lRx || mlRx;
        results.push({ unitPrice: vol > 0 ? price / vol : null, product: p });

      } else if (isZsak) {
        results.push({ unitPrice: price, product: p });

      } else if (isM2) {
        // 1. Explicit area text: "2,4m2/db", "3.3m2/darab", "1.2m2/tábla"
        const m2Text = p.name.match(/(\d+[,.]?\d*)\s*m2?\s*\/\s*(?:db|darab|tábla)/i);
        if (m2Text) {
          const area = parseFloat(m2Text[1].replace(',', '.'));
          results.push({ unitPrice: area > 0 ? price / area : null, product: p });
        } else {
          // 2. Dimension calculation: "12,5x1200x2000mm" or "1200x2000"
          // Use (?<!\d)/(?!\d) — \b fails between letters and digits (e.g. "x1200")
          const dim3 = p.name.match(/(?<!\d)\d+[,.]?\d*\s*[×x]\s*(\d{3,4})\s*[×x]\s*(\d{3,4})(?!\d)/i);
          const dim2 = !dim3 && p.name.match(/(?<!\d)(\d{3,4})\s*[×x]\s*(\d{3,4})(?!\d)/i);
          const match = dim3 || dim2;
          if (match) {
            const w = parseInt(dim3 ? dim3[1] : match[1]);
            const l = parseInt(dim3 ? dim3[2] : match[2]);
            const area = (w / 1000) * (l / 1000);
            results.push({ unitPrice: area > 0.5 ? price / area : null, product: p });
          } else {
            results.push({ unitPrice: null, product: p });
          }
        }

      } else if (isM) {
        // Profils, pipes, gutters, gutters — length encoded in name
        const lenM = extractLengthM(p.name);
        results.push({ unitPrice: lenM > 0 ? price / lenM : null, product: p });

      } else {
        // All other unit mismatches — link without price so LLM can still match by name
        results.push({ unitPrice: null, product: p });
      }
      continue;
    }

    // ── szal (lumber per piece, length in name) ───────────────────────────
    if (pu === 'szal') {
      if (isM) {
        const lenM = extractLengthM(p.name);
        results.push({ unitPrice: lenM > 0 ? price / lenM : null, product: p });
      } else {
        results.push({ unitPrice: null, product: p });
      }
      continue;
    }

    // ── tabla (OSB/board per panel) ───────────────────────────────────────
    if (pu === 'tabla') {
      // No dimensions in names — link without price; user sets manually
      results.push({ unitPrice: null, product: p });
      continue;
    }

    // ── tek (tekercs/roll) ────────────────────────────────────────────────
    if (pu === 'tek') {
      if (isM2) {
        const m2Match = p.name.match(/(\d+[,.]?\d*)\s*m2?\b/i);
        const area = m2Match ? parseFloat(m2Match[1].replace(',', '.')) : null;
        results.push({ unitPrice: area > 0 ? price / area : null, product: p });
      } else {
        results.push({ unitPrice: null, product: p });
      }
      continue;
    }

    // ── zsak (bag with weight) ────────────────────────────────────────────
    if (pu === 'zsak' || pu === 'zsák') {
      if (isKg) {
        const kgMatch = p.name.match(/\b(\d+[,.]?\d*)\s*kg\b/i);
        const kg = kgMatch ? parseFloat(kgMatch[1].replace(',', '.')) : null;
        results.push({ unitPrice: kg > 0 ? price / kg : null, product: p });
      } else if (isZsak) {
        results.push({ unitPrice: price, product: p });
      } else {
        results.push({ unitPrice: null, product: p });
      }
      continue;
    }

    // ── Everything else (T/tonne etc.) — link without price ──────────────
    results.push({ unitPrice: null, product: p });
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

export async function fetchKBContext(admin, openaiKey, trades, queryText, userId = null, sessionId = null, entityType = null, entityId = null) {
  if (!trades?.length || !queryText?.trim()) return '';

  try {
    const { embedding } = await openaiEmbed({
      input:     queryText.trim(),
      model:     'text-embedding-3-small',
      dimensions: 512,
      userId,
      sessionId,
      entityType,
      entityId,
      callType:  'kb_context_embed',
    });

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

// ── LLM product validator ─────────────────────────────────────────────────────
// Uses gpt-4.1-mini to pick the correct product from a list of candidates.
// Returns the index of the best match, or -1 if none fit.
async function llmPickProduct(itemDescription, candidates, userId = null, sessionId = null, entityType = null, entityId = null) {
  if (!candidates.length) return -1;
  if (candidates.length === 1) return 0; // only one candidate — trust it

  const list = candidates
    .map((c, i) => `${i}. ${c.product.name} (${c.product.price_brutto} Ft/${c.product.price_unit})`)
    .join('\n');

  try {
    const { content } = await openaiChat({
      messages: [
        {
          role: 'system',
          content: 'You are a Hungarian construction product matcher. Reply ONLY with the number of the best-matching product, or -1 if none clearly match.',
        },
        {
          role: 'user',
          content: `Item: "${itemDescription}"\n\nCandidates:\n${list}`,
        },
      ],
      model:          MODELS.small,
      temperature:    0,
      maxTokens:      10,
      responseFormat: null,
      userId,
      sessionId,
      entityType,
      entityId,
      callType:       'product_match',
    });
    const pick = parseInt(content.trim(), 10);
    return isNaN(pick) ? 0 : pick;
  } catch {
    return 0;
  }
}

// ── Keyword search helper ─────────────────────────────────────────────────────
async function keywordSearch(admin, description, itemUnit) {
  const keyword = extractSearchKeyword(description);
  if (!keyword || keyword.length < 3) return [];

  const runQuery = async (pat) => {
    let q = admin.from('pricing_products')
      .select('id, name, price_brutto, price_unit, product_url, image_url, package_size_kg, package_size_l')
      .filter('name', 'imatch', pat)
      .limit(10);
    if (itemUnit === 'db') q = q.eq('price_unit', 'db');
    const { data } = await q;
    return data || [];
  };

  let products = await runQuery(buildPattern(keyword));
  if (!products.length && keyword.includes(' ')) {
    // Try each word last-to-first: last word is usually the product TYPE ("lap", "profil")
    // while the first word is the material/brand ("Gipszkarton") — too broad as a sole fallback.
    const words = keyword.split(' ').filter(w => w.length >= 3);
    for (const word of [...words].reverse()) {
      products = await runQuery(buildPattern(word));
      if (products.length) break;
    }
  }
  return products;
}

// workItems: array of { entry_type, unit, description }
// openaiKey: used for vector search + LLM validation
// Returns: { [idx]: { unitPrice, productId, productName, productUrl, productImageUrl } }
export async function fetchMaterialPrices(admin, workItems, { openaiKey, userId = null, sessionId = null, entityType = null, entityId = null } = {}) {
  const results = {};
  const materialItems = workItems
    .map((item, idx) => ({ item, idx }))
    .filter(({ item }) => item.entry_type === 'material' && item.unit);

  if (!materialItems.length) return results;

  // ── Step 1: batch embed all descriptions ────────────────────────────────────
  let embeddings = [];
  try {
    const descriptions = materialItems.map(({ item }) => item.description || '');
    const { raw } = await openaiEmbedBatch({
      inputs:    descriptions,
      userId,
      sessionId,
      entityType,
      entityId,
      callType:  'product_search_embed',
    });
    embeddings = raw.data || [];
  } catch { /* non-fatal */ }

  // ── Step 2: for each item — gather candidates, then LLM picks ───────────────
  await Promise.all(materialItems.map(async ({ item, idx }, i) => {
    try {
      const itemUnit = (item.unit || '').toLowerCase();
      const candidateMap = new Map(); // id → normalised entry (deduplicate)

      // Vector candidates
      const embedding = embeddings[i]?.embedding;
      if (embedding) {
        const { data: vecProducts } = await admin.rpc('pricing_vector_search', {
          query_embedding: embedding,
          match_threshold: 0.55,
          match_count: 10,
        });
        for (const entry of normaliseToPerUnit(vecProducts || [], itemUnit)) {
          candidateMap.set(entry.product.id, entry);
        }
      }

      // Keyword candidates (always run — fast, often better than vector)
      const kwProducts = await keywordSearch(admin, item.description, itemUnit);
      for (const entry of normaliseToPerUnit(kwProducts, itemUnit)) {
        if (!candidateMap.has(entry.product.id)) {
          candidateMap.set(entry.product.id, entry);
        }
      }

      const candidates = [...candidateMap.values()].slice(0, 12);
      if (!candidates.length) return;

      // ── Step 3: LLM picks the best match ────────────────────────────────────
      const pick = await llmPickProduct(item.description, candidates, userId, sessionId, entityType, entityId);
      if (pick < 0 || pick >= candidates.length) return; // LLM said none fit

      const { unitPrice, product } = candidates[pick];
      results[idx] = {
        unitPrice,
        productId:        product.id,
        productName:      product.name,
        productUrl:       product.product_url || null,
        productImageUrl:  product.image_url   || null,
      };
    } catch { /* best-effort */ }
  }));

  return results;
}
