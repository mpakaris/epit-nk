import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { globalRateLimit } from '@/lib/rateLimitGlobal';

const OPENAI_KEY = process.env.OPEN_AI_OCR_KEY;

async function embed(text) {
  const res = await fetch('https://api.openai.com/v1/embeddings', {
    method: 'POST',
    headers: { Authorization: `Bearer ${OPENAI_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'text-embedding-3-small', input: text, dimensions: 512 }),
  });
  const data = await res.json();
  return data.data[0].embedding;
}

async function gpt(messages, maxTokens = 1200, temperature = 0.15) {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${OPENAI_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'gpt-4o-mini', messages, max_tokens: maxTokens,
      temperature, response_format: { type: 'json_object' },
    }),
  });
  const data = await res.json();
  try { return JSON.parse(data.choices[0].message.content); } catch { return {}; }
}

async function searchKB(admin, queryEmbedding, matchCount = 10) {
  const { data } = await admin.rpc('knowledge_base_search', {
    query_embedding: queryEmbedding,
    match_count: Math.max(50, matchCount * 5),
    filter_source: null,
    filter_doc_type: null,
  });
  return (data || []).slice(0, matchCount);
}

async function searchProducts(admin, queryEmbedding, count = 4) {
  const { data } = await admin.rpc('pricing_vector_search', {
    query_embedding: queryEmbedding,
    match_count: count,
  });
  return data || [];
}

// Level 1 — Parse description into free-form sections + entries
async function level1_structure(description, lang = 'Hungarian') {
  const messages = [
    {
      role: 'system',
      content: `You are a construction cost estimator for Hungarian contractors.
Analyze the user's renovation/construction project description and extract cost sections with entries.

LANGUAGE: ALL section names and entry names MUST be written in ${lang}. No exceptions.

SECTION TYPES — choose what fits the description naturally:
- Rooms: bathroom, living room, kitchen, bedroom, toilet, hallway
- Areas: terrace, balcony, basement, facade, fence, garden
- Work types: electrical, plumbing, painting, tiling, drywall
Match the user's words — if they mention rooms, make room sections; if they mention work types, use those.

═══ MATERIAL RULES — CRITICAL ═══
The CLIENT buys the main finishing materials. Do NOT include in the quote:
✗ Tiles, floor panels, wall panels, parquet
✗ Paint cans, wallpaper, decorative plaster
✗ Doors, windows, cabinets, kitchen units
✗ Sanitary fixtures (toilet, basin, shower tray, bathtub)
✗ Radiators, boilers, electrical sockets/switches

The CONTRACTOR supplies ONLY installation consumables. Always include these per trade:
Tiling:    tile adhesive (ragasztó), grout (fugázó), tile spacers/crosses, primer; waterproofing membrane if wet room
Painting:  wall primer (alapozó), filler compound (glett), sandpaper, masking tape, plastic sheeting
Drywall:   metal C/U profiles, drywall screws, joint tape, joint compound, acoustic insulation if mentioned
Screed:    levelling compound (aljzatkiegyenlítő), primer, expansion tape
Plastering:render/plaster, primer, crack mesh tape
Plumbing:  fittings, pipe sealant, pipe clips, Teflon tape
Click floor: underlayment, threshold strips, expansion spacers

Use specific product names, not generic "material". Each entry should name the exact consumable.

LABOUR RULES:
- Pair every material entry with a labour entry in the SAME section
- Break labour into distinct phases: demolition, prep/priming, main application, finishing
- Hourly rate: ~6500 HUF/hour skilled labour (8000 HUF for specialist trades)
- Wet rooms (bathroom, kitchen, terrace): add waterproofing labour + material
- If demolition is mentioned: add a demolition section
- If extensive work: add a cleanup/debris removal section at the end
- FORBIDDEN: tools, machines, equipment, scaffolding rental

ENTRY FIELDS:
- name: specific product or task name in ${lang}
- entry_type: "labour" | "material" | "other"
- unit: "m²" | "fm" | "db" | "kg" | "l" | "h" | "m3" | "bag" | null
- qty_rate: typical quantity per unit (or null if unknown)
- suggested_price_huf: realistic HU market price per unit in HUF, or null if unsure

Return ONLY valid JSON: { "sections": [{ "name": string, "description": null, "entries": [{ "name": string, "entry_type": string, "unit": string|null, "qty_rate": number|null, "suggested_price_huf": number|null }] }] }`,
    },
    { role: 'user', content: `Project description:\n${description}` },
  ];
  return gpt(messages, 2800, 0.15);
}

// Level 2 — Enrich with knowledge base context
async function level2_kb_enrich(admin, l1Result, description, lang = 'Hungarian') {
  let embedding;
  try { embedding = await embed(description); } catch { return l1Result; }

  const chunks = await searchKB(admin, embedding, 10);
  if (!chunks.length) return l1Result;

  const kbContext = chunks.map(c => `[${c.source}]\n${c.content}`).join('\n\n---\n\n');

  const messages = [
    {
      role: 'system',
      content: `You are an expert in Hungarian construction practice.
Enrich this construction quote with knowledge base documents. LANGUAGE: entry names in ${lang}.

YOUR ONLY PERMITTED ACTIONS:
1. Update qty_rate on existing entries if documents give better quantities
2. Update suggested_price_huf if documents give better prices
3. ADD missing material entries that documents show are required (always with paired labour)
4. ADD missing labour entries for existing materials with no pair
5. Correct entry names to proper technical terminology

STRICTLY FORBIDDEN:
- Moving entries to a different section
- Removing any existing entry
- Adding tools, machines, or equipment
- Changing entry_type of existing entries

KNOWLEDGE BASE:
${kbContext}

Return the full enriched JSON in exactly the same format as input.`,
    },
    { role: 'user', content: JSON.stringify(l1Result) },
  ];

  const enriched = await gpt(messages, 2200, 0.1);
  return enriched?.sections?.length ? enriched : l1Result;
}

// Level 3 — Match materials to pricing products
async function level3_product_costs(admin, l2Result) {
  const materialEntries = [];
  (l2Result.sections || []).forEach((sec, si) => {
    (sec.entries || []).forEach((e, ei) => {
      if (e.entry_type === 'material') materialEntries.push({ si, ei, name: e.name });
    });
  });

  if (!materialEntries.length) return l2Result;

  const updated = JSON.parse(JSON.stringify(l2Result));

  await Promise.allSettled(materialEntries.map(async ({ si, ei, name }) => {
    let embedding;
    try { embedding = await embed(name); } catch { return; }

    const products = await searchProducts(admin, embedding, 4);
    if (!products.length) return;

    const matchMessages = [
      {
        role: 'system',
        content: `Match a construction material entry to a product. Return JSON only.
If a product clearly matches the material name and type, return { "match": true, "product_id": "UUID", "product_name": "string", "unit_price": number }.
If no good match, return { "match": false }.`,
      },
      {
        role: 'user',
        content: `Material: "${name}"\nProducts:\n${products.map(p => `ID: ${p.id}, Name: ${p.name}, Price: ${p.price_huf} HUF/${p.unit || 'db'}`).join('\n')}`,
      },
    ];

    try {
      const match = await gpt(matchMessages, 200, 0.05);
      if (match?.match && match.product_id) {
        const entry = updated.sections[si].entries[ei];
        entry.pricing_product_id = match.product_id;
        entry.pricing_product_name = match.product_name || null;
        if (match.unit_price && !entry.suggested_price_huf) {
          entry.suggested_price_huf = match.unit_price;
        }
      }
    } catch { /* non-fatal */ }
  }));

  return updated;
}

export async function POST(request) {
  const { allowed } = await globalRateLimit(`ai-quote-generate:anon`, { limit: 20, windowSec: 3600 });
  if (!allowed) return Response.json({ error: 'Túl sok kérés. Kérjük, próbáld újra később.' }, { status: 429 });

  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const admin = createAdminClient();
  const { data: profile } = await admin
    .from('profiles')
    .select('id, role, display_name, offer_validity_days, offer_terms_text, payment_deadline_days, payment_method, deposit_percent, warranty_months, locale')
    .eq('id', user.id)
    .single();
  if (!profile) return Response.json({ error: 'Forbidden' }, { status: 403 });

  // Per-user rate limit
  const { allowed: userAllowed } = await globalRateLimit(`ai-quote-generate:${user.id}`, { limit: 20, windowSec: 3600 });
  if (!userAllowed) return Response.json({ error: 'Túl sok kérés. Kérjük, próbáld újra később.' }, { status: 429 });

  let body;
  try { body = await request.json(); } catch {
    return Response.json({ error: 'Érvénytelen kérés' }, { status: 400 });
  }

  const { description, title, client_id, collective_id, tax_percent } = body;

  if (!description?.trim()) return Response.json({ error: 'Leírás kötelező' }, { status: 400 });
  if (!title?.trim()) return Response.json({ error: 'Cím kötelező' }, { status: 400 });

  if (!OPENAI_KEY) return Response.json({ error: 'AI not configured' }, { status: 500 });

  const locale = request.cookies.get('NEXT_LOCALE')?.value || 'hu';
  const lang = { hu: 'Hungarian', de: 'German', en: 'English' }[locale] ?? 'Hungarian';

  if (collective_id) {
    const { data: mem } = await admin
      .from('collective_members')
      .select('role, status')
      .eq('collective_id', collective_id)
      .eq('user_id', user.id)
      .maybeSingle();
    if (!mem || mem.status !== 'active') return Response.json({ error: 'Forbidden' }, { status: 403 });
  }

  // AI pipeline
  let structure;
  try {
    const l1 = await level1_structure(description.trim(), lang);
    if (!l1?.sections?.length) throw new Error('AI nem tudott szekciót generálni a leírásból');

    const l2 = await level2_kb_enrich(admin, l1, description.trim(), lang);
    structure = await level3_product_costs(admin, l2);
  } catch (err) {
    logAudit({
      entityId: collective_id || user.id, userId: user.id,
      userName: profile.display_name || user.email,
      action: 'quote.ai_generate_failed', targetType: 'quote',
      details: { error: err.message },
    });
    return Response.json({ error: 'Az AI generálás sikertelen. Kérjük, próbáld újra.' }, { status: 500 });
  }

  // Auto-generate offer number
  const year = new Date().getFullYear();
  const { count: quoteCount } = await admin
    .from('quotes')
    .select('*', { count: 'exact', head: true })
    .eq('owner_id', user.id)
    .gte('created_at', `${year}-01-01`)
    .lt('created_at', `${year + 1}-01-01`);
  const offerNumber = `${year}/${String((quoteCount || 0) + 1).padStart(3, '0')}`;

  const validityDays = profile.offer_validity_days ?? 30;
  const validUntil = new Date(Date.now() + validityDays * 86400000).toISOString().split('T')[0];

  // Create quote
  const { data: quote, error: quoteError } = await admin.from('quotes').insert([{
    owner_id:              user.id,
    collective_id:         collective_id || null,
    title:                 title.trim(),
    status:                'draft',
    client_id:             client_id || null,
    created_by:            user.id,
    tax_percent:           Number(tax_percent) || 27,
    offer_number:          offerNumber,
    valid_until:           validUntil,
    offer_terms_text:      profile.offer_terms_text || null,
    payment_deadline_days: profile.payment_deadline_days ?? 8,
    payment_method:        profile.payment_method || null,
    deposit_percent:       profile.deposit_percent ?? 0,
    warranty_months:       profile.warranty_months ?? 0,
  }]).select('id').single();

  if (quoteError) return Response.json({ error: quoteError.message }, { status: 500 });

  // Prepend fixed general section (same as blank quote creation)
  const GENERAL = {
    hu: { name: 'Általános tételek és költségek', entries: [
      { name: 'Kiszállás',                       entry_type: 'transport', unit: 'db', qty_rate: 1, suggested_price_huf: 8000 },
      { name: 'Felvonulás, terület-előkészítés', entry_type: 'labour',    unit: 'h',  qty_rate: 2, suggested_price_huf: 6500 },
      { name: 'Anyagszállítás',                  entry_type: 'transport', unit: 'db', qty_rate: 1, suggested_price_huf: 15000 },
    ]},
    de: { name: 'Allgemeine Posten & Kosten', entries: [
      { name: 'Anfahrt',                              entry_type: 'transport', unit: 'Stk.', qty_rate: 1, suggested_price_huf: 8000 },
      { name: 'Baustelleneinrichtung, Vorbereitung',  entry_type: 'labour',    unit: 'h',    qty_rate: 2, suggested_price_huf: 6500 },
      { name: 'Materiallieferung',                    entry_type: 'transport', unit: 'Stk.', qty_rate: 1, suggested_price_huf: 15000 },
    ]},
    en: { name: 'General Items & Costs', entries: [
      { name: 'Travel / Site visit',      entry_type: 'transport', unit: 'pcs', qty_rate: 1, suggested_price_huf: 8000 },
      { name: 'Site setup & preparation', entry_type: 'labour',    unit: 'h',   qty_rate: 2, suggested_price_huf: 6500 },
      { name: 'Material delivery',        entry_type: 'transport', unit: 'pcs', qty_rate: 1, suggested_price_huf: 15000 },
    ]},
  };
  const generalSection = GENERAL[locale] || GENERAL.hu;
  const sections = [generalSection, ...(structure.sections || [])];
  let totalEntries = 0;

  for (let i = 0; i < sections.length; i++) {
    const sec = sections[i];
    const { data: section, error: secError } = await admin.from('quote_sections').insert([{
      quote_id:        quote.id,
      name:            sec.name?.trim() || `Szekció ${i + 1}`,
      description:     sec.description || null,
      sort_order:      i,
      created_by:      user.id,
      created_by_name: profile.display_name || null,
    }]).select('id').single();

    if (secError) continue;

    for (const entry of (sec.entries || [])) {
      const qty       = entry.qty_rate != null ? Number(entry.qty_rate) : null;
      const unitPrice = entry.suggested_price_huf != null ? Math.round(Number(entry.suggested_price_huf)) : null;

      let amount = 1;
      if (qty != null && unitPrice != null) amount = Math.max(1, Math.round(qty * unitPrice));
      else if (unitPrice != null)           amount = Math.max(1, unitPrice);

      const validTypes = ['material', 'labour', 'other', 'transport', 'equipment'];
      await admin.from('quote_entries').insert([{
        quote_id:             quote.id,
        section_id:           section.id,
        user_id:              user.id,
        work_description:     entry.name?.trim() || 'Tétel',
        entry_type:           validTypes.includes(entry.entry_type) ? entry.entry_type : 'other',
        quantity:             qty,
        unit:                 entry.unit || null,
        unit_price:           unitPrice,
        amount_huf:           amount,
        pricing_product_id:   entry.pricing_product_id || null,
        pricing_product_name: entry.pricing_product_name || null,
        created_by_name:      profile.display_name || null,
      }]);
      totalEntries++;
    }
  }

  logAudit({
    entityId:   collective_id || user.id,
    userId:     user.id,
    userName:   profile.display_name || user.email,
    action:     'quote.ai_created',
    targetType: 'quote',
    targetId:   quote.id,
    targetName: title.trim(),
    details:    { section_count: sections.length, entry_count: totalEntries },
  });

  return Response.json({ quoteId: quote.id }, { status: 201 });
}
