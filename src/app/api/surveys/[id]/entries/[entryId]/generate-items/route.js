import { logAudit } from '@/lib/audit';
import { updateProposal, removeProposal } from '@/lib/itemProposal';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { openaiChat } from '@/lib/aiService';
import { checkSurveyAccess } from '@/lib/surveyAccess';
import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { aiPromptBlock } from '@/lib/aiGate';
import { userText, promptBlockedResponse } from '@/lib/promptGuard';
import { fetchOwnTemplates, fetchDefaultTemplates, fetchPastQuoteContext } from '@/lib/aiContext';
import { LABOUR_RULES, MAX_LINES, WORK_TYPES, contextBlock, workOnly } from '@/lib/labourPrompt';
import { lineQuantity, updatedUnitPrice } from '@/lib/aiQuantity';
import { fetchPriceList, priceListBlock, priceLines, stepsFor } from '@/lib/priceList';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';
import { stepsColumn } from '@/lib/itemSteps';

const MODEL = 'gpt-6.2-sol';

async function fetchExistingItems(admin, surveyId, entryId) {
  const { data } = await admin.from('survey_entry_items')
    .select('id, description, entry_type, unit, quantity, sort_order, created_by, suggested_unit_price_huf, suggested_price_huf, is_price_estimated')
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
  const sessionId = crypto.randomUUID();

  const [existingItems, own, defaults, past, priceList] = await Promise.all([
    fetchExistingItems(admin, surveyId, entryId),
    fetchOwnTemplates(admin, user.id),
    fetchDefaultTemplates(admin, queryText),
    fetchPastQuoteContext(admin, user.id, queryText, { sessionId, entityType: 'survey_entry', entityId: entryId }),
    fetchPriceList(admin),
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
  const systemPrompt = `Te egy tapasztalt magyar építőipari vállalkozó vagy. Rövid munkatervet készítesz egy helyiségre. Csak JSON-t adsz vissza, árat nem adsz meg.

${LABOUR_RULES}`;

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

  // Unreviewed additions are not in the list above; naming them stops the AI adding them twice
  const { data: waiting } = await admin.from('survey_entry_items')
    .select('description').eq('survey_id', surveyId).eq('entry_id', entryId).eq('is_confirmed', false);

  const context = contextBlock({ own: own.text, defaults, past });
  const waitingForPrompt = waiting?.length ? `\nMár javasolt, jóváhagyásra vár (ne add hozzá újra): ${waiting.map(i => userText(i.description, 200)).join('; ')}` : '';

  const userPrompt = `Helyiség: ${userText(entry.name, 300)}${dimParts.length ? ` (${dimParts.join(', ')})` : ''}
Feladat leírása:
${userText(entry.description || '(nincs leírás — a helyiség nevéből következtess)')}
${deltaPrompt ? `\nA VÁLLALKOZÓ MOST EZT KÉRI: "${deltaPrompt}"` : ''}

${existingForPrompt}${waitingForPrompt}

${context}

${priceListBlock(priceList)}

FELADATOD: ${deltaPrompt
  ? 'Elemezd a jelenlegi tételeket és a kérést. Döntsd el, melyik tételt kell hozzáadni, módosítani vagy eltávolítani.'
  : 'Adj vissza rövid munkatervet ehhez a helyiséghez.'}

Szabályok:
1. A már meglévő tételeket ne ismételd.
2. "explicit": true = a vállalkozó kérte, false = szakmai következtetés.
3. "remove" CSAK akkor, ha a vállalkozó kimondta, hogy törölni akar; egyébként üres.
4. Ha a vállalkozó területet, méretet vagy darabszámot mondott, az basis="fixed", rate=az a szám.

MENNYISÉG — az app számítja ki, te a basis-t és a rate-t add meg:
  "floor_area" (${area != null ? area.toFixed(1) + ' m²' : 'ismeretlen'}) | "wall_area" (${wallM2 != null ? wallM2.toFixed(1) + ' m²' : 'ismeretlen'}) | "ceiling_area" (${area != null ? area.toFixed(1) + ' m²' : 'ismeretlen'}) | "paint_area" (fal + mennyezet) | "total_area" (padló + fal) | "fixed"
  m²-es munkánál unit="m²" és rate=1; átalánynál basis="fixed", rate=1, unit="alk". Ha price_code-ot adsz, a unit az árlista-sor egysége legyen.

Válasz KIZÁRÓLAG ebben a JSON formátumban:
{
  "add":    [ { "description": "string (max 6 szó)", "entry_type": "labour|transport|equipment|other", "unit": "string", "basis": "string", "rate": number, "explicit": true|false, "price_code": "string or null" } ],
  "update": [ { "id": "existing-item-id", "description": "string (optional)", "unit": "string (optional)", "basis": "string (optional)", "rate": number, "price_code": "string or null" } ],
  "remove": [ "existing-item-id" ]
}`;

  let aiData;
  try {
    const { content } = await openaiChat({
      messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userPrompt }],
      model: MODEL, temperature: 0.3, maxTokens: 8000,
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

  const toAdd    = workOnly(aiData.add).slice(0, MAX_LINES);
  const toUpdate = (aiData.update || []);
  const toRemove = (aiData.remove || []);
  const validTypes = new Set(WORK_TYPES);

  // Quantities are computed here from basis + rate — never trust AI arithmetic

  // ── Apply removes ─────────────────────────────────────────────────────────────
  const validExistingIds = new Set(existingItems.filter(i => manages || i.created_by === user.id).map(i => i.id));
  const safeRemoveIds = toRemove.filter(id => validExistingIds.has(id));
  // Nothing existing changes here: the contractor accepts or rejects each proposal
  const proposals = new Map(safeRemoveIds.map(id => [id, removeProposal]));
  const updates = new Map();
  for (const upd of toUpdate) updates.set(upd.id, { ...updates.get(upd.id), ...upd });

  // ── Propose updates ───────────────────────────────────────────────────────────
  for (const upd of updates.values()) {
    if (!validExistingIds.has(upd.id) || safeRemoveIds.includes(upd.id)) continue;
    const existing = existingItems.find(i => i.id === upd.id);
    const patch = {};
    if (upd.description) patch.description = upd.description.trim();
    if (upd.unit)        patch.unit        = upd.unit;
    if (upd.entry_type && validTypes.has(upd.entry_type)) patch.entry_type = upd.entry_type;
    if (upd.basis != null && upd.rate != null) {
      const unit = patch.unit || existing?.unit || '';
      const { quantity: qty, priceable } = lineQuantity({ unit, basis: upd.basis, rate: upd.rate }, dims);
      patch.quantity = qty;
      // A price the contractor typed is never replaced; a changed unit drops an estimate
      const [matched] = priceLines([{
        name: patch.description || existing?.description || '',
        unit: patch.unit || existing?.unit || '',
        price_code: upd.price_code,
      }], { own: own.prices, list: priceList });
      const isMaterial = (patch.entry_type || existing?.entry_type) === 'material';
      const { unitPrice, typed } = updatedUnitPrice({
        existing, unit, matched: isMaterial || !priceable ? null : matched,
      });
      if (unitPrice != null) {
        patch.suggested_unit_price_huf = Math.round(unitPrice);
        patch.suggested_price_huf      = Math.round(qty * unitPrice);
        patch.is_price_estimated       = !typed;
      } else if (unit !== (existing?.unit || '')) {
        patch.suggested_unit_price_huf = null;
        patch.suggested_price_huf      = null;
      }
    }
    const proposal = updateProposal(existing, patch);
    if (proposal) proposals.set(upd.id, proposal);
  }

  // A newer proposal replaces an older one
  for (const [itemId, proposed_change] of proposals) {
    const { error } = await admin.from('survey_entry_items').update({ proposed_change }).eq('id', itemId);
    if (error) return Response.json({ error: error.message }, { status: 500 });
  }

  // ── Insert new items ──────────────────────────────────────────────────────────
  const prices = priceLines(toAdd.map(i => ({
    name: i.description, unit: i.unit, price_code: i.price_code,
  })), { own: own.prices, list: priceList });

  const existingMaxSort = existingItems.length
    ? Math.max(...existingItems.map(i => i.sort_order ?? 0))
    : -1;

  const rows = toAdd.map((item, idx) => {
    const { quantity: qty, priceable } = lineQuantity(item, dims);
    const unitPrice = priceable && prices[idx] != null ? Math.round(prices[idx]) : null;
    return {
      survey_id:                 surveyId,
      entry_id:                  entryId,
      owner_id:                  user.id,
      created_by:                user.id,
      description:               (item.description || '').trim(),
      quantity:                  qty,
      unit:                      item.unit || null,
      entry_type:                validTypes.has(item.entry_type) ? item.entry_type : 'labour',
      source:                    item.explicit ? 'user_note' : 'ai_suggestion',
      is_confirmed:              false, // the contractor accepts or rejects every AI item
      sort_order:                existingMaxSort + 1 + idx,
      suggested_unit_price_huf:  unitPrice != null ? Math.round(unitPrice) : null,
      suggested_price_huf:       unitPrice != null ? Math.round(qty * unitPrice) : null,
      is_price_estimated:        unitPrice != null,
      ...stepsColumn(stepsFor(item, priceList)),
    };
  }).filter(i => i.description);

  const { data: inserted, error: insertErr } = rows.length
    ? await admin.from('survey_entry_items').insert(rows, { defaultToNull: false }).select()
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

  logAudit({ entityId: survey.collective_id || user.id, userId: user.id, userName: '', action: 'Survey items AI-suggested', targetType: 'survey_entry', targetId: entryId, details: { surveyId, added: inserted?.length || 0, proposed: proposals.size } });

  return Response.json({ items: allItems || [], confirmed, pending, added: inserted?.length || 0, proposed: proposals.size });
}
