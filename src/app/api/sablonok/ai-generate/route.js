import { createClient }         from '@/lib/supabase/server';
import { createAdminClient }   from '@/lib/supabase/admin';
import { globalRateLimit }     from '@/lib/rateLimitGlobal';
import { logAudit }            from '@/lib/audit';
import { AI_SECTION_PROMPT_HU } from '@/lib/templateSections';

const OPENAI_KEY = () => process.env.OPEN_AI_OCR_KEY;
const SECTION_KEYS = ['bontas','terulet_elokezes','aljzat_elokezes','fo_munka','takaritas','befejezas'];

// ── Shared helpers ──────────────────────────────────────────────────────────

async function embed(text) {
  const res = await fetch('https://api.openai.com/v1/embeddings', {
    method:  'POST',
    headers: { Authorization: `Bearer ${OPENAI_KEY()}`, 'Content-Type': 'application/json' },
    body:    JSON.stringify({ model: 'text-embedding-3-small', input: text.trim(), dimensions: 512 }),
  });
  if (!res.ok) throw new Error('Embedding failed');
  const { data: [{ embedding }] } = await res.json();
  return embedding;
}

async function gpt(messages, maxTokens = 1200, temperature = 0.2) {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method:  'POST',
    headers: { Authorization: `Bearer ${OPENAI_KEY()}`, 'Content-Type': 'application/json' },
    body:    JSON.stringify({
      model:           'gpt-4o-mini',
      messages,
      max_tokens:      maxTokens,
      temperature,
      response_format: { type: 'json_object' },
    }),
  });
  if (!res.ok) throw new Error(`GPT call failed: ${res.status}`);
  const data = await res.json();
  // Accumulate token usage for cost monitoring
  if (data.usage) {
    gpt._tokens = gpt._tokens ?? { in: 0, out: 0 };
    gpt._tokens.in  += data.usage.prompt_tokens     ?? 0;
    gpt._tokens.out += data.usage.completion_tokens ?? 0;
  }
  return JSON.parse(data.choices[0].message.content);
}

async function searchKB(admin, queryEmbedding, matchCount = 8) {
  const POOL = Math.max(40, matchCount * 5);
  const { data: pool } = await admin.rpc('knowledge_base_search', {
    query_embedding: queryEmbedding,
    match_count:     POOL,
    filter_source:   null,
    filter_doc_type: null,
  });
  if (!pool?.length) return [];
  const countBySource = {}, countByDoc = {}, chunks = [];
  for (const c of pool) {
    const src = countBySource[c.source] ?? 0;
    const dk  = `${c.source}:${c.document_name.replace(/\s+\(\d+\/\d+\)$/, '')}`;
    const doc = countByDoc[dk] ?? 0;
    if (src < 3 && doc < 2) {
      chunks.push(c);
      countBySource[c.source] = src + 1;
      countByDoc[dk] = doc + 1;
    }
    if (chunks.length >= matchCount) break;
  }
  return chunks;
}

async function searchProducts(admin, queryEmbedding, count = 4) {
  const { data } = await admin.rpc('pricing_vector_search', {
    query_embedding: queryEmbedding,
    match_threshold: 0.4,
    match_count:     count,
    filter_category: null,
    filter_in_stock: null,
  });
  return data || [];
}

function ensureSections(result) {
  if (!result.sections || typeof result.sections !== 'object') result.sections = {};
  for (const k of SECTION_KEYS) {
    if (!Array.isArray(result.sections[k])) result.sections[k] = [];
  }
  return result;
}

// ── LEVEL 1: Build general structure ─────────────────────────────────────────
// LLM uses only the job description + standard Hungarian construction practice.
// Output: a valid 6-section template with realistic entries, no brand names.

