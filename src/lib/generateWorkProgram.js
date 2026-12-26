/**
 * Shared o3 work-program pipeline.
 * Used by both the survey generate-from-voice route and the quote ai-generate route.
 *
 * Returns raw AI JSON + per-item price lookups — callers handle DB insertion.
 */
import { openaiChat, openaiEmbed } from '@/lib/aiService';
import { fetchMaterialPrices, fetchLabourRates, fetchKBContext } from '@/lib/surveyPricing';
import { userText } from './promptGuard';

const MODEL = 'gpt-6.2-sol';

export const TRADE_KEYWORDS = [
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
  } catch { return ''; }
}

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

    return templates.filter(t => byTemplate[t.id]).map(t => {
      const phases = PHASE_ORDER
        .filter(p => byTemplate[t.id][p]?.length)
        .map(p => `  [${PHASE_LABELS[p]}]: ${byTemplate[t.id][p].join(', ')}`);
      return `Sablon: "${t.name}" (${t.trade})\n${phases.join('\n')}`;
    }).join('\n\n');
  } catch { return ''; }
}

function formatQuoteMatches(matches, label, maxChars = 500) {
  return matches.map(q => {
    const body = q.content
      .replace(/^#.*\n[\s\S]*?---\n\n/, '')
      .replace(/Az árak.*$/m, '')
      .replace(/Tisztelettel.*$/ms, '')
      .trim().slice(0, maxChars);
    return `${label}: "${q.file_name.replace(/_/g, ' ')}"\n${body}`;
  }).join('\n\n---\n\n');
}

async function fetchPastQuoteContext(admin, userId, combinedText, sessionId = null, entityType = null, entityId = null) {
  try {
    const { count } = await admin.from('uploaded_quotes')
      .select('id', { count: 'exact', head: true })
      .eq('owner_id', userId);

    const { embedding } = await openaiEmbed({
      input: combinedText.slice(0, 500),
      callType: 'work_program_context',
      userId,
      sessionId,
      entityType,
      entityId,
    });

    if (count) {
      const { data: matches } = await admin.rpc('uploaded_quotes_personal_search', {
        p_owner_id: userId,
        query_embedding: embedding,
        match_count: 2,
      });
      if (matches?.length) return formatQuoteMatches(matches, 'Saját korábbi ajánlatod');
    }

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
  } catch { return ''; }
}

/**
 * Run the o3 work-program pipeline.
 *
 * @param {object} admin  — Supabase admin client
 * @param {object} opts
 *   text        — user description (voice transcript or typed)
 *   userId      — for rate-limit tagging + personal context lookup
 *   labourOnly  — skip material items and product price lookup
 *   openaiKey   — process.env.OPEN_AI_OCR_KEY
 *   callType    — audit tag (default: 'generate_work_program')
 *
 * @returns {{ entries: Array<{ name, description, width_m, length_m, height_m,
 *   size_m2, window_count, door_count, items: Array<{
 *     description, quantity, unit, entry_type,
 *     suggested_unit_price_huf, suggested_price_huf,
 *     pricing_product_id, pricing_product_name, pricing_product_url, pricing_product_image_url
 *   }>}> }}
 */
export async function generateWorkProgram(admin, {
  text,
  userId,
  labourOnly = false,
  openaiKey,
  callType = 'generate_work_program',
  entityType = null,
  entityId = null,
}) {
  const combinedText = text.trim();
  const sessionId = crypto.randomUUID();

  const detectedTrades = [...new Set(
    TRADE_KEYWORDS.flatMap(([re, trade]) => re.test(combinedText.toLowerCase()) ? [trade] : [])
  )];

  const [userTemplateCtx, platformTemplateCtx, pastQuoteCtx, kbCtx] = await Promise.all([
    fetchUserTemplateContext(admin, userId),
    fetchPlatformTemplateContext(admin, combinedText),
    fetchPastQuoteContext(admin, userId, combinedText, sessionId, entityType, entityId),
    fetchKBContext(admin, openaiKey, detectedTrades, combinedText, userId, sessionId, entityType, entityId),
  ]);

  const contextBlock = [
    kbCtx               ? `MŰSZAKI TUDÁSBÁZIS (gyártói műszaki lapok):\n${kbCtx}` : '',
    userTemplateCtx     ? `A vállalkozó saját sablonjai:\n${userTemplateCtx}` : '',
    platformTemplateCtx ? `Iparági szabvány sablonok:\n${platformTemplateCtx}` : '',
    pastQuoteCtx        ? `Hasonló korábbi ajánlatok:\n${pastQuoteCtx}` : '',
  ].filter(Boolean).join('\n\n');

  const systemPrompt = `Te egy tapasztalt magyar építőipari vállalkozó vagy. Leírás alapján munkaprogramot készítesz helyiségekre és munkaterületekre.
${labourOnly ? '\nFONTOS — CSAK MUNKADÍJ MÓD: Kizárólag munkadíj (labour), berendezés (equipment) és szállítás (transport) tételeket generálj. Anyag (material) tételeket NE adj. Ez KATA-kompatibilis, anyag nélküli munkaterv.\n' : ''}
${contextBlock ? `\nKONTEXTUS — ezzel gazdagítsd a kimeneted:\n${contextBlock}\n` : ''}

KRITIKUS SZABÁLYOK:
1. Válaszolj UGYANAZON A NYELVEN, mint a leírás (ha magyar → magyar, ha angol → angol).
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

ANYAG ATOMICITÁSI SZABÁLY — KRITIKUS:
Minden anyag (material) tétel = PONTOSAN EGY fizikai termék, amelyet önállóan lehet megvásárolni.
Soha ne kombinálj több különálló terméket egyetlen tételbe — akkor sem, ha együtt szokták szerelni.
  ✓ "WC-csésze"              → külön tétel
  ✓ "WC-tartály"             → külön tétel
  ✓ "WC-ülőke"               → külön tétel
  ✗ "WC-csésze + WC-tartály" → TILOS — termékkeresés nem tud rá illeszteni
  ✓ "Mosdó"                  → külön tétel
  ✓ "Mosdó rögzítőkészlet"   → külön tétel (egységként értékesítik)
  ✗ "Mosdó + rögzítőkészlet" → TILOS
  ✓ "Radiátor"               → külön tétel
  ✓ "Radiátorszelep"         → külön tétel
  ✗ "Radiátor + szelepek"    → TILOS

Munkadíjnál megengedett a csoportosítás:
  ✓ "WC + mosdó + zuhany beépítés" → egy számlázható munkafázis = egy labour tétel (OK)

NE vegyél fel apró fogyóeszközöket önálló tételként, ha a termékhez/csomagoláshoz mellékelve jönnek:
  ✗ Rögzítőcsavar, tipli (ha a szerelvény doboztartalmazza)
  ✗ Tömítőgyűrű (ha a csaptelep vagy szifon csomagtartalma)
Vedd fel viszont minden olyan anyagot, amit külön kell megvásárolni:
  ✓ Csemperagasztó, fugázó, vízszigetelő, festék, alapozó, glett, gipszkarton — mindig külön tétel

TÉTELEK SORRENDJE — KRITIKUS:
A tételeket FELADATBLOKKONKÉNT add, NEM típus szerint csoportosítva.
Minden feladathoz: először a munkadíj, utána az ahhoz tartozó anyagok.

✓ HELYES sorrend (feladatblokkok):
  Fal csempézés (labour, m²)
  Csempe 30×60 (material, m²)
  Csemperagasztó (material, kg)
  Fugázóanyag (material, kg)
  Vízszerelés (labour, h)
  PEX cső (material, m)
  Takarítás (labour, h)

✗ HELYTELEN (típus szerint csoportosítva):
  Fal csempézés (labour)
  Vízszerelés (labour)
  Takarítás (labour)
  Csempe (material)
  Csemperagasztó (material)
  PEX cső (material)

MUNKADÍJ FELOSZTÁSA (csak akkor, ha valóban külön számlázható fázis):
  "csempézés" → Régi csempe bontása + Új csempézés (ha bontás is kell) — KETTŐ
  "festés" → Felület előkészítés + Festés — KETTŐ (különböző szakasz)

FELÜLET SZÁMÍTÁS — mindig így számold:
  Ha adott az alapterület (pl. 4 m²) de nincs méret → feltételezz négyzetes szobát: oldal = √(terület)
  Ha nincs belmagasság → feltételezz 3 m-t
  Falfelület = kerület × magasság − ablakok × 1,5 m² − ajtók × 2,0 m²

  CSEMPÉZÉS padlótól mennyezetig = padló + összes fal
  FESTÉS = falfelület + mennyezet (mennyezet ≈ alapterület)
    → Frissítés / 1 réteg: × 0,3 l/m²
    → Rossz állapot / 2 réteg: duplázd a mennyiséget!
  Soha ne add csak a padló területét fal- vagy festési munka mennyiségként.`;

  const userPrompt = `Elemzd ezt a leírást és készíts belőle munkaprogramot JSON formátumban.

Leírás:
${userText(combinedText)}

Minden azonosított helyiségre/munkaterületre:
- Állapítsd meg a nevét (ha nem egyértelmű: "Általános")
- Rögzítsd a méreteket, ha elhangzottak (szélesség, hossz, magasság méterben; alapterület m²-ben; ablakok/ajtók darabszáma)
- Minden említett munkához add meg a TELJES munkamenetet (bontástól befejezésig) — ne csak a főmunkát

entry_type és unit szabályok:
- "material" = fizikai anyagok → unit: "m²", "kg", "l", "db", "zsák", "m"
- "equipment" = gépbérlés → "nap"
- "other" = egyéb

MUNKADÍJ (labour) — MELYIK SZAKMÁNÁL m² és melyiknél h/db:

  m²-es munkadíj (felületarányos):
    festés, alapozás, glettelés/simítás, vakolás,
    csempézés (fal), burkolás/járólapozás (padló), fugázás,
    gipszkarton kiépítés, szigetelés, parketta/laminált/vinyl/SPC fektetés,
    parkettacsiszolás, lakkozás, olajozás, bontási munkadíj

  Darabos/óradíjas munkadíj (unit: "h" vagy "db"):
    vízszerelés, villanyszerelés (db!), fűtésszerelés,
    ajtó/ablak beépítés (db), WC/mosdó/csaptelep/zuhanykabin beépítése (együtt: h),
    álmennyezet (m²)

ANYAGMENNYISÉG SZABÁLYOK (std 30×60 csempe; minden tételnél kötelező, soha ne hagyj null-t):

BURKOLÁS (MAPEI): csempe (+10%) = terület × 1,1 m² | ragasztó = × 5 kg/m² | fugázó = × 0,2 kg/m² | vízszigetelő = × 2,4 kg/m² | aljzatkiegyenlítő = × 4,5 kg/m²
FESTÉS (Bekament KB): frissítés = × 0,3 l/m² | teljes = × 0,45 l/m² | alapozó = × 0,15 l/m² | glett simítás = × 0,5 kg/m² | glett teljes = × 2,0 kg/m²
VAKOLÁS: gipsz vakolat 1,5cm = × 22 kg/m²
GIPSZKARTON (Knauf): lap (+10%) = × 1,1 m² | fugázóglett = × 0,8 kg/m²
PARKETTA/LAMINÁLT (Mapei): lap (+10%) = × 1,1 m² | ragasztó = × 0,6 kg/m² | alátét = × 1,1 m²
VÍZSZERELÉS: csap csere 1h | WC+mosdó+csap+zuhany 8h | csőcsere 6h | radiátor csere 2h | bojler 4h
VILLANYSZERELÉS: konnektor/kapcsoló 1 db/db
ÁLTALÁNOS: hulladék elszállítás 1 nap (transport) | takarítás 1h (labour)

TÉTELMEGNEVEZÉS SZABÁLYOK:
- "short_name": max 4 szó, tömör tétel-azonosító (pl. "Falicsempézés", "Csemperagasztó", "Mosdó beépítése")
- "description": részletes leírás amit csak akkor lát az ügyfél ha megnyitja a tételt — null ha nincs extra infó

entry_type útmutató:
- material  = fizikai anyag, fogyóeszköz
- labour    = munkadíj, emberi munka
- transport = szállítás, hulladékszállítás, kiszállás, anyagszállítás
- equipment = gépbérlés, eszközbérlés (pl. csempevágó, állványzat)
- other     = minden egyéb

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
        { "short_name": "string", "description": "string or null", "quantity": number, "unit": "string", "entry_type": "material|labour|transport|equipment|other" }
      ]
    }
  ]
}`;

  const { content } = await openaiChat({
    messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userPrompt }],
    model: MODEL, maxTokens: 10000, reasoningEffort: 'high',
    callType, userId, sessionId, entityType, entityId,
  });

  const aiData = JSON.parse(content);
  const rawEntries = (aiData.entries || []).slice(0, 30);
  const validTypes = new Set(['material', 'labour', 'equipment', 'transport', 'other']);

  const entries = [];
  for (const e of rawEntries) {
    const rawItems = (e.items || []).slice(0, 50);
    const items = rawItems
      .map(item => ({
        ...item,
        short_name:  (item.short_name || item.description || item.name)?.toString().trim(),
        description: item.description?.toString().trim() || null,
      }))
      .filter(item => item.short_name);

    if (!items.length) continue;

    let materialLookups = {};
    let labourLookups   = {};
    try {
      [materialLookups, labourLookups] = await Promise.all([
        !labourOnly ? fetchMaterialPrices(admin, items, { openaiKey, userId, sessionId, entityType, entityId }) : Promise.resolve({}),
        fetchLabourRates(admin, items),
      ]);
    } catch { /* non-fatal */ }

    const pricedItems = items.map((item, j) => {
      const type      = validTypes.has(item.entry_type) ? item.entry_type : 'material';
      const isMat     = type === 'material';
      const lookup    = isMat ? (materialLookups[j] ?? null) : (labourLookups[j] ?? null);
      const qty       = item.quantity != null ? Number(item.quantity) : 1;
      return {
        description:               item.description,
        quantity:                  qty,
        unit:                      item.unit || null,
        entry_type:                type,
        suggested_unit_price_huf:  lookup?.unitPrice != null ? Math.round(lookup.unitPrice)      : null,
        suggested_price_huf:       lookup?.unitPrice != null ? Math.round(qty * lookup.unitPrice) : null,
        is_price_estimated:        lookup !== null,
        pricing_product_id:        isMat ? (lookup?.productId        ?? null) : null,
        pricing_product_name:      isMat ? (lookup?.productName      ?? null) : null,
        pricing_product_url:       isMat ? (lookup?.productUrl       ?? null) : null,
        pricing_product_image_url: isMat ? (lookup?.productImageUrl  ?? null) : null,
      };
    });

    const wNum = e.width_m  != null ? Number(e.width_m)  : null;
    const lNum = e.length_m != null ? Number(e.length_m) : null;

    entries.push({
      name:         (e.name || 'Általános').trim().slice(0, 200),
      description:  e.description?.trim() || null,
      width_m:      wNum,
      length_m:     lNum,
      height_m:     e.height_m    != null ? Number(e.height_m)    : null,
      size_m2:      e.size_m2     != null ? Number(e.size_m2)     : (wNum > 0 && lNum > 0 ? wNum * lNum : null),
      window_count: e.window_count != null ? Number(e.window_count) : 0,
      door_count:   e.door_count   != null ? Number(e.door_count)   : 0,
      items:        pricedItems,
    });
  }

  return { entries };
}
