import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { openaiChat, openaiEmbed } from '@/lib/aiService';
import { checkSurveyAccess } from '@/lib/surveyAccess';
import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { fetchMaterialPrices, fetchLabourRates } from '@/lib/surveyPricing';

const MODEL = 'gpt-4o';

// Construction phase order — matches template_entries.section values
const PHASES = [
  { key: 'bontas',           label: 'Bontás / eltávolítás' },
  { key: 'terulet_elokezes', label: 'Területvédelem / logisztika' },
  { key: 'aljzat_elokezes',  label: 'Aljzat / felület előkészítés' },
  { key: 'fo_munka',         label: 'Főmunka' },
  { key: 'befejezas',        label: 'Befejezés / szerelvények' },
  { key: 'takaritas',        label: 'Takarítás / hulladékszállítás' },
];

// ── Shared trade helpers ──────────────────────────────────────────────────────

// Map trade keywords → trade slug. Order matters: more specific first.
const TRADE_KEYWORDS = [
  [/parketta|csiszol|lakkoz|olajoz/,                                 'parkettás'],
  [/csempe|burkolat|padló|járólap|laminált|vinyl|spc|mozaik/,        'burkoló'],
  [/fürd|zuhan|kád|mosdó|wc|csap|szifo|csatorna|vízvezeték|lefolyó/, 'vízszerelő'],
  [/fűtés|kazán|radiátor|bojler|hőmérséklet|termosztat/,             'fűtésszerelő'],
  [/festés|glett|vakolat|meszel|alapoz/,                             'festő'],
  [/gipszkarton|álmennyezet|rigips/,                                  'gipszkartonos'],
  [/kőműves|beton|falazás|téglá|vasbeton|aljzat/,                    'kőműves'],
  [/villany|elektromos|konnekt|kapcsoló|elosztó|biztosít|vezeték/,   'villanyszerelő'],
  [/gáz|gázvezeték|gázkazán/,                                         'gázszerelő'],
  [/ács|tetőszer|szarufá|deszká|gerendá/,                            'ács'],
];

function detectTrade(text) {
  const t = (text || '').toLowerCase();
  for (const [re, trade] of TRADE_KEYWORDS) {
    if (re.test(t)) return trade;
  }
  return null;
}

// ── Context helpers ───────────────────────────────────────────────────────────

async function fetchExistingItems(admin, surveyId, entryId) {
  const { data } = await admin.from('survey_entry_items')
    .select('description, entry_type, sort_order')
    .eq('survey_id', surveyId)
    .eq('entry_id', entryId)
    .eq('is_confirmed', true)
    .order('sort_order');
  return data || [];
}

