import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { openaiChat, openaiEmbed } from '@/lib/aiService';
import { logAudit } from '@/lib/audit';
import { checkSurveyAccess } from '@/lib/surveyAccess';
import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { fetchMaterialPrices, fetchLabourRates, fetchKBContext } from '@/lib/surveyPricing';

// ── Context helpers ───────────────────────────────────────────────────────────

async function fetchUserTemplateContext(admin, userId) {
  try {
    const { data: templates } = await admin.from('templates')
      .select('id, name, trade')
      .eq('owner_id', userId)
      .order('created_at', { ascending: false })
      .limit(8);
    if (!templates?.length) return '';

    const templateIds = templates.map(t => t.id);
    const { data: entries } = await admin.from('template_entries')
      .select('template_id, name, entry_type, section')
      .in('template_id', templateIds)
      .in('section', ['fo_munka', 'aljzat_elokezes'])
      .order('sort_order');

    if (!entries?.length) return '';

    const byTemplate = {};
    for (const e of entries) {
      if (!byTemplate[e.template_id]) byTemplate[e.template_id] = [];
      byTemplate[e.template_id].push(e.name);
    }

    return templates
      .filter(t => byTemplate[t.id]?.length)
      .map(t => `Sablon: "${t.name}" → ${byTemplate[t.id].slice(0, 6).join(', ')}`)
      .join('\n');
  } catch {
    return '';
  }
}

// Shared trade-keyword map (keep in sync with generate-items)
const TRADE_KEYWORDS = [
  [/parketta|csiszol|lakkoz|olajoz/,                                'parkettás'],
  [/csempe|burkolat|padló|járólap|laminált|vinyl|spc|mozaik/,       'burkoló'],
  [/fürd|zuhan|kád|mosdó|wc|csap|szifo|csatorna|vízvezeték|lefolyó/,'vízszerelő'],
  [/fűtés|kazán|radiátor|bojler|hőmérséklet|termosztat/,            'fűtésszerelő'],
  [/festés|glett|vakolat|meszel|alapoz/,                            'festő'],
  [/gipszkarton|álmennyezet|rigips/,                                 'gipszkartonos'],
  [/kőműves|beton|falazás|téglá|vasbeton|aljzat/,                   'kőműves'],
  [/villany|elektromos|konnekt|kapcsoló|elosztó|biztosít|vezeték/,  'villanyszerelő'],
  [/gáz|gázvezeték|gázkazán/,                                        'gázszerelő'],
  [/ács|tetőszer|szarufá|deszká|gerendá/,                           'ács'],
];

async function fetchPlatformTemplateContext(admin, combinedText) {
  try {
    const text = combinedText.toLowerCase();
    const trades = [...new Set(
      TRADE_KEYWORDS.flatMap(([re, trade]) => re.test(text) ? [trade] : [])
    )];

    if (!trades.length) return '';

    const { data: templates } = await admin.from('templates')
      .select('id, name, trade')
      .eq('is_platform', true)
      .in('trade', trades)
      .limit(5);
    if (!templates?.length) return '';

    const templateIds = templates.map(t => t.id);
    const { data: entries } = await admin.from('template_entries')
      .select('template_id, name, entry_type, section')
      .in('template_id', templateIds)
      .order('sort_order');

    if (!entries?.length) return '';

    // Group by template, then by phase in construction order
    const PHASE_ORDER = ['bontas', 'terulet_elokezes', 'aljzat_elokezes', 'fo_munka', 'befejezas', 'takaritas'];
    const PHASE_LABELS = {
      bontas: 'Bontás', terulet_elokezes: 'Területvédelem',
      aljzat_elokezes: 'Aljzat előkészítés', fo_munka: 'Főmunka',
      befejezas: 'Befejezés', takaritas: 'Takarítás',
    };

    const byTemplate = {};
    for (const e of entries) {
      if (!byTemplate[e.template_id]) byTemplate[e.template_id] = {};
      if (!byTemplate[e.template_id][e.section]) byTemplate[e.template_id][e.section] = [];
      byTemplate[e.template_id][e.section].push(e.name);
    }

    return templates
      .filter(t => byTemplate[t.id])
      .map(t => {
        const phases = PHASE_ORDER
          .filter(p => byTemplate[t.id][p]?.length)
          .map(p => `  [${PHASE_LABELS[p]}]: ${byTemplate[t.id][p].join(', ')}`);
        return `Sablon: "${t.name}" (${t.trade})\n${phases.join('\n')}`;
      })
      .join('\n\n');
  } catch {
    return '';
  }
}

