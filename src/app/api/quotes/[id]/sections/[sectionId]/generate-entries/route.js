import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { openaiChat } from '@/lib/aiService';
import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { logAudit } from '@/lib/audit';
import { fetchMaterialPrices, fetchLabourRates, fetchKBContext } from '@/lib/surveyPricing';
import { TRADE_KEYWORDS } from '@/lib/generateWorkProgram';
import { aiPromptBlock } from '@/lib/aiGate';
import { userText, promptBlockedResponse } from '@/lib/promptGuard';
import { isDocOwner } from '@/lib/docAccess';

const MODEL = 'gpt-6.2-sol';

export async function POST(request, { params }) {
  const { id: quoteId, sectionId } = await params;

  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });
  const { allowed: rlAllowed } = await globalRateLimit(`ai-call:${user.id}`, { limit: 30, windowSec: 3600 });
  if (!rlAllowed) return Response.json({ error: 'Túl sok kérés. Kérjük, próbáld újra később.' }, { status: 429 });

  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles')
    .select('id, role, active_collective_id').eq('id', user.id).single();
  if (!profile) return Response.json({ error: 'Forbidden' }, { status: 403 });

  const { data: quote } = await admin.from('quotes')
    .select('id, owner_id, created_by, collective_id, survey_id, is_read_only').eq('id', quoteId).is('deleted_at', null).single();
  if (!quote) return Response.json({ error: 'Ajánlat nem található' }, { status: 404 });

  if (profile.role !== 'superadmin') {
    const isOwner = isDocOwner(quote, user.id);
    if (!isOwner) {
      if (!quote.collective_id) return Response.json({ error: 'Forbidden' }, { status: 403 });
      const { data: mem } = await admin.from('collective_members')
        .select('role').eq('collective_id', quote.collective_id).eq('user_id', user.id).eq('status', 'active').maybeSingle();
      if (!mem) return Response.json({ error: 'Forbidden' }, { status: 403 });
    }
  }

  if (profile.role !== 'superadmin' && quote.is_read_only)
    return Response.json({ error: 'Ez a dokumentum csak olvasható.', read_only: true }, { status: 403 });

  const { data: section } = await admin.from('quote_sections')
    .select('id, name, description, width_m, length_m, size_m2, height_m, window_count, door_count')
    .eq('id', sectionId).eq('quote_id', quoteId).single();
  if (!section) return Response.json({ error: 'Szekció nem található' }, { status: 404 });

  const body = await request.json();
  const transcript = body.transcript;
  const labourOnly = body.labourOnly === true;
  if (!transcript?.trim()) return Response.json({ error: 'No transcript' }, { status: 400 });

  const aiBlocked = await aiPromptBlock(user.id);
  if (aiBlocked) return aiBlocked;

  const openaiKey = process.env.OPEN_AI_OCR_KEY;
  const sessionId = crypto.randomUUID();

  // ── Dimension context ───────────────────────────────────────────────────────
  const w = Number(section.width_m), l = Number(section.length_m), h = Number(section.height_m);
  const area    = w > 0 && l > 0 ? w * l : (section.size_m2 ? Number(section.size_m2) : null);
  const side    = area ? Math.sqrt(area) : null;
  const effW    = w || side;
  const effL    = l || side;
  const effH    = h || 3.0;
  const perim   = effW && effL ? 2 * (effW + effL) : null;
  const wallM2  = perim ? Math.max(0, perim * effH - (section.window_count || 0) * 1.5 - (section.door_count || 0) * 2.0) : null;
  const ceilingArea = area;
  const paintArea   = wallM2 != null && area != null ? wallM2 + area : (wallM2 ?? area ?? null);
  const totalArea   = area != null && wallM2 != null ? area + wallM2 : (area ?? wallM2 ?? null);

  const dims = { floor_area: area, wall_area: wallM2, ceiling_area: ceilingArea, paint_area: paintArea, total_area: totalArea };

  const dimParts = [];
  if (w > 0 && l > 0) dimParts.push(`${w}×${l} m`);
  if (area)   dimParts.push(`${area.toFixed(1)} m² alapterület`);
  if (h > 0)  dimParts.push(`${h} m belmagasság`);
  else        dimParts.push(`${effH} m belmagasság (feltételezett)`);
  if (wallM2 != null) dimParts.push(`~${wallM2.toFixed(1)} m² falfelület`);
  if (section.window_count) dimParts.push(`${section.window_count} ablak`);
  if (section.door_count)   dimParts.push(`${section.door_count} ajtó`);

  // ── KB context (same as survey generate-items) ─────────────────────────────
  const queryText = [section.name, section.description, transcript].filter(Boolean).join(' — ');
  const detectedTrades = [...new Set(
    TRADE_KEYWORDS.flatMap(([re, trade]) => re.test(queryText.toLowerCase()) ? [trade] : [])
  )];
  const kbContext = await fetchKBContext(admin, openaiKey, detectedTrades, queryText, user.id, sessionId, 'quote_section', sectionId);

  // ── Prompts — same philosophy as survey generate-items, o3 ─────────────────
  const systemPrompt = `Te egy tapasztalt magyar építőipari vállalkozó vagy. Komplex munkákat tervezel meg ajánlathoz. Csak JSON-t adsz vissza, semmi mást.
${labourOnly ? '\nFONTOS — CSAK MUNKADÍJ MÓD: Kizárólag munkadíj (labour), berendezés (equipment) és szállítás (transport) tételeket generálj. Anyag (material) tételeket NE adj. Ez KATA-kompatibilis, anyag nélküli munkaterv.\n' : ''}

MUNKATERV GONDOLKODÁSMÓD:
Egy szekció munkája mindig teljes munkafolyamat. Ha a vállalkozó azt mondja "csempézés + vízszerelés szükséges", az ezeket jelenti:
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
Soha ne kombinálj több különálló terméket egyetlen tételbe.
  ✓ "WC-csésze" / "WC-tartály" / "WC-ülőke" → mindegyik külön tétel
  ✗ "WC-csésze + WC-tartály" → TILOS — termékkeresés nem tud rá illeszteni
  ✓ "Radiátor" / "Radiátorszelep" → külön tételek
  ✗ "Radiátor + szelepek" → TILOS

Munkadíjnál megengedett a csoportosítás:
  ✓ "WC + mosdó + zuhany beépítés" → egy számlázható munkafázis = egy labour tétel (OK)

NE vegyél fel apró fogyóeszközöket önálló tételként, ha a termékhez mellékelve jönnek (rögzítőcsavar, tipli, tömítőgyűrű).
Vedd fel minden anyagot, amit külön kell megvásárolni: csemperagasztó, fugázó, festék, alapozó, glett, gipszkarton — mindig külön tétel.

ÁR NEM A TE FELADATOD — soha ne adj meg árat. Az alkalmazás a saját adatbázisából veszi az árakat.`;

  const userPrompt = `JSON választ várunk. Szekció: ${userText(section.name, 300)}${dimParts.length ? ` (${dimParts.join(', ')})` : ''}
${section.description ? `Leírás: ${userText(section.description)}` : ''}

A vállalkozó ezt mondta / írta:
${userText(transcript.trim())}

${kbContext ? `MŰSZAKI TUDÁSBÁZIS (gyártói műszaki lapok — anyagmennyiség, eljárás):\n${kbContext}\n` : ''}

FELADATOD: Adj vissza TELJES, RENDEZETT munkatervet ehhez a szekcióhoz. Gondold végig az összes munkafázist a bontástól a takarításig.

Szabályok:
1. ANYAG tételek neve rövid és tárgyilagos — NEM "anyag" szóval végezve.
2. Max 50 tétel. Komplex munkánál adj meg minden munkafázist és anyagot külön — a felhasználó maga törli, amit nem kell.
3. KRITIKUS SZABÁLY — ANYAG ÉS MUNKADÍJ MINDIG EGYÜTT:
   ✓ Csempézés (labour m²) + Csempe (material m²) + Csemperagasztó (material kg) + Fugázó (material kg)
   ✓ Festés (labour m²) + Falfesték (material l) + Alapozó (material l) + Glett (material kg)
   ✗ NE add csak a munkadíjat anyag nélkül — ez hiányos tervezés
4. MENNYISÉGEK — az alkalmazás számítja ki, te csak add meg a basis-t és a rate-t:
   basis: "floor_area"(${dims.floor_area != null ? dims.floor_area.toFixed(1)+' m²' : 'ismeretlen'}) | "wall_area"(${dims.wall_area != null ? dims.wall_area.toFixed(1)+' m²' : 'ismeretlen'}) | "paint_area"(${dims.paint_area != null ? dims.paint_area.toFixed(1)+' m²' : 'ismeretlen'}) | "total_area"(${dims.total_area != null ? dims.total_area.toFixed(1)+' m²' : 'ismeretlen'}) | "fixed"
   rate: szorzó (kg/m², l/m² stb.) VAGY fix mennyiség ha basis="fixed"
5. STANDARD ANYAGMENNYISÉGEK:
   Csempe (+10%): floor_area×1.1 m² | Csemperagasztó: total_area×5 kg | Fugázó: total_area×0.2 kg
   Falfesték (frissítés): paint_area×0.3 l | Falfesték (teljes): paint_area×0.45 l | Alapozó: paint_area×0.15 l | Glett: paint_area×0.5 kg
   Gipsz vakolat: wall_area×22 kg | Gipszkarton lap (+10%): wall_area×1.1 m²
   Parketta/laminált (+10%): floor_area×1.1 m²
   Vízszerelés: fixed 6h | WC+mosdó+zuhany beépítés: fixed 8h | Radiátor csere: fixed 2h

entry_type szabályok:
- "material" = anyag → unit: "m²", "kg", "l", "db", "zsák", "m"
- "labour" = munkadíj → unit: "m²", "h", "db"
- "equipment" = gépbérlés → unit: "nap"
- "transport" = szállítás → unit: "nap" vagy "db"

Válasz KIZÁRÓLAG ebben a JSON formátumban (semmi más szöveg):
{
  "entries": [
    {
      "entry_type": "material|labour|equipment|transport|other",
      "short_name": "string (max 4 szó, tömör tétel-azonosító)",
      "description": "string or null (részletes leírás, csak megnyitáskor látható)",
      "unit": "string",
      "basis": "floor_area|wall_area|ceiling_area|paint_area|total_area|fixed",
      "rate": number
    }
  ]
}`;

  // ── Call o3 ────────────────────────────────────────────────────────────────
  let aiData;
  try {
    const { content } = await openaiChat({
      messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userPrompt }],
      model: MODEL, temperature: 0.3, maxTokens: 10000,
      callType: 'generate_quote_entries', userId: user.id, sessionId,
      entityType: 'quote_section', entityId: sectionId,
    });
    aiData = JSON.parse(content);
  } catch (e) {
    const blocked = promptBlockedResponse(e);
    if (blocked) return blocked;
    if (e instanceof SyntaxError) return Response.json({ error: 'AI válasz feldolgozási hiba' }, { status: 502 });
    return Response.json({ error: `AI hiba: ${e.message}` }, { status: 502 });
  }

  // ── Compute quantities from basis+rate (same as survey generate-items) ─────
  function computeQty(basis, rate) {
    if (rate == null) return 1;
    const r = Number(rate);
    if (!isFinite(r) || r <= 0) return 1;
    if (basis === 'fixed') return Math.round(r * 10) / 10;
    const dim = dims[basis];
    if (dim == null) return Math.round(r * 10) / 10;
    return Math.round(dim * r * 10) / 10;
  }

  const validTypes = new Set(['material', 'labour', 'equipment', 'transport', 'other']);
  const rawEntries = (aiData.entries || []).slice(0, 50)
    .map(e => ({
      entry_type:   validTypes.has(e.entry_type) ? e.entry_type : 'other',
      short_name:   String(e.short_name || e.description || '').trim().substring(0, 120),
      description:  e.description ? String(e.description).trim().substring(0, 500) : null,
      unit:         e.unit ? String(e.unit).substring(0, 30) : null,
      basis:        e.basis || 'fixed',
      rate:         e.rate,
    }))
    .filter(e => e.short_name);

  // ── Run the same pricing pipeline as survey generate-items ─────────────────
  // fetchMaterialPrices / fetchLabourRates expect items with { entry_type, unit, description }
  const itemsForPricing = rawEntries.map(e => ({
    entry_type:  e.entry_type,
    unit:        e.unit,
    description: e.short_name,
  }));

  let materialLookups = {}, labourLookups = {};
  try {
    [materialLookups, labourLookups] = await Promise.all([
      !labourOnly ? fetchMaterialPrices(admin, itemsForPricing, { openaiKey, userId: user.id, sessionId, entityType: 'quote_section', entityId: sectionId }) : Promise.resolve({}),
      fetchLabourRates(admin, itemsForPricing),
    ]);
  } catch { /* non-fatal — continue without pricing */ }

  // ── Build final entries with real DB prices ────────────────────────────────
  const entries = rawEntries.map((e, idx) => {
    const qty    = computeQty(e.basis, e.rate);
    const isMat  = e.entry_type === 'material';
    const lookup = isMat ? (materialLookups[idx] ?? null) : (labourLookups[idx] ?? null);
    const up     = lookup?.unitPrice != null ? Math.round(lookup.unitPrice) : null;
    return {
      entry_type:                e.entry_type,
      work_description:          e.short_name,
      quantity:                  qty,
      unit:                      e.unit,
      unit_price:                up,
      flat_amount:               null,
      notes:                     e.description || null,
      pricing_product_id:        isMat ? (lookup?.productId        ?? null) : null,
      pricing_product_name:      isMat ? (lookup?.productName      ?? null) : null,
      pricing_product_url:       isMat ? (lookup?.productUrl       ?? null) : null,
      pricing_product_image_url: isMat ? (lookup?.productImageUrl  ?? null) : null,
    };
  });

  logAudit({
    entityId: quote.collective_id || user.id, userId: user.id,
    action: 'AI entries generated', targetType: 'quote_section',
    targetId: sectionId, targetName: section.name,
    details: { quote_id: quoteId, entries_count: entries.length, labourOnly },
  });
  return Response.json({ entries });
}