async function level1_structure(description, workType, answers, lang = 'Hungarian', hourlyHuf = 10000) {
  const answersText = Object.entries(answers).map(([k, v]) => `${k}: ${v}`).join(', ') || 'none';
  const r = hourlyHuf; // shorthand
  const result = await gpt([{
    role: 'user',
    content: `You are a construction cost estimator for Hungarian contractors.
Generate a quote template using standard Hungarian construction practice.
LANGUAGE: All entry "name" values must be in ${lang}. No brand names — generic technical terms only.

═══ SECTION ROUTING — STRICT, NO EXCEPTIONS ═══
bontas:            Demolition/removal of existing materials only. SKIP if no demolition.
terulet_elokezes:  Site protection: covering furniture, floors, logistics. 1-2 entries max.
aljzat_elokezes:   ALL surface/substrate prep: sanding, priming, waterproofing, levelling, crack filling.
fo_munka:          THE MAIN TRADE ACTIVITY. This is always the largest section.
                   Painting walls → HERE. Tiling floors → HERE. Installing boards → HERE.
takaritas:         Waste removal, debris, cleaning after work. 1-2 entries.
befejezas:         ONLY handover, inspection, touch-ups, documentation. NOT actual trade work.

FORBIDDEN: Tools, machines, equipment (sanding machines, mixers, excavators, scaffolding rental).
FORBIDDEN: Painting, tiling, or any main work in befejezas.

═══ HOURLY RATE REFERENCE: ${r.toLocaleString()} HUF/hour ═══
Use this rate to derive all suggested_price_huf for labour entries.
Multiply: (typical hours per unit) × ${r} = price per unit.
Examples at this rate:
  - Tile laying: ~0.35 h/m²  → ${Math.round(r * 0.35)} Ft/m²
  - Painting:    ~0.25 h/m²  → ${Math.round(r * 0.25)} Ft/m²
  - Priming:     ~0.1 h/m²   → ${Math.round(r * 0.1)} Ft/m²
  - Grouting:    ~0.15 h/m²  → ${Math.round(r * 0.15)} Ft/m²
  - Drywall board fitting: ~0.3 h/m² → ${Math.round(r * 0.3)} Ft/m²
  - Profile installation: ~0.07 h/fm → ${Math.round(r * 0.07)} Ft/fm
  - Door installation: ~2 h/db → ${Math.round(r * 2)} Ft/db
  - Window installation: ~1.5 h/db → ${Math.round(r * 1.5)} Ft/db
  - Waterproofing: ~0.2 h/m² → ${Math.round(r * 0.2)} Ft/m²
  - Skimming/finishing: ~0.3 h/m² → ${Math.round(r * 0.3)} Ft/m²

═══ MATERIAL + LABOUR RULE ═══
Every material MUST have its own paired labour entry in the SAME section.
Format: material (kg/l/db) → price per kg/l/db. Labour (m²/fm/h) → price per m²/fm/h.

Trade-specific required pairs:

PAINTING (aljzat_elokezes):
  - Surface filler / spackle [material, kg, ~800 Ft/kg] + Crack filling labour [labour, m², ~400 Ft/m²]
  - Wall primer [material, l, ~900 Ft/l] + Priming labour [labour, m², ~450 Ft/m²]
PAINTING (fo_munka):
  - Interior wall paint — 1st coat [material, l, ~1200 Ft/l] + Painting 1st coat [labour, m², ~600 Ft/m²]
  - Interior wall paint — 2nd coat [material, l, ~1200 Ft/l] + Painting 2nd coat [labour, m², ~600 Ft/m²]

TILING (aljzat_elokezes for wet rooms ONLY):
  - Liquid waterproof membrane [material, kg, ~2200 Ft/kg] + Waterproofing labour [labour, m², ~1200 Ft/m²]
  - Tile substrate primer [material, l, ~1100 Ft/l] + Priming labour [labour, m², ~400 Ft/m²]
TILING (fo_munka):
  - Tile adhesive [material, kg, ~850 Ft/kg] + Tile laying labour [labour, m², ~3500 Ft/m²]
  - Tile grout [material, kg, ~1400 Ft/kg] + Grouting labour [labour, m², ~700 Ft/m²]
  - Silicone edge sealant [material, db, ~1800 Ft/db]

DRYWALL (aljzat_elokezes):
  - Steel C-profile [material, fm, ~420 Ft/fm] + Profile installation labour [labour, fm, ~350 Ft/fm]
  - Mineral wool insulation [material, m², ~1800 Ft/m²] + Insulation fitting labour [labour, m², ~600 Ft/m²]
DRYWALL (fo_munka):
  - Plasterboard 12.5mm [material, m², ~1600 Ft/m²] + Board fixing labour [labour, m², ~1800 Ft/m²]
  - Joint filler compound [material, kg, ~550 Ft/kg] + Taping and finishing labour [labour, m², ~1200 Ft/m²]
  - Finish coat / skim coat [material, kg, ~480 Ft/kg] + Skimming labour [labour, m², ~900 Ft/m²]

═══ ENTRY FIELDS ═══
name: short term in ${lang}
entry_type: "labour" | "material" | "other"
unit: "m²" | "fm" | "db" | "kg" | "l" | "m3" | "h" etc.
qty_rate: typical quantity per reference unit (e.g. adhesive: 5 kg/m², paint: 0.25 l/m²)
suggested_price_huf: realistic HU market price, or null if unsure

═══ OTHER RULES ═══
- bontas: ONLY include if demolition/removal is explicitly mentioned OR answers has_demolition:yes/igen
- Wet room (bathroom, kitchen, terrace): waterproofing REQUIRED in aljzat_elokezes
- Empty sections are allowed (empty array)

Work type: ${workType ?? 'general'}
Description: ${description}
Clarifications: ${answersText}

Return ONLY valid JSON:
{
  "template_name": "Template name in ${lang}",
  "sections": { "bontas": [], "terulet_elokezes": [], "aljzat_elokezes": [], "fo_munka": [], "takaritas": [], "befejezas": [] }
}`,
  }], 1600, 0.15);

  return ensureSections(result);
}