function formatQuoteMatches(matches, label, maxChars = 500) {
  return matches
    .map(q => {
      const body = q.content
        .replace(/^#.*\n[\s\S]*?---\n\n/, '')
        .replace(/Az árak.*$/m, '')
        .replace(/Tisztelettel.*$/ms, '')
        .trim()
        .slice(0, maxChars);
      return `${label}: "${q.file_name.replace(/_/g, ' ')}"\n${body}`;
    })
    .join('\n\n---\n\n');
}

async function fetchPastQuoteContext(admin, userId, combinedText) {
  try {
    const { count } = await admin.from('uploaded_quotes')
      .select('id', { count: 'exact', head: true })
      .eq('owner_id', userId);

    const { embedding } = await openaiEmbed({
      text: combinedText.slice(0, 500),
      callType: 'survey_generate_voice_context',
      userId,
    });

    if (count) {
      // User has own quotes — use personal search
      const { data: matches } = await admin.rpc('uploaded_quotes_personal_search', {
        p_owner_id: userId,
        query_embedding: embedding,
        match_count: 2,
      });
      if (matches?.length) return formatQuoteMatches(matches, 'Saját korábbi ajánlatod');
    }

    // No personal quotes — fall back to platform quotes filtered by detected trade
    const trade = TRADE_KEYWORDS.reduce((found, [re, t]) => found || (re.test(combinedText.toLowerCase()) ? t : null), null);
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

const MODEL = 'o3';

export async function POST(request, { params }) {
  const { id: surveyId } = await params;

  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const { allowed: rlAllowed } = await globalRateLimit(`ai-call:${user.id}`, { limit: 30, windowSec: 3600 });
  if (!rlAllowed) return Response.json({ error: 'Túl sok kérés. Kérjük, próbáld újra később.' }, { status: 429 });

  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles').select('id, role, display_name').eq('id', user.id).single();
  if (!profile) return Response.json({ error: 'Forbidden' }, { status: 403 });

  const { data: survey } = await admin
    .from('surveys')
    .select('owner_id, collective_id, shared_with, created_by, is_read_only, voice_notes')
    .eq('id', surveyId)
    .is('deleted_at', null)
    .single();
  if (!survey) return Response.json({ error: 'Not found' }, { status: 404 });

  if (profile.role !== 'superadmin') {
    const access = await checkSurveyAccess(admin, survey, user.id, surveyId);
    if (!access.allowed) return Response.json({ error: 'Forbidden' }, { status: 403 });
  }

  if (profile.role !== 'superadmin' && survey.is_read_only)
    return Response.json({ error: 'Ez a dokumentum csak olvasható.', read_only: true }, { status: 403 });

  const notes = (survey.voice_notes || []).filter(n => n.text?.trim());
  if (notes.length === 0) return Response.json({ entries_count: 0, items_count: 0 });

  const transcripts = notes.map((n, i) => `Recording ${i + 1}: "${n.text.trim()}"`).join('\n\n');
  const combinedText = notes.map(n => n.text.trim()).join(' ');

  // Detect trades from the full transcript
  const detectedTrades = [...new Set(
    TRADE_KEYWORDS.flatMap(([re, trade]) => re.test(combinedText.toLowerCase()) ? [trade] : [])
  )];
  const openaiKey = process.env.OPEN_AI_OCR_KEY;

  // Gather context in parallel (all gracefully fail to empty string)
  const [userTemplateCtx, platformTemplateCtx, pastQuoteCtx, kbCtx] = await Promise.all([
    fetchUserTemplateContext(admin, user.id),
    fetchPlatformTemplateContext(admin, combinedText),
    fetchPastQuoteContext(admin, user.id, combinedText),
    fetchKBContext(admin, openaiKey, detectedTrades, combinedText),
  ]);

  const contextBlock = [
    kbCtx              ? `MŰSZAKI TUDÁSBÁZIS (gyártói műszaki lapok):\n${kbCtx}` : '',
    userTemplateCtx    ? `A vállalkozó saját sablonjai:\n${userTemplateCtx}` : '',
    platformTemplateCtx ? `Iparági szabvány sablonok:\n${platformTemplateCtx}` : '',
    pastQuoteCtx        ? `Hasonló korábbi ajánlatok:\n${pastQuoteCtx}` : '',
  ].filter(Boolean).join('\n\n');

  const systemPrompt = `Te egy tapasztalt magyar építőipari vállalkozó vagy. Hangfelvételek alapján felméréstervet készítesz helyiségekre és munkaterületekre.
${contextBlock ? `\nKONTEXTUS — ezzel gazdagítsd a kimeneted:\n${contextBlock}\n` : ''}

KRITIKUS SZABÁLYOK:
1. Válaszolj UGYANAZON A NYELVEN, mint a hangfelvételek (ha magyar → magyar, ha angol → angol).
2. MINDEN bejegyzésnek (entry) NEM ÜRES "items" tömbje kell lennie.
3. CSAK érvényes JSON-t adj vissza — semmi más szöveg, markdown, kódblokkok.

MUNKAFÁZIS GONDOLKODÁSMÓD — ez a legfontosabb:
Egy helyiség munkája mindig teljes munkafolyamat, nem egyetlen tétel.
Ha a vállalkozó azt mondja "csempézés + vízszerelés", az ezeket jelenti:
  1. Bontás: régi csempe eltávolítása, régi csövek/szerelvények kibontása
  2. Vízszerelés: új csövek bekötése, tömlők elhelyezése
  3. Faljavítás csövezés után: vakolat, alapozás
  4. Aljzat előkészítés: vízszigetelés, aljzategyengetés
  5. Főmunka – csempézés: padló + fal, fugázás
  6. Befejezés: szerelvények felszerelése (mosdó, WC, csap, zuhany)
  7. Takarítás: törmelék, hulladékszállítás

ANYAG vs MUNKADÍJ:
ANYAG (material): minden fizikai fogyóeszköz KÜLÖN tételként
  "csempézés" → csempe, csemperagasztó, fugázóanyag, vízszigetelő anyag, alapozó
MUNKADÍJ (labour): egy megnevezés = egy számlázható munkafázis
  ✓ "Csempézés" = aljzatelőkészítéstől a fugázásig — EGY tétel (m²)
  ✓ "Vízszerelés" = csőcsere + szerelvény bekötés — EGY tétel (h vagy db)
  ✗ NE csináld külön tétellé: "ragasztó felhordása", "takarásos előkészítés" — ezek részlépések

MUNKADÍJ FELOSZTÁSA (csak akkor, ha valóban külön számlázható fázis):
  "csempézés" → Régi csempe bontása + Új csempézés (ha bontás is kell) — KETTŐ
  "festés" → Felület előkészítés + Festés — KETTŐ (különböző szakasz)

FELÜLET SZÁMÍTÁS — mindig így számold:
  Ha adott az alapterület (pl. 4 m²) de nincs méret → feltételezz négyzetes szobát: oldal = √(terület)
  Ha nincs belmagasság → feltételezz 3 m-t
  Falfelület = kerület × magasság − ablakok × 1,5 m² − ajtók × 2,0 m²
  Példa: 4 m² padló → oldal = 2 m → kerület = 8 m → fal = 8 × 3 − 1,5 − 2,0 = 20,5 m²

  CSEMPÉZÉS padlótól mennyezetig = padló + összes fal = 4 + 20,5 = 24,5 m²
  FESTÉS = falfelület + mennyezet (mennyezet ≈ alapterület) = 20,5 + 4 = 24,5 m²
    → Frissítés / 1 réteg: 24,5 m²
    → Rossz állapot / 2 réteg: 24,5 × 2 = 49 m² (duplázd a mennyiséget!)
  Soha ne add csak a padló területét fal- vagy festési munka mennyiségként.`;

  const userPrompt = `Elemzd ezeket a hangfelvételeket és készíts belőlük felméréstervet.

${transcripts}

Minden azonosított helyiségre/munkaterületre:
- Állapítsd meg a nevét (ha nem egyértelmű: "Általános")
- Rögzítsd a méreteket, ha elhangzottak (szélesség, hossz, magasság méterben; alapterület m²-ben; ablakok/ajtók darabszáma)
- Minden említett munkához add meg a TELJES munkamenetet (bontástól befejezésig) — ne csak a főmunkát

entry_type és unit szabályok:
- "material" = fizikai anyagok → unit: "m²", "kg", "l", "db", "zsák", "m"
- "equipment" = gépbérlés → "nap"
- "other" = egyéb

MUNKADÍJ (labour) — MELYIK SZAKMÁNÁL m² és melyiknél h/db:

  m²-es munkadíj (felületarányos — mindig quantity = számított területként add meg):
    festés, alapozás, glettelés/simítás, vakolás,
    csempézés (fal), burkolás/járólapozás (padló), fugázás,
    gipszkarton kiépítés, szigetelés (homlokzat, padló),
    parketta/laminált/vinyl/SPC fektetés,
    parkettacsiszolás, lakkozás, olajozás,
    bontási munkadíj (csempe, vakolat, gipszkarton eltávolítása)

  Darabos/óradíjas munkadíj (specifikus, nem felületarányos — unit: "h" vagy "db"):
    vízszerelés (csőcsere, bekötés, lefolyó),
    villanyszerelés (konnektorok, kapcsolók, elosztó — db-ban számold),
    fűtésszerelés (radiátor, kazán, bojler — db vagy h),
    ajtó/ablak beépítés (db),
    WC/mosdó/csaptelep/zuhanykabin beépítés (együtt: h),
    álmennyezet (m²)

CSOPORTOSÍTÁS — NE bontsd szét egy tételre ezeket:
✓ "Új WC, mosdó, csaptelep és zuhanykabin beépítése" → EGY labour tétel, unit: "h", quantity: 8
✗ NE csináld: Új WC (1 db), Új mosdó (1 db), Új csaptelep (1 db) — ez számla-szinten szétbontás, nem felmérés

ANYAGMENNYISÉG SZABÁLYOK — tudásbázis alapján (std 30×60 csempe; minden tételnél kötelező, soha ne hagyj null-t):

BURKOLÁS (MAPEI adatok):
  csempe/járólap padló (+10%)    = padlóterület × 1,1  | unit: m²
  csempe fal+padló (+10%)        = (padló+fal) × 1,1   | unit: m²
  csemperagasztó (30×60)         = (padló+fal) × 5 kg  | unit: kg
  fugázóanyag (30×60, 2mm hézag) = (padló+fal) × 0,2 kg | unit: kg
  vízszigetelő (Mapelastic)      = padló × 2,4 kg — CSAK padló+nedves zóna! | unit: kg
  aljzatkiegyenlítő (3mm)        = padló × 4,5 kg      | unit: kg

FESTÉS (Bekament/FestékBázis KB):
  falfesték frissítés (2 réteg, 3–4 m²/l)  = (fal+mennyezet) × 0,3 l  | unit: l
  falfesték teljes/rossz állapot (3 réteg)  = (fal+mennyezet) × 0,45 l | unit: l
  alapozó                                   = (fal+mennyezet) × 0,15 l | unit: l
  glett — simítás (1–2 vékony réteg)        = (fal+mennyezet) × 0,5 kg | unit: kg
  glett — teljes elsimítás, rossz felület   = (fal+mennyezet) × 2,0 kg | unit: kg

VAKOLÁS (Mapei/Baumit KB): gipsz vakolat 1,5cm = falfelület × 22 kg | unit: kg

GIPSZKARTON (Knauf): lap (+10%) = falfelület × 1,1 m² | fugázóglett = falfelület × 0,8 kg

PARKETTA/LAMINÁLT (Mapei KB):
  lap (+10%) = padló × 1,1 m² | ragasztó = padló × 0,6 kg | alátét = padló × 1,1 m²

VÍZSZERELÉS (becsült, unit: "h"):
  csap csere: 1h | WC+mosdó+csap+zuhany együtt: 8h | teljes fürdőszoba csőcsere: 6h
  radiátor csere: 2h | bojler/kazán: 4h | ajtó/ablak beépítés: 3h

VILLANYSZERELÉS (unit: "db" — darabszám alapján):
  konnektor / kapcsoló beépítés: 1 db/db | elosztó csere: 1h

ÁLTALÁNOS: hulladék elszállítás: 1 nap | takarítás: 1h | bontás munkadíj: m²-enként

Válasz KIZÁRÓLAG ebben a JSON formátumban (semmi más szöveg):
{
  "entries": [
    {
      "name": "string",
      "description": "string or null",
      "width_m": number or null,
      "length_m": number or null,
      "height_m": number or null,
      "size_m2": number or null,
      "window_count": number or null,
      "door_count": number or null,
      "items": [
        { "description": "string", "quantity": number, "unit": "string", "entry_type": "material|labour|equipment|other" }
      ]
    }
  ]
}`;

  let aiData;
  try {
    const { content } = await openaiChat({
      messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userPrompt }],
      model: MODEL, temperature: 0.3, maxTokens: 10000,
      callType: 'generate_from_voice', userId: user.id,
      entityType: 'survey', entityId: surveyId,
    });
    aiData = JSON.parse(content);
    console.log('[generate-from-voice] entries:', aiData.entries?.length, '| first entry items:', aiData.entries?.[0]?.items?.length);
  } catch (e) {
    if (e instanceof SyntaxError) return Response.json({ error: 'AI válasz feldolgozási hiba' }, { status: 502 });
    return Response.json({ error: `AI hiba: ${e.message}` }, { status: 502 });
  }

  const entries = (aiData.entries || []).slice(0, 30);
  const validTypes = new Set(['material', 'labour', 'equipment', 'transport', 'other']);
  let totalItems = 0;

  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];

    const wNum = e.width_m != null ? Number(e.width_m) : null;
    const lNum = e.length_m != null ? Number(e.length_m) : null;
    const area = e.size_m2 != null
      ? Number(e.size_m2)
      : (wNum > 0 && lNum > 0 ? wNum * lNum : null);

    const { data: entry, error: entryErr } = await admin.from('survey_entries').insert({
      survey_id:        surveyId,
      name:             (e.name || 'General').trim().slice(0, 200),
      description:      e.description?.trim() || null,
      width_m:          wNum,
      length_m:         lNum,
      height_m:         e.height_m != null ? Number(e.height_m) : null,
      size_m2:          area,
      window_count:     e.window_count != null ? Number(e.window_count) : 0,
      door_count:       e.door_count  != null ? Number(e.door_count)  : 0,
      sort_order:       i,
      created_by:       user.id,
      created_by_name:  profile.display_name || null,
    }).select('id').single();

    if (entryErr) {
      console.error('[generate-from-voice] entry insert error:', entryErr.message);
      continue;
    }

    const rawItems = (e.items || []).slice(0, 50);
    if (!rawItems.length) {
      console.warn('[generate-from-voice] entry has no items:', e.name);
      continue;
    }

    // Accept both 'description' and 'name' field from the AI, filter empties
    const items = rawItems
      .map(item => ({ ...item, description: (item.description || item.name)?.toString().trim() }))
      .filter(item => item.description);

    if (!items.length) {
      console.warn('[generate-from-voice] all items had empty description for:', e.name);
      continue;
    }

    let materialLookups = {};
    let labourLookups   = {};
    try { [materialLookups, labourLookups] = await Promise.all([
      fetchMaterialPrices(admin, items),
      fetchLabourRates(admin, items),
    ]); } catch {}

    const toInsert = items.map((item, j) => {
      const isMaterial = (validTypes.has(item.entry_type) ? item.entry_type : 'material') === 'material';
      const lookup     = isMaterial ? (materialLookups[j] ?? null) : (labourLookups[j] ?? null);
      const qty        = item.quantity != null ? Number(item.quantity) : 1;
      return {
        survey_id:                 surveyId,
        entry_id:                  entry.id,
        owner_id:                  user.id,
        created_by:                user.id,
        description:               item.description,
        quantity:                  qty,
        unit:                      item.unit || null,
        entry_type:                validTypes.has(item.entry_type) ? item.entry_type : 'material',
        source:                    'user_note',
        is_confirmed:              true,
        sort_order:                j,
        suggested_unit_price_huf:  lookup ? Math.round(lookup.unitPrice)      : null,
        suggested_price_huf:       lookup ? Math.round(qty * lookup.unitPrice) : null,
        is_price_estimated:        lookup !== null,
        pricing_product_id:        isMaterial ? (lookup?.productId        ?? null) : null,
        pricing_product_name:      isMaterial ? (lookup?.productName      ?? null) : null,
        pricing_product_url:       isMaterial ? (lookup?.productUrl       ?? null) : null,
        pricing_product_image_url: isMaterial ? (lookup?.productImageUrl  ?? null) : null,
      };
    });

    console.log('[generate-from-voice] inserting', toInsert.length, 'items for entry:', e.name);
    const { data: ins, error: itemsErr } = await admin.from('survey_entry_items').insert(toInsert).select('id');
    if (itemsErr) console.error('[generate-from-voice] items insert error:', itemsErr.message, '| first item:', JSON.stringify(toInsert[0]));
    totalItems += (ins || []).length;
  }

  logAudit({
    entityId: survey.collective_id || user.id,
    userId:   user.id,
    userName: profile.display_name || '',
    action:   'Survey AI-generated from voice recordings',
    targetType: 'survey',
    targetId:   surveyId,
    details: { entries_count: entries.length, items_count: totalItems, notes_count: notes.length },
  });

  return Response.json({ entries_count: entries.length, items_count: totalItems });
}
