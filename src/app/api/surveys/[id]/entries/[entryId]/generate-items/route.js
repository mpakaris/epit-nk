import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { openaiChat } from '@/lib/aiService';
import { checkSurveyAccess } from '@/lib/surveyAccess';
import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { fetchMaterialPrices, fetchLabourRates, fetchKBContext } from '@/lib/surveyPricing';
import { aiPromptBlock } from '@/lib/aiGate';
import { userText, promptBlockedResponse } from '@/lib/promptGuard';
import { fetchPastQuoteContext, fetchTemplateContext, TRADE_KEYWORDS } from './context';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';

const MODEL = 'gpt-6.2-sol';

// ── Shared trade helpers ──────────────────────────────────────────────────────

// ── Context helpers ───────────────────────────────────────────────────────────

async function fetchExistingItems(admin, surveyId, entryId) {
  const { data } = await admin.from('survey_entry_items')
    .select('id, description, entry_type, unit, quantity, sort_order, created_by')
    .eq('survey_id', surveyId)
    .eq('entry_id', entryId)
    .eq('is_confirmed', true)
    .order('sort_order');
  return data || [];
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

  let manages = profile.role === 'superadmin';
  if (!manages) {
    const access = await checkSurveyAccess(admin, survey, user.id, surveyId);
    if (!access.allowed) return Response.json({ error: 'Forbidden' }, { status: 403 });
    manages = access.isOwner || access.memberRole === 'owner';
  }
  if (profile.role !== 'superadmin' && survey.is_read_only)
    return Response.json({ error: 'Ez a dokumentum csak olvasható.', read_only: true }, { status: 403 });

  // Optional delta prompt — user typed/dictated additional work to add
  const body = await request.json().catch(() => ({}));
  const deltaPrompt = (body.deltaPrompt || '').trim();
  const labourOnly = body.labourOnly === true;

  const { data: entry } = await admin.from('survey_entries')
    .select('id, name, description, width_m, length_m, height_m, size_m2, window_count, door_count')
    .eq('id', entryId).eq('survey_id', surveyId).single();
  if (!entry) return Response.json({ error: 'Helyiség nem található' }, { status: 404 });

  const frozen = await checkCollectiveStatus(admin, survey.collective_id);
  if (frozen) return frozen;

  const aiBlocked = await aiPromptBlock(user.id);
  if (aiBlocked) return aiBlocked;

  // ── Gather context in parallel ────────────────────────────────────────────────
  const queryText = [entry.name, entry.description, deltaPrompt].filter(Boolean).join(' — ');

  // Detect trades from description to target KB searches
  const detectedTrades = [...new Set(
    TRADE_KEYWORDS.flatMap(([re, trade]) => re.test(queryText.toLowerCase()) ? [trade] : [])
  )];

  const openaiKey = process.env.OPEN_AI_OCR_KEY;
  const sessionId = crypto.randomUUID();

  const [existingItems, pastQuoteContext, templateContext, kbContext] = await Promise.all([
    fetchExistingItems(admin, surveyId, entryId),
    fetchPastQuoteContext(admin, user.id, queryText),
    fetchTemplateContext(admin, entry.name, entry.description),
    fetchKBContext(admin, openaiKey, detectedTrades, queryText, user.id, sessionId, 'survey_entry', entryId),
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
${labourOnly ? '\nFONTOS — CSAK MUNKADÍJ MÓD: Kizárólag munkadíj (labour), berendezés (equipment) és szállítás (transport) tételeket generálj. Anyag (material) tételeket NE adj. Ez KATA-kompatibilis, anyag nélküli munkaterv.\n' : ''}

MUNKATERV GONDOLKODÁSMÓD:
Egy helyiség munkája mindig teljes munkafolyamat. Ha a vállalkozó azt mondja "csempézés + vízszerelés szükséges", az ezeket jelenti:
  1. Bontás: régi csempe eltávolítása, régi csövek/szerelvények kibontása
  2. Vízszerelés: új csövek bekötése, tömlők elhelyezése
  3. Faljavítás csövezés után: vakolat, alapozás
  4. Aljzat előkészítés: vízszigetelés, aljzategyengetés
  5. Főmunka – csempézés: padló + fal, fugázás
  6. Befejezés: szerelvények felszerelése (mosdó, WC, csap, zuhany)
  7. Takarítás: törmelék, hulladékszállítás

ANYAG vs MUNKADÍJ:
ANYAG (material): minden fizikai fogyóeszköz — rövid, tárgyilagos megnevezés, NEM "anyag" szóval végezve.
  ✓ "Csemperagasztó", "Fugázó", "Falfesték", "Vízszigetelő", "Alapozó"
  ✗ NE: "Csemperagasztó anyag", "Vízszigetelő anyag", "Festék anyag"
MUNKADÍJ (labour): egy megnevezés = egy számlázható munkafázis
  ✓ "Csempézés fal és padló", "Teljes fürdőszoba csőcsere", "Bontás"
  ✗ NE bontsd szét: "ragasztó felhordása", "előkészítés" — ezek részlépések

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

MUNKADÍJ EGYSÉG:
  m²-es munkák: festés, alapozás, glettelés, vakolás, csempézés, burkolás, fugázás, gipszkarton, szigetelés, parketta/laminált, csiszolás, lakkozás, bontás
  Óradíjas/darabos: vízszerelés (h), villanyszerelés (db), fűtésszerelés (h/db), ajtó/ablak beépítés (db), WC+mosdó+zuhany együtt (h)`;

  const existingBlock = existingItems.length
    ? `Már meglévő tételek (NE duplikáld ezeket):\n${existingItems.map(i => `- ${i.description} (${i.entry_type})`).join('\n')}`
    : '';

  const contextBlock = [
    existingBlock,
    kbContext       ? `MŰSZAKI TUDÁSBÁZIS (gyártói műszaki lapok — anyagmennyiség, eljárás, termékspecifikáció):\n${kbContext}` : '',
    pastQuoteContext ? `Hasonló korábbi ajánlatok (ár- és tételreferencia):\n${pastQuoteContext}` : '',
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

  const existingForPrompt = existingItems.length
    ? `Jelenlegi tételek (id-vel — ezekre hivatkozhatsz a diff-ben):\n${existingItems.map(i => `- id:"${i.id}" | ${i.entry_type} | ${i.quantity} ${i.unit} | "${i.description}"`).join('\n')}`
    : 'Még nincsenek tételek ebben a helyiségben.';

  const userPrompt = `Helyiség: ${userText(entry.name, 300)}${dimParts.length ? ` (${dimParts.join(', ')})` : ''}
Feladat leírása:
${userText(entry.description || '(nincs leírás — a helyiség nevéből következtess)')}
${deltaPrompt ? `\nA VÁLLALKOZÓ MOST EZT KÉRI: "${deltaPrompt}"` : ''}

${existingForPrompt}

${contextBlock || ''}

FELADATOD: ${deltaPrompt
  ? `Elemezd a jelenlegi tételeket és a vállalkozó kérését. Döntsd el melyik tételt kell hozzáadni, módosítani, vagy eltávolítani.`
  : `Adj vissza egy TELJES, RENDEZETT munkatervet ehhez a helyiséghez. Gondold végig az összes munkafázist a bontástól a takarításig.`}

Szabályok:
1. ANYAG tételek neve rövid és tárgyilagos — NEM "anyag" szóval végezve. ✓ "Csemperagasztó" ✗ "Csemperagasztó anyag"
2. Max 50 tétel a "add" listában. Komplex helyiségnél (fürdő, konyha, teljes felújítás) adj meg minden munkafázist és anyagot külön tételként — a felhasználó maga törli, amit nem kell. Jobb több, mint kevesebb.
3. Az "explicit" mező: true = a felhasználó közvetlenül kérte, false = szakmai következtetés.
4. Ha nincs változás egy kategóriában, hagyd üresen ([] a listát).
5. "remove" CSAK AKKOR, ha a vállalkozó SZÓBAN KIMONDTA hogy törölni akar valamit (pl. "vedd ki", "töröld", "nem kell"). Ha nem mondta, a "remove" lista MINDIG üres legyen.
6. Kétség esetén NE távolíts el semmit — csak hozzáadhatsz vagy módosíthatsz.
7. EXPLICIT MENNYISÉG SZABÁLY (LEGFONTOSABB): Ha a vállalkozó kérés explicit területet, méretet vagy darabszámot tartalmaz, azt MINDIG basis="fixed"-ként add vissza, rate=az explicit érték. NE számold a helyiség méreteiből!
   Példák: "összesen 36 m² gipszkarton mindkét oldalon" → basis:"fixed", rate:39.6 (hulladékkal 36×1.1), unit:"m²"
           "30 m² padló laminált" → basis:"fixed", rate:33 (hulladékkal 30×1.1), unit:"m²"
           "6×3 méter fal mindkét oldalán festés" → összfelület=36m², basis:"fixed", rate:36, unit:"m²"
           "2 ajtó beépítése" → basis:"fixed", rate:2, unit:"db"
   FONTOS: "összesen X m²" = a végső teljes érték, már tartalmazza mindkét oldalt. NE felezte meg!
8. OSZTÓFAL FESTÉS SZABÁLY: Ha osztófalat építenek ÉS a meglévő szobát is festeni kell, adj KETTŐ festési tételt:
   a) Meglévő falak: basis="paint_area" (ha ismert), vagy basis="fixed" az explicit értékkel
   b) Új gipszkarton fal: basis="fixed", rate=az explicit kétoldalú terület
9. BONTÁS SZABÁLY: Gondold végig mi cserélődik, és csak azt bontsd:
   - Ha padlót cserélnek → padlóbontás (floor_area), DE CSAK ha nem új épület és nem mondták hogy nincs mit bontani
   - Ha falicsempét/vakolatot cserélnek → falibontás (wall_area)
   - Ha gipszkarton falat építenek (nem bontanak) → NE adj bontást az egész szobára
   - Ha új építés → NE adj bontást egyáltalán
   - A vállalkozó szavaiból következtess: "áttörés", "kibontás", "eltávolítás" = bontás; "új", "felépítés", "fektetés meglévőre" = nincs bontás

MENNYISÉG — az app számítja ki, te csak add meg a basis-t és a rate-t:
- basis = melyik méretet kell használni:
    "floor_area"   = padló m²       (${area      != null ? area.toFixed(1)      + ' m²' : 'ismeretlen'})
    "wall_area"    = falfelület m²  (${wallM2    != null ? wallM2.toFixed(1)    + ' m²' : 'ismeretlen'})
    "ceiling_area" = mennyezet m²   (${ceilingArea != null ? ceilingArea.toFixed(1) + ' m²' : 'ismeretlen'})
    "paint_area"   = fal + mennyezet (${paintArea != null ? paintArea.toFixed(1) + ' m²' : 'ismeretlen'}) ← FESTÉSHEZ
    "total_area"   = padló + fal    (${totalArea != null ? totalArea.toFixed(1) + ' m²' : 'ismeretlen'}) ← CSEMPÉZÉSHEZ
    "fixed"        = nincs felületalap, a rate maga a mennyiség
- rate = szorzó (hány egység / m²) VAGY fix mennyiség ha basis="fixed"

KRITIKUS SZABÁLY — ANYAG ÉS MUNKADÍJ MINDIG EGYÜTT:
Minden munkafázishoz KÖTELEZŐ felsorolni az anyagokat IS. Nem elegendő csak a munkadíjat felvenni.
  ✓ Téglafal építése (labour m²) + Tégla (material db) + Falazóhabarcs (material zsák)
  ✓ Radiátor bekötése (labour h) + Radiátor (material db) + Rézcső / PEX cső (material m) + Csatlakozók (material db)
  ✓ Vakolás (labour m²) + Gipsz vakolat (material kg)
  ✓ Festés (labour m²) + Falfesték (material l) + Alapozó (material l) + Glett (material kg)
  ✓ Ablak beépítés (labour db) + Ablak (material db) + Ablakpárkány (material db)
  ✗ NE add csak a munkadíjat anyag nélkül — ez hiányos tervezés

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
  Gipszkarton lap (+10% veszteség)                 → ha explicit terület mondva: basis: fixed, rate: terület×1.1; egyébként: basis: wall_area, rate: 1.1,  unit: m²
  Gipszkarton fém profil / keret (CD+UD)           → basis: wall_area,   rate: 1.5,  unit: m  (futóméter profilban)
  Gipszkarton csavar                               → basis: wall_area,   rate: 20,   unit: db
  Gipszkarton fugázó glett (csatlakozások+felület) → ha explicit: basis: fixed, rate: terület×0.8; egyébként: basis: wall_area, rate: 0.8, unit: kg
  Gipszkarton munkadíj (kiépítés)                  → ha explicit: basis: fixed, rate: terület×1.0; egyébként: basis: wall_area, rate: 1.0, unit: m²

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
  Bontási munkadíj → a basis a körülményektől függ: padlóbontás=floor_area, falibontás=wall_area, teljes szoba=total_area, rate: 1.0, unit: m²
  Hulladék elszállítás                             → basis: fixed, rate: 3,   unit: h
  Takarítás                                        → basis: fixed, rate: 2,   unit: h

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

Válasz KIZÁRÓLAG ebben a JSON formátumban (semmi más szöveg):
{
  "add": [
    {
      "phase": "bontas|elokezes|fo_munka|befejezas|takaritas",
      "description": "string",
      "entry_type": "material|labour|equipment|transport|other",
      "unit": "string",
      "basis": "floor_area|wall_area|total_area|fixed",
      "rate": number,
      "explicit": true|false
    }
  ],
  "update": [
    {
      "id": "existing-item-uuid",
      "description": "string (optional)",
      "basis": "floor_area|wall_area|total_area|fixed (optional)",
      "rate": number,
      "unit": "string (optional)",
      "entry_type": "material|labour|equipment|transport|other (optional)"
    }
  ],
  "remove": ["existing-item-uuid"]
}`;

  let aiData;
  try {
    const { content } = await openaiChat({
      messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userPrompt }],
      model: MODEL, temperature: 0.3, maxTokens: 16000,
      callType: 'generate_items', userId: user.id, sessionId,
      entityType: 'survey_entry', entityId: entryId,
    });
    aiData = JSON.parse(content);
  } catch (e) {
    const blocked = promptBlockedResponse(e);
    if (blocked) return blocked;
    if (e instanceof SyntaxError) return Response.json({ error: 'AI válasz feldolgozási hiba (JSON)' }, { status: 502 });
    return Response.json({ error: `AI hiba: ${e.message}` }, { status: 502 });
  }

  const toAdd    = (aiData.add    || []).slice(0, 50);
  const toUpdate = (aiData.update || []);
  const toRemove = (aiData.remove || []);
  const validTypes = new Set(['material', 'labour', 'equipment', 'transport', 'other']);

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

  // ── Apply removes ─────────────────────────────────────────────────────────────
  const validExistingIds = new Set(existingItems.filter(i => manages || i.created_by === user.id).map(i => i.id));
  const safeRemoveIds = toRemove.filter(id => validExistingIds.has(id));
  if (safeRemoveIds.length) {
    const { error: removeErr } = await admin.from('survey_entry_items').delete().in('id', safeRemoveIds);
    if (removeErr) return Response.json({ error: removeErr.message }, { status: 500 });
  }

  // ── Apply updates ─────────────────────────────────────────────────────────────
  for (const upd of toUpdate) {
    if (!validExistingIds.has(upd.id)) continue;
    const existing = existingItems.find(i => i.id === upd.id);
    const patch = {};
    if (upd.description) patch.description = upd.description.trim();
    if (upd.unit)        patch.unit        = upd.unit;
    if (upd.entry_type && validTypes.has(upd.entry_type)) patch.entry_type = upd.entry_type;
    if (upd.basis != null && upd.rate != null) {
      const qty = computeQty(upd.basis, upd.rate);
      patch.quantity = qty;
      // Re-price the updated item
      const itemForPricing = [{
        description: patch.description || existing?.description || '',
        entry_type:  patch.entry_type  || existing?.entry_type  || 'material',
        unit:        patch.unit        || existing?.unit         || '',
      }];
      const isMat = (patch.entry_type || existing?.entry_type) === 'material';
      let priceLookup = {};
      try {
        const [ml, ll] = await Promise.all([
          isMat && !labourOnly ? fetchMaterialPrices(admin, itemForPricing, { openaiKey, userId: user.id, sessionId, entityType: 'survey_entry', entityId: entryId }) : Promise.resolve({}),
          !isMat ? fetchLabourRates(admin, itemForPricing)   : Promise.resolve({}),
        ]);
        priceLookup = isMat ? ml : ll;
      } catch {}
      const lk = priceLookup[0] ?? null;
      if (lk) {
        patch.suggested_unit_price_huf = Math.round(lk.unitPrice);
        patch.suggested_price_huf      = Math.round(qty * lk.unitPrice);
        patch.is_price_estimated       = true;
        if (isMat) {
          patch.pricing_product_id        = lk.productId        ?? null;
          patch.pricing_product_name      = lk.productName      ?? null;
          patch.pricing_product_url       = lk.productUrl       ?? null;
          patch.pricing_product_image_url = lk.productImageUrl  ?? null;
        }
      }
    }
    if (Object.keys(patch).length) {
      await admin.from('survey_entry_items').update(patch).eq('id', upd.id);
    }
  }

  // ── Insert new items ──────────────────────────────────────────────────────────
  let materialLookups = {};
  let labourLookups   = {};
  try {
    [materialLookups, labourLookups] = await Promise.all([
      !labourOnly ? fetchMaterialPrices(admin, toAdd, { openaiKey, userId: user.id, sessionId, entityType: 'survey_entry', entityId: entryId }) : Promise.resolve({}),
      fetchLabourRates(admin, toAdd),
    ]);
  } catch {}

  const existingMaxSort = existingItems.length
    ? Math.max(...existingItems.map(i => i.sort_order ?? 0))
    : -1;

  const rows = toAdd.map((item, idx) => {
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
      is_confirmed:              deltaPrompt ? true : item.explicit === true,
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

  const { data: inserted, error: insertErr } = rows.length
    ? await admin.from('survey_entry_items').insert(rows).select()
    : { data: [], error: null };
  if (insertErr) return Response.json({ error: insertErr.message }, { status: 500 });

  // Return the full current item list for this entry so the client can sync state
  const { data: allItems } = await admin.from('survey_entry_items')
    .select('*')
    .eq('survey_id', surveyId)
    .eq('entry_id', entryId)
    .order('sort_order');

  const confirmed = (allItems || []).filter(i => i.is_confirmed);
  const pending   = (allItems || []).filter(i => !i.is_confirmed);

  return Response.json({ items: allItems || [], confirmed, pending, added: inserted?.length || 0, updated: toUpdate.length, removed: safeRemoveIds.length });
}