// ── LEVEL 2: Enrich with Knowledge Base ───────────────────────────────────────
// LLM gets the L1 structure + KB chunks targeted at the specific trade activities.
// It adds missing steps, corrects procedures, and grounds entries in real documents.

async function level2_kb_enrich(admin, l1Sections, description, workType, answers, lang = 'Hungarian') {
  // Extract meaningful activity names from L1 for targeted KB queries
  const allEntries = SECTION_KEYS.flatMap(k => l1Sections[k] ?? []);
  const activityNames = allEntries.map(e => e.name).join(', ');

  // Run 3 targeted KB queries in parallel
  const queries = [
    `${workType ?? description} eljárás lépések anyag előkészítés`,
    `${activityNames.slice(0, 120)} szakmai útmutató`,
    `${workType ?? description} aljzat alapozás vízszigetelés befejező munkák`,
  ];
  const embeddings = await Promise.all(queries.map(embed));
  const kbResults  = await Promise.all(embeddings.map(emb => searchKB(admin, emb, 8)));

  // Merge + deduplicate chunks
  const seen = new Set(), chunks = [];
  for (const batch of kbResults) {
    for (const c of batch) {
      if (!seen.has(c.id)) { seen.add(c.id); chunks.push(c); }
    }
  }

  const kbContext = chunks.map((c, i) => `[${i + 1}] ${c.document_name}\n${c.content}`).join('\n\n---\n\n');
  const sources   = [...new Set(chunks.map(c => c.document_name.replace(/\s+\(\d+\/\d+\)$/, '')))];
  const answersText = Object.entries(answers).map(([k, v]) => `${k}: ${v}`).join(', ') || 'nincs pontosítás';

  const result = await gpt([{
    role: 'user',
    content: `You are an expert in Hungarian construction practice.
Enrich the Level-1 template using knowledge base documents. LANGUAGE: entry names in ${lang}.

YOUR ONLY PERMITTED ACTIONS:
1. Update qty_rate on existing entries if KB documents specify better quantities
2. Update suggested_price_huf if KB documents give better prices
3. ADD missing material entries that KB shows are required (always with paired labour)
4. ADD missing labour entries for existing materials that have no pair yet
5. Correct entry names to proper technical terminology

STRICTLY FORBIDDEN:
- Moving any entry to a different section
- Removing any existing entry
- Adding tools, machines, or equipment
- Changing entry_type of existing entries
- Adding entries to befejezas that are actual trade work

ENTRY FIELDS: name, entry_type ("labour"|"material"|"other"), unit, qty_rate, suggested_price_huf (null if unsure)

Work type: ${workType ?? 'general'}
Description: ${description}

LEVEL-1 STRUCTURE (do not change section assignment of existing entries):
${JSON.stringify(l1Sections, null, 2)}

KNOWLEDGE BASE DOCUMENTS:
${kbContext || '(no relevant documents — return Level-1 structure unchanged)'}

Return ONLY valid JSON:
{
  "template_name": "Template name in ${lang}",
  "sections": { "bontas": [], "terulet_elokezes": [], "aljzat_elokezes": [], "fo_munka": [], "takaritas": [], "befejezas": [] }
}`,
  }], 1500, 0.15);

  ensureSections(result);
  return { sections: result.sections, template_name: result.template_name, sources };
}

