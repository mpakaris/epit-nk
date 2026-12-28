import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { openaiChat } from '@/lib/aiService';
import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { aiPromptBlock } from '@/lib/aiGate';
import { userText, promptBlockedResponse } from '@/lib/promptGuard';
import { isDocOwner } from '@/lib/docAccess';
import { MODELS } from '@/lib/aiModels';

const MODEL = MODELS.small;

export async function POST(request, { params }) {
  const { id: quoteId } = await params;

  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });
  const { allowed: rlAllowed } = await globalRateLimit(`ai-call:${user.id}`, { limit: 30, windowSec: 3600 });
  if (!rlAllowed) return Response.json({ error: 'Túl sok kérés. Kérjük, próbáld újra később.' }, { status: 429 });


  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles')
    .select('id, role').eq('id', user.id).single();
  if (!profile) return Response.json({ error: 'Forbidden' }, { status: 403 });

  const { data: quote } = await admin.from('quotes')
    .select('id, owner_id, created_by, collective_id, is_read_only').eq('id', quoteId).is('deleted_at', null).single();
  if (!quote) return Response.json({ error: 'Ajánlat nem található' }, { status: 404 });

  if (profile.role !== 'superadmin') {
    const isOwner = isDocOwner(quote, user.id);
    if (!isOwner) {
      if (!quote.collective_id) return Response.json({ error: 'Forbidden' }, { status: 403 });
      const { data: mem } = await admin.from('collective_members')
        .select('role').eq('collective_id', quote.collective_id)
        .eq('user_id', user.id).eq('status', 'active').maybeSingle();
      if (!mem) return Response.json({ error: 'Forbidden' }, { status: 403 });
    }
  }

  if (profile.role !== 'superadmin' && quote.is_read_only)
    return Response.json({ error: 'Ez a dokumentum csak olvasható.', read_only: true }, { status: 403 });

  const { transcript, sectionId } = await request.json();
  if (!transcript?.trim()) return Response.json({ error: 'Nincs szöveg' }, { status: 400 });

  // Optional section context for quantity calculations
  let sectionContext = '';
  if (sectionId) {
    const { data: section } = await admin.from('quote_sections')
      .select('name, width_m, length_m, size_m2, height_m, window_count, door_count')
      .eq('id', sectionId).eq('quote_id', quoteId).single();
    if (section) {
      const w = Number(section.width_m), l = Number(section.length_m), h = Number(section.height_m);
      const area   = w > 0 && l > 0 ? w * l : (section.size_m2 ? Number(section.size_m2) : null);
      const perim  = w > 0 && l > 0 ? 2 * (w + l) : null;
      const wallM2 = perim && h > 0 ? Math.max(0, perim * h - (section.window_count || 0) * 1.5 - (section.door_count || 0) * 2.0) : null;
      const parts  = [];
      if (area)   parts.push(`${area.toFixed(1)} m² alapterület`);
      if (h > 0)  parts.push(`${h} m belmagasság`);
      if (wallM2) parts.push(`~${wallM2.toFixed(1)} m² falfelület`);
      if (parts.length) sectionContext = `\nSzekció: "${section.name}" (${parts.join(', ')})`;
    }
  }

  const aiBlocked = await aiPromptBlock(user.id);
  if (aiBlocked) return aiBlocked;

  const systemPrompt = `Te egy tapasztalt magyar építőipari szakember asszisztense vagy. Egyetlen árajánlat-tételt elemzel és strukturált JSON-t adsz vissza, semmi mást.`;

  const userPrompt = `Elemezd az alábbi hangfelvétel-átiratot és azonosítsd EGYETLEN árajánlat-tételt.${sectionContext}

Átirat:
${userText(transcript)}

entry_type szabályok:
- "material" = anyag, alapanyag (csempe, festék, gipszkarton…) → quantity × unit_price
- "labour"   = munkadíj, beépítés (csempézés, festés, szerelés…) → quantity × unit_price
- "equipment" = gép-/eszközbérlés → flat_amount
- "transport" = szállítás → flat_amount
- "other"    = egyéb → flat_amount

Ha a szekcióban vannak méretek és a tétel mennyisége levezethető (pl. festés → falfelület), számítsd ki a mennyiséget.
Ha egységár nincs megadva, hagyd null-on.

Válasz KIZÁRÓLAG ebben a JSON formátumban, egyetlen objektum:
{
  "entry_type": "material|labour|equipment|transport|other",
  "work_description": "string",
  "quantity": number|null,
  "unit": "string|null",
  "unit_price": number|null,
  "flat_amount": number|null,
  "notes": "string|null"
}`;

  let aiData;
  try {
    const { content } = await openaiChat({
      messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userPrompt }],
      model: MODEL, temperature: 0.2, maxTokens: 300,
      callType: 'parse_quote_entry', userId: user.id,
      entityType: 'quote', entityId: quoteId,
    });
    aiData = JSON.parse(content);
  } catch (e) {
    const blocked = promptBlockedResponse(e);
    if (blocked) return blocked;
    if (e instanceof SyntaxError) return Response.json({ error: 'AI válasz feldolgozási hiba' }, { status: 502 });
    return Response.json({ error: `AI hiba: ${e.message}` }, { status: 502 });
  }

  const validTypes = new Set(['material', 'labour', 'equipment', 'transport', 'other']);
  const entry = {
    entry_type:       validTypes.has(aiData.entry_type) ? aiData.entry_type : 'other',
    work_description: String(aiData.work_description || '').substring(0, 500),
    quantity:         typeof aiData.quantity === 'number' && isFinite(aiData.quantity) ? aiData.quantity : null,
    unit:             aiData.unit ? String(aiData.unit).substring(0, 30) : null,
    unit_price:       typeof aiData.unit_price === 'number' && isFinite(aiData.unit_price) ? Math.round(aiData.unit_price) : null,
    flat_amount:      typeof aiData.flat_amount === 'number' && isFinite(aiData.flat_amount) ? Math.round(aiData.flat_amount) : null,
    notes:            aiData.notes ? String(aiData.notes).substring(0, 300) : null,
  };
  if (!entry.work_description) return Response.json({ error: 'Nem sikerült értelmezni a tételt' }, { status: 422 });

  return Response.json({ entry });
}
