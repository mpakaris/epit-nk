import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { openaiChat } from '@/lib/aiService';
import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { logAudit } from '@/lib/audit';
import { fetchOwnTemplates, fetchDefaultTemplates, fetchPastQuoteContext } from '@/lib/aiContext';
import { LABOUR_RULES, MAX_LINES, WORK_TYPES, contextBlock, workOnly } from '@/lib/labourPrompt';
import { lineQuantity } from '@/lib/aiQuantity';
import { fetchPriceList, priceListBlock, priceLines, stepsFor } from '@/lib/priceList';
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
  if (!transcript?.trim()) return Response.json({ error: 'No transcript' }, { status: 400 });

  const aiBlocked = await aiPromptBlock(user.id);
  if (aiBlocked) return aiBlocked;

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

  // ── Context ─────────────────────────────────────────────────────────────────
  const queryText = [section.name, section.description, transcript].filter(Boolean).join(' — ');
  const [own, defaults, past, priceList] = await Promise.all([
    fetchOwnTemplates(admin, user.id),
    fetchDefaultTemplates(admin, queryText),
    fetchPastQuoteContext(admin, user.id, queryText, { sessionId, entityType: 'quote_section', entityId: sectionId }),
    fetchPriceList(admin),
  ]);
  const context = contextBlock({ own: own.text, defaults, past });

  const systemPrompt = `Te egy tapasztalt magyar építőipari vállalkozó vagy. Rövid ajánlati tételsort készítesz. Csak JSON-t adsz vissza, árat nem adsz meg.

${LABOUR_RULES}`;

  const userPrompt = `JSON választ várunk. Szekció: ${userText(section.name, 300)}${dimParts.length ? ` (${dimParts.join(', ')})` : ''}
${section.description ? `Leírás: ${userText(section.description)}` : ''}

A vállalkozó ezt mondta / írta:
${userText(transcript.trim())}

${context}

${priceListBlock(priceList)}

MENNYISÉG — az alkalmazás számítja ki, te a basis-t és a rate-t add meg:
  basis: "floor_area"(${dims.floor_area != null ? dims.floor_area.toFixed(1)+' m²' : 'ismeretlen'}) | "wall_area"(${dims.wall_area != null ? dims.wall_area.toFixed(1)+' m²' : 'ismeretlen'}) | "paint_area"(${dims.paint_area != null ? dims.paint_area.toFixed(1)+' m²' : 'ismeretlen'}) | "total_area"(${dims.total_area != null ? dims.total_area.toFixed(1)+' m²' : 'ismeretlen'}) | "fixed"
  m²-es munkánál unit="m²" és rate=1; átalánynál basis="fixed", rate=1, unit="alk". Kimondott mennyiség: basis="fixed". Ha price_code-ot adsz, a unit az árlista-sor egysége legyen.

Válasz KIZÁRÓLAG ebben a JSON formátumban:
{
  "entries": [
    { "entry_type": "labour|transport|equipment|other", "short_name": "string (max 6 szó)", "description": "string or null", "unit": "string", "basis": "floor_area|wall_area|ceiling_area|paint_area|total_area|fixed", "rate": number, "price_code": "string or null" }
  ]
}`;

  // ── Call the model ────────────────────────────────────────────────────────────────
  let aiData;
  try {
    const { content } = await openaiChat({
      messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userPrompt }],
      model: MODEL, temperature: 0.3, maxTokens: 6000,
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

  const rawEntries = workOnly(aiData.entries).slice(0, MAX_LINES)
    .map(e => ({
      entry_type:   WORK_TYPES.includes(e.entry_type) ? e.entry_type : 'labour',
      short_name:   String(e.short_name || e.description || '').trim().substring(0, 120),
      description:  e.description ? String(e.description).trim().substring(0, 500) : null,
      unit:         e.unit ? String(e.unit).substring(0, 30) : null,
      basis:        e.basis || 'fixed',
      rate:         e.rate,
      price_code:   e.price_code,
    }))
    .filter(e => e.short_name);

  const prices = priceLines(rawEntries.map(e => ({
    name: e.short_name, unit: e.unit, price_code: e.price_code,
  })), { own: own.prices, list: priceList });

  const entries = rawEntries.map((e, idx) => {
    const { quantity, priceable } = lineQuantity(e, dims);
    return {
    entry_type:       e.entry_type,
    work_description: e.short_name,
    quantity,
    unit:             e.unit,
    unit_price:       priceable && prices[idx] != null ? Math.round(prices[idx]) : null,
    flat_amount:      null,
    notes:            e.description || null,
    steps:            stepsFor(e, priceList),
    };
  });

  logAudit({
    entityId: quote.collective_id || user.id, userId: user.id,
    action: 'AI entries generated', targetType: 'quote_section',
    targetId: sectionId, targetName: section.name,
    details: { quote_id: quoteId, entries_count: entries.length },
  });
  return Response.json({ entries });
}