// ── LEVEL 3: Attach product costs ────────────────────────────────────────────
// For each material entry from L2, find best matching product in the pricing DB.
// LLM selects the best match from vector search candidates and attaches id + price.

async function level3_product_costs(admin, l2Sections) {
  // Extract material entries from L2
  const materialEntries = [];
  for (const k of SECTION_KEYS) {
    for (const entry of l2Sections[k] ?? []) {
      if (entry.entry_type === 'material') {
        materialEntries.push({ section: k, entry });
      }
    }
  }
  if (!materialEntries.length) return { sections: l2Sections };

  // Embed each material name + search products (parallel, max 8 materials to keep it fast)
  const toSearch = materialEntries.slice(0, 8);
  const embeddings = await Promise.all(toSearch.map(({ entry }) => embed(entry.name)));
  const productCandidates = await Promise.all(
    embeddings.map(emb => searchProducts(admin, emb, 3))
  );

  // Build context for LLM matching
  const matchContext = toSearch.map(({ entry }, i) => {
    const candidates = productCandidates[i];
    if (!candidates.length) return null;
    const candText = candidates.map(p =>
      `  - ID:${p.id} | ${p.name}${p.brand ? ` (${p.brand})` : ''} | ${p.price_brutto ?? '?'} Ft/${p.price_unit || 'db'}`
    ).join('\n');
    return `Tétel: "${entry.name}" (${entry.unit})\nJelöltek:\n${candText}`;
  }).filter(Boolean).join('\n\n');

  if (!matchContext) return { sections: l2Sections };

  const result = await gpt([{
    role: 'user',
    content: `Az alábbi sablon anyagtételekhez rendeld hozzá a legjobb egyező terméket az árlistából.
Ha nincs megfelelő egyezés, hagyj null-t.

TÉTELEK ÉS JELÖLTEK:
${matchContext}

Válaszolj KIZÁRÓLAG JSON-ban:
{
  "matches": [
    {
      "entry_name": "Tétel neve pontosan",
      "pricing_product_id": "UUID vagy null",
      "pricing_product_name": "Termék neve vagy null",
      "suggested_price_huf": szám vagy null
    }
  ]
}`,
  }], 600, 0.1);

  // Apply matches back to L2 sections
  const matchMap = new Map((result.matches ?? []).map(m => [m.entry_name, m]));
  const enrichedSections = {};
  for (const k of SECTION_KEYS) {
    enrichedSections[k] = (l2Sections[k] ?? []).map(entry => {
      if (entry.entry_type !== 'material') return entry;
      const match = matchMap.get(entry.name);
      if (!match?.pricing_product_id) return entry;
      return {
        ...entry,
        pricing_product_id:   match.pricing_product_id,
        pricing_product_name: match.pricing_product_name ?? entry.name,
        suggested_price_huf:  match.suggested_price_huf ?? entry.suggested_price_huf,
      };
    });
  }

  return { sections: enrichedSections };
}

// ── Route handler ─────────────────────────────────────────────────────────────