function formatQuoteMatches(matches, label) {
  return matches
    .map(q => {
      const body = q.content
        .replace(/^#.*\n[\s\S]*?---\n\n/, '')
        .replace(/Az árak.*$/m, '')
        .replace(/Tisztelettel.*$/ms, '')
        .trim()
        .slice(0, 600);
      return `${label}: "${q.file_name.replace(/_/g, ' ')}"\n${body}`;
    })
    .join('\n\n---\n\n');
}

async function fetchPastQuoteContext(admin, userId, queryText) {
  try {
    const { count } = await admin.from('uploaded_quotes')
      .select('id', { count: 'exact', head: true })
      .eq('owner_id', userId);

    const { embedding } = await openaiEmbed({
      text: queryText,
      callType: 'survey_generate_items_context',
      userId,
    });

    if (count) {
      // User has their own quotes — use personal search (highest priority)
      const { data: matches } = await admin.rpc('uploaded_quotes_personal_search', {
        p_owner_id: userId,
        query_embedding: embedding,
        match_count: 3,
      });
      if (matches?.length) return formatQuoteMatches(matches, 'Saját korábbi ajánlatod');
    }

    // No personal quotes — fall back to platform quotes from same trade
    const trade = detectTrade(queryText);
    if (!trade) return '';

    const { data: matches } = await admin.rpc('uploaded_quotes_trade_search', {
      p_trade: trade,
      query_embedding: embedding,
      match_count: 2,
      exclude_owner: userId,
    });
    if (!matches?.length) return '';
    return formatQuoteMatches(matches, `Iparági példa (${trade})`);
  } catch {
    return '';
  }
}

async function fetchTemplateContext(admin, entryName, entryDescription) {
  try {
    const combined = ((entryName || '') + ' ' + (entryDescription || '')).toLowerCase();

    const trades = [...new Set(
      TRADE_KEYWORDS.flatMap(([re, trade]) => re.test(combined) ? [trade] : [])
    )];

    let queryBuilder = admin.from('templates').select('id, name, trade').eq('is_platform', true).limit(4);

    if (trades.length > 0) {
      queryBuilder = queryBuilder.in('trade', trades);
    } else {
      const words = combined.split(/[\s,–\-\/]+/).filter(w => w.length > 3);
      if (!words.length) return '';
      let found = null;
      for (const word of words.slice(0, 4)) {
        const { data } = await admin.from('templates')
          .select('id, name, trade').eq('is_platform', true)
          .ilike('name', `%${word}%`).limit(3);
        if (data?.length) { found = data; break; }
      }
      if (!found?.length) return '';
      queryBuilder = { _preloaded: found };
    }

    const templates = queryBuilder._preloaded
      ?? (await queryBuilder).data;
    if (!templates?.length) return '';

    // Fetch ALL sections so the AI sees the full construction workflow
    const templateIds = templates.map(t => t.id);
    const { data: entries } = await admin.from('template_entries')
      .select('name, entry_type, unit, section')
      .in('template_id', templateIds)
      .order('sort_order');

    if (!entries?.length) return '';

    // Group entries by phase in construction order
    const byPhase = {};
    for (const e of entries) {
      if (!byPhase[e.section]) byPhase[e.section] = [];
      byPhase[e.section].push(e);
    }

    const lines = [];
    for (const { key, label } of PHASES) {
      const phaseItems = byPhase[key];
      if (!phaseItems?.length) continue;
      lines.push(`  [${label}]`);
      for (const e of phaseItems) {
        lines.push(`  - ${e.name} (${e.entry_type}${e.unit ? ', ' + e.unit : ''})`);
      }
    }

    const tplNames = templates.map(t => t.name).join(' / ');
    return `Iparági sablon munkamenete (${tplNames}):\n${lines.join('\n')}`;
  } catch {
    return '';
  }
}

// ── Route ─────────────────────────────────────────────────────────────────────

export async function POST(request, { params }) {
  const { id: surveyId, entryId } = await params;

  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });
  const { allowed: rlAllowed } = await globalRateLimit(`ai-call:${user.id}`, { limit: 30, windowSec: 3600 });
  if (!rlAllowed) return Response.json({ error: 'Túl sok kérés. Kérjük, próbáld újra később.' }, { status: 429 });

  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles').select('role').eq('id', user.id).single();
  if (!profile) return Response.json({ error: 'Forbidden' }, { status: 403 });

  const { data: survey } = await admin.from('surveys')
    .select('owner_id, collective_id, shared_with, created_by, is_read_only')
    .eq('id', surveyId).is('deleted_at', null).single();
  if (!survey) return Response.json({ error: 'Not found' }, { status: 404 });

  if (profile.role !== 'superadmin') {
    const access = await checkSurveyAccess(admin, survey, user.id, surveyId);
    if (!access.allowed) return Response.json({ error: 'Forbidden' }, { status: 403 });
  }
  if (profile.role !== 'superadmin' && survey.is_read_only)
    return Response.json({ error: 'Ez a dokumentum csak olvasható.', read_only: true }, { status: 403 });

  const { data: entry } = await admin.from('survey_entries')
    .select('id, name, description, width_m, length_m, height_m, size_m2, window_count, door_count')
    .eq('id', entryId).eq('survey_id', surveyId).single();
  if (!entry) return Response.json({ error: 'Helyiség nem található' }, { status: 404 });

  // ── Gather context in parallel ────────────────────────────────────────────────
  const queryText = [entry.name, entry.description].filter(Boolean).join(' — ');

  const [existingItems, pastQuoteContext, templateContext] = await Promise.all([
    fetchExistingItems(admin, surveyId, entryId),
    fetchPastQuoteContext(admin, user.id, queryText),
    fetchTemplateContext(admin, entry.name, entry.description),
  ]);

  // ── Dimensions (with assumption-based fallbacks) ──────────────────────────────
  const w = entry.width_m, l = entry.length_m, h = entry.height_m;
  const area = entry.size_m2 ?? (w && l ? w * l : null);

  // If only area is known, assume square room to derive side length
  const side   = area ? Math.sqrt(area) : null;
  const effW   = w || (l && area ? area / l : side);
  const effL   = l || (w && area ? area / w : side);
  const effH   = h || 3.0; // standard ceiling height assumption when not specified
  const perim  = effW && effL ? 2 * (effW + effL) : null;
  const wallM2 = perim
    ? Math.max(0, perim * effH - (entry.window_count || 0) * 1.5 - (entry.door_count || 0) * 2.0)
    : null;
  const assumed = !h || (!w && !l && area); // track whether we used assumptions

  const dimParts = [];
  if (w && l)   dimParts.push(`${w}×${l} m`);
  if (area)     dimParts.push(`${area.toFixed(1)} m² alapterület`);
  if (h)        dimParts.push(`${h} m belmagasság`);
  else          dimParts.push(`${effH} m belmagasság (feltételezett)`);
  if (wallM2 != null) dimParts.push(`~${wallM2.toFixed(1)} m² falfelület${assumed ? ' (feltételezett)' : ''}`);
  if (entry.window_count) dimParts.push(`${entry.window_count} ablak`);
  if (entry.door_count)   dimParts.push(`${entry.door_count} ajtó`);

  // ── Build prompt ──────────────────────────────────────────────────────────────
  const systemPrompt = `Te egy tapasztalt magyar építőipari vállalkozó vagy. Komplex munkákat tervezel meg. Csak JSON-t adsz vissza, semmi mást.

MUNKATERV GONDOLKODÁSMÓD:
Egy helyiség munkája sosem egyetlen tétel — mindig teljes munkafolyamat. Ha a vállalkozó azt mondja "csempézés + vízszerelés szükséges", az valójában ezt jelenti:
  1. Bontás: régi csempe eltávolítása, régi csövek/szerelvények kibontása
  2. Vízszerelési előkészítés: új csövek bekötése, tömlők elhelyezése
  3. Faljavítás: falak javítása a csövezés után
  4. Aljzat előkészítés: vízszigetelés, aljzategyengetés
  5. Főmunka – csempézés: padló + fal csempézés, fugázás
  6. Befejezés: szerelvények felszerelése (mosdó, WC, csap, zuhany)
  7. Takarítás: törmelék elszállítása, helyszíntakarítás

Mindig gondolj végig a TELJES munkamenetet az első csavartól az átadásig.`;

  const existingBlock = existingItems.length
    ? `Már meglévő tételek (NE duplikáld ezeket):\n${existingItems.map(i => `- ${i.description} (${i.entry_type})`).join('\n')}`
    : '';

  const contextBlock = [
    existingBlock,
    pastQuoteContext ? `A vállalkozó hasonló múltbeli ajánlataiból:\n${pastQuoteContext}` : '',
    templateContext  ? `${templateContext}` : '',
  ].filter(Boolean).join('\n\n');

  // Available dimensions for local quantity computation
  const ceilingArea = area; // ceiling ≈ floor plan
  const paintArea   = wallM2 != null && area != null ? wallM2 + area : (wallM2 ?? area ?? null); // walls + ceiling
  const totalArea   = area != null && wallM2 != null ? area + wallM2 : (area ?? wallM2 ?? null); // floor + walls (tiles)
  const dims = {
    floor_area:   area,
    wall_area:    wallM2,
    ceiling_area: ceilingArea,
    paint_area:   paintArea,   // walls + ceiling — use for all painting work
    total_area:   totalArea,   // floor + walls  — use for full tile (floor to ceiling)
  };

  const userPrompt = `Helyiség: ${entry.name}${dimParts.length ? ` (${dimParts.join(', ')})` : ''}
Feladat leírása: "${entry.description || '(nincs leírás — a helyiség nevéből következtess)'}"
${contextBlock ? `\n${contextBlock}\n` : ''}
FELADATOD: Adj vissza egy TELJES, RENDEZETT munkatervet ehhez a helyiséghez.

Szabályok:
1. Gondold végig az összes munkafázist a bontástól a takarításig.
2. Ha a feladat leírás két szakmát említ (pl. csempézés + vízszerelés), mindkettő ÖSSZES fázisát add hozzá.
3. Ne duplikáld a már meglévő tételeket.
4. Max 15 tétel összesen.
5. Az "explicit" mező: true = a felhasználó KÖZVETLENÜL említette, false = ebből következik/hiányzik.

MENNYISÉG — az app számítja ki, te csak add meg a basis-t és a rate-t:
- basis = melyik méretet kell használni:
    "floor_area"   = padló m²       (${area      != null ? area.toFixed(1)      + ' m²' : 'ismeretlen'})
    "wall_area"    = falfelület m²  (${wallM2    != null ? wallM2.toFixed(1)    + ' m²' : 'ismeretlen'})
    "ceiling_area" = mennyezet m²   (${ceilingArea != null ? ceilingArea.toFixed(1) + ' m²' : 'ismeretlen'})
    "paint_area"   = fal + mennyezet (${paintArea != null ? paintArea.toFixed(1) + ' m²' : 'ismeretlen'}) ← FESTÉSHEZ
    "total_area"   = padló + fal    (${totalArea != null ? totalArea.toFixed(1) + ' m²' : 'ismeretlen'}) ← CSEMPÉZÉSHEZ
    "fixed"        = nincs felületalap, a rate maga a mennyiség
- rate = szorzó (hány egység / m²) VAGY fix mennyiség ha basis="fixed"

ANYAGMENNYISÉG TÁBLÁZAT (tudásbázis alapján, std 30×60 csempe feltételezve):

[BURKOLÁS — MAPEI adatok]
  Csempe / járólap padlóra (+10% veszteség)       → basis: floor_area,  rate: 1.1,  unit: m²
  Csempe falra / padlótól mennyezetig (+10%)       → basis: total_area,  rate: 1.1,  unit: m²
  Csemperagasztó (30×60, 6/10-es simító)           → basis: total_area,  rate: 5.0,  unit: kg
  Fugázóanyag (30×60, 2mm hézag — Keracolor)       → basis: total_area,  rate: 0.2,  unit: kg
  Vízszigetelő anyag (Mapelastic, 2 réteg+háló)   → basis: floor_area,  rate: 2.4,  unit: kg  ← csak padló+nedves zóna!
  Aljzatkiegyenlítő (3mm réteg)                   → basis: floor_area,  rate: 4.5,  unit: kg

[FESTÉS — Bekament/FestékBázis KB adatok]
  Falfesték — frissítés (2 réteg, 3–4 m²/l)       → basis: paint_area,  rate: 0.3,  unit: l
  Falfesték — teljes / rossz állapot (3 réteg)     → basis: paint_area,  rate: 0.45, unit: l
  Alapozó (0,12–0,20 l/m²)                         → basis: paint_area,  rate: 0.15, unit: l
  Glett (simítás, 1–2 vékony réteg)                → basis: paint_area,  rate: 0.5,  unit: kg
  Glett (teljes elsimítás, rossz felület, 3 réteg) → basis: paint_area,  rate: 2.0,  unit: kg
  Festési munkadíj — frissítés                     → basis: paint_area,  rate: 1.0,  unit: m²
  Festési munkadíj — teljes / 2 réteg              → basis: paint_area,  rate: 2.0,  unit: m²

[VAKOLÁS — Mapei/Baumit KB adatok]
  Gipsz vakolat (1,5cm réteg, 1,5–1,6 kg/m²/mm)  → basis: wall_area,   rate: 22.0, unit: kg
  Vakolási munkadíj                                → basis: wall_area,   rate: 1.0,  unit: m²

[GIPSZKARTON — Knauf rendszer]
  Gipszkarton lap (+10% veszteség)                 → basis: wall_area,   rate: 1.1,  unit: m²
  Gipszkarton fugázó glett (csatlakozások+felület) → basis: wall_area,   rate: 0.8,  unit: kg
  Gipszkarton munkadíj (kiépítés)                  → basis: wall_area,   rate: 1.0,  unit: m²

[PARKETTA / LAMINÁLT — Mapei KB]
  Parketta / laminált lap (+10%)                   → basis: floor_area,  rate: 1.1,  unit: m²
  Parketta ragasztó (500–700 g/m²)                 → basis: floor_area,  rate: 0.6,  unit: kg
  Alátét lemez (laminált alá)                      → basis: floor_area,  rate: 1.1,  unit: m²
  Parketta fektetési munkadíj                      → basis: floor_area,  rate: 1.0,  unit: m²

[VÍZSZERELÉS / FŰTÉS — becsült értékek]
  Csőcsere / vízszerelési munkadíj                 → basis: fixed, rate: 6,   unit: h  (fürdőszoba teljes)
  Csap / szelep csere                              → basis: fixed, rate: 1,   unit: h
  WC + mosdó + csaptelep + zuhany beépítés        → basis: fixed, rate: 8,   unit: h
  Radiátor csere (1 db)                            → basis: fixed, rate: 2,   unit: h
  Bojler / kazán csere                             → basis: fixed, rate: 4,   unit: h
  Ajtó / ablak beépítés                            → basis: fixed, rate: 3,   unit: h

[ÁLTALÁNOS]
  Bontási munkadíj (csempe, vakolat, gipszkarton) → basis: total_area,  rate: 1.0,  unit: m²
  Hulladék elszállítás                             → basis: fixed, rate: 1,   unit: nap
  Takarítás                                        → basis: fixed, rate: 1,   unit: h

entry_type szabályok:
- "material" = anyag → unit: "m²", "kg", "l", "db", "zsák", "m"
- "equipment" = gépbérlés → unit: "nap"
- "transport" = szállítás → unit: "nap" vagy "db"

MUNKADÍJ (labour) — MELYIK SZAKMÁNÁL m² és melyiknél h/db:

  m²-es munkadíj (basis: wall_area / floor_area / paint_area / total_area; unit: "m²"):
    festés, alapozás, glettelés/simítás, vakolás,
    csempézés (fal), burkolás/járólapozás (padló), fugázás,
    gipszkarton kiépítés, szigetelés (homlokzat, padló),
    parketta/laminált/vinyl/SPC fektetés,
    parkettacsiszolás, lakkozás, olajozás,
    bontási munkadíj (csempe, vakolat, gipszkarton eltávolítása)

  Darabos/óradíjas munkadíj (basis: "fixed"; unit: "h" vagy "db"):
    vízszerelés (csőcsere, bekötés, lefolyó),
    villanyszerelés (konnektorok, kapcsolók, elosztó — db),
    fűtésszerelés (radiátor, kazán, bojler — db vagy h),
    ajtó/ablak beépítés (db),
    WC/mosdó/csaptelep/zuhanykabin beépítés (együtt: h)

Válasz KIZÁRÓLAG ebben a JSON formátumban:
{
  "work_program": [
    {
      "phase": "bontas|elokezes|fo_munka|befejezas|takaritas",
      "description": "string",
      "entry_type": "material|labour|equipment|transport|other",
      "unit": "string",
      "basis": "floor_area|wall_area|total_area|fixed",
      "rate": number,
      "explicit": true|false
    }
  ]
}`;

  let aiData;
  try {
    const { content } = await openaiChat({
      messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userPrompt }],
      model: MODEL, temperature: 0.3, maxTokens: 2000,
      callType: 'generate_items', userId: user.id,
      entityType: 'survey', entityId: surveyId,
    });
    aiData = JSON.parse(content);
  } catch (e) {
    if (e instanceof SyntaxError) return Response.json({ error: 'AI válasz feldolgozási hiba (JSON)' }, { status: 502 });
    return Response.json({ error: `AI hiba: ${e.message}` }, { status: 502 });
  }

  const workProgram = (aiData.work_program || []).slice(0, 15);
  const validTypes  = new Set(['material', 'labour', 'equipment', 'transport', 'other']);

  // Compute quantity locally from basis + rate — never trust AI arithmetic
  function computeQty(basis, rate) {
    if (rate == null) return 1;
    const r = Number(rate);
    if (!isFinite(r) || r <= 0) return 1;
    if (basis === 'fixed') return Math.round(r * 10) / 10;
    const dim = dims[basis];
    if (dim == null) return Math.round(r * 10) / 10;
    return Math.round(dim * r * 10) / 10;
  }

  // Best-effort price lookups — material from pricing_products, labour from labour_rates
  let materialLookups = {};
  let labourLookups   = {};
  try {
    [materialLookups, labourLookups] = await Promise.all([
      fetchMaterialPrices(admin, workProgram),
      fetchLabourRates(admin, workProgram),
    ]);
  } catch {}

  // Start sort_order after existing items so confirmed items stay at top
  const existingMaxSort = existingItems.length
    ? Math.max(...existingItems.map(i => i.sort_order ?? 0))
    : -1;

  const toInsert = workProgram.map((item, idx) => {
    const qty        = computeQty(item.basis, item.rate);
    const entryType  = validTypes.has(item.entry_type) ? item.entry_type : 'other';
    const isMaterial = entryType === 'material';
    const lookup     = isMaterial ? (materialLookups[idx] ?? null) : (labourLookups[idx] ?? null);
    return {
      survey_id:                 surveyId,
      entry_id:                  entryId,
      owner_id:                  user.id,
      created_by:                user.id,
      description:               (item.description || '').trim(),
      quantity:                  qty,
      unit:                      item.unit || null,
      entry_type:                entryType,
      source:                    item.explicit ? 'user_note' : 'ai_suggestion',
      is_confirmed:              item.explicit === true,
      sort_order:                existingMaxSort + 1 + idx,
      suggested_unit_price_huf:  lookup ? Math.round(lookup.unitPrice)      : null,
      suggested_price_huf:       lookup ? Math.round(qty * lookup.unitPrice) : null,
      is_price_estimated:        lookup !== null,
      pricing_product_id:        isMaterial ? (lookup?.productId        ?? null) : null,
      pricing_product_name:      isMaterial ? (lookup?.productName      ?? null) : null,
      pricing_product_url:       isMaterial ? (lookup?.productUrl       ?? null) : null,
      pricing_product_image_url: isMaterial ? (lookup?.productImageUrl  ?? null) : null,
    };
  }).filter(i => i.description);

  const { data: inserted, error: insertErr } = await admin.from('survey_entry_items').insert(toInsert).select();
  if (insertErr) return Response.json({ error: insertErr.message }, { status: 500 });

  const confirmed  = (inserted || []).filter(i => i.is_confirmed);
  const pending    = (inserted || []).filter(i => !i.is_confirmed);

  return Response.json({ items: inserted, confirmed, pending });
}