export async function POST(request) {
  // Reset per-request token counter
  gpt._tokens = { in: 0, out: 0 };

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const { allowed } = await globalRateLimit(`ai-template:${user.id}`, { limit: 20, windowSec: 3600 });
  if (!allowed) return Response.json({ error: 'Túl sok kérés. Próbáld egy óra múlva.' }, { status: 429 });

  if (!OPENAI_KEY()) return Response.json({ error: 'AI nincs konfigurálva.' }, { status: 500 });

  const body = await request.json().catch(() => ({}));
  const { description, work_type, phase = 'analyze', answers = {}, locale = 'hu', hourly_rate = 10000 } = body;
  const lang     = locale === 'en' ? 'English' : locale === 'de' ? 'German' : 'Hungarian';
  const hourlyHuf = Math.max(1000, parseInt(hourly_rate) || 10000);

  if (!description?.trim()) return Response.json({ error: 'description kötelező' }, { status: 400 });

  const admin = createAdminClient();

  // ── Phase 1: Analyze — decide if clarifying questions are needed ────────────
  if (phase === 'analyze') {
    const embedding = await embed(`${description} ${work_type ?? ''}`);
    const chunks    = await searchKB(admin, embedding, 5);
    const kbContext = chunks.map(c => `[${c.document_name}]\n${c.content.slice(0, 400)}`).join('\n\n---\n\n');

    const result = await gpt([{
      role: 'user',
      content: `You are an expert in Hungarian construction practice.
Analyse the job description. Decide: are 1–2 clarifying questions needed to build an accurate template?

LANGUAGE: Write all question texts in ${lang}. The user's app language is ${lang}.

RULES:
- Only ask if the answer would SIGNIFICANTLY change the template structure
- If the description is already clear, do NOT ask (e.g. "bathroom tiling" → obviously a wet room, no question needed)
- Max 2 questions
- ALWAYS provide the options array — never rely on yes/no being implied
- Options must be short labels (1–4 words each), max 5 options per question
- For simple yes/no: options: ["Yes", "No"] (in ${lang})
- For scales or conditions: use clear labels like ["Good condition", "Minor cracks", "Major damage"]
- For categories: ["Indoor", "Outdoor", "Both"] etc.

GOOD question examples:
  text: "Is there demolition work?", options: ["Yes, full tearout", "Yes, partial", "No demolition"]
  text: "What is the subfloor condition?", options: ["Good", "Minor cracks", "Major damage", "Missing sections"]
  text: "Indoor or outdoor?", options: ["Indoor", "Outdoor"]

BAD question examples (do NOT use):
  "Is the existing subfloor in good condition or does it need repairs? Yes/No" ← compound, confusing

Work type: ${work_type ?? 'general'}
Description: ${description}
Knowledge base context: ${kbContext || '(none)'}

Return ONLY JSON (no other text):
{
  "status": "ready" | "needs_clarification",
  "questions": [
    {
      "key": "short_snake_case_identifier",
      "text": "Short, clear question in ${lang}?",
      "options": ["Option 1", "Option 2", "Option 3"]
    }
  ]
}`,
    }], 300, 0.1);

    await logAudit({
      entityId: null, userId: user.id, userName: user.email,
      action: 'AI_TEMPLATE_ANALYZE', targetType: 'template', targetId: null,
      targetName: description.slice(0, 100),
      details: { work_type, phase: 'analyze', status: result.status, questions: result.questions?.length ?? 0, tokens_in: gpt._tokens.in, tokens_out: gpt._tokens.out, tokens_total: gpt._tokens.in + gpt._tokens.out },
    });

    return Response.json({ status: result.status ?? 'ready', questions: result.questions ?? [] });
  }

  // ── Phase 2: Generate — 3-level sequential pipeline ────────────────────────
  if (phase === 'generate') {
    // Level 1 — general structure (fast, no KB)
    const l1 = await level1_structure(description, work_type, answers, lang, hourlyHuf);

    // Level 2 — KB enrichment (grounded in professional documents)
    const l2 = await level2_kb_enrich(admin, l1.sections, description, work_type, answers, lang);

    // Level 3 — product cost matching (priced)
    const l3 = await level3_product_costs(admin, l2.sections);

    const totalEntries = SECTION_KEYS.reduce((s, k) => s + (l3.sections[k]?.length ?? 0), 0);

    await logAudit({
      entityId: null, userId: user.id, userName: user.email,
      action: 'AI_TEMPLATE_GENERATE', targetType: 'template', targetId: null,
      targetName: description.slice(0, 100),
      details: { work_type, phase: 'generate', total_entries: totalEntries, sources: l2.sources.length, tokens_in: gpt._tokens.in, tokens_out: gpt._tokens.out, tokens_total: gpt._tokens.in + gpt._tokens.out },
    });

    return Response.json({
      template_name: l2.template_name ?? l1.template_name ?? description,
      work_type:     work_type ?? 'altalanos',
      sections:      l3.sections,
      sources:       l2.sources,
    });
  }

  return Response.json({ error: 'Érvénytelen phase paraméter.' }, { status: 400 });
}
