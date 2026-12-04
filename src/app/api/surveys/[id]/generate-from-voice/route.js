import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logOpenAiUsage } from '@/lib/waAssistant/logAiUsage';
import { logAudit } from '@/lib/audit';
import { checkSurveyAccess } from '@/lib/surveyAccess';
import { globalRateLimit } from '@/lib/rateLimitGlobal';

const MODEL = 'gpt-4o';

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

  const apiKey = process.env.OPEN_AI_OCR_KEY;
  if (!apiKey) return Response.json({ error: 'AI konfigurációs hiba' }, { status: 500 });

  const transcripts = notes.map((n, i) => `Recording ${i + 1}: "${n.text.trim()}"`).join('\n\n');

  const systemPrompt = `You are a construction site survey assistant. You parse voice recording transcripts into a structured survey with rooms/areas and their work items.

CRITICAL RULES:
1. Respond in the SAME LANGUAGE as the transcripts (if transcripts are in English, respond in English; if Hungarian, respond in Hungarian; etc.)
2. EVERY entry MUST have a non-empty "items" array — never return an empty items array
3. Return ONLY valid JSON with no extra text, no markdown, no code blocks

MATERIAL vs LABOUR — the most important distinction:

MATERIALS (entry_type: "material") — list every physical consumable SEPARATELY:
  "needs painting" → Paint, Primer/base coat, Filler compound, Masking tape, Protective foil
  "needs tiling"   → Tiles, Tile adhesive, Grout, Tile spacers, Waterproofing membrane (if wet room)

LABOUR (entry_type: "labour") — group related micro-steps into ONE meaningful work item:
  ✓ "Painting" covers: masking, covering furniture/floors with foil, applying primer, painting, cleanup — ONE item
  ✓ "Tiling" covers: surface prep, adhesive spreading, laying tiles, grouting — ONE item
  ✗ Do NOT make "Apply masking tape" or "Cover floor with foil" separate labour items — those are sub-steps

WHEN TO SPLIT LABOUR into multiple items (only for genuinely distinct work phases):
  "needs painting" → Wall surface preparation (filling cracks, sanding) + Wall painting — TWO labour items because prep and painting are distinct skills/invoicing phases
  "needs tiling"   → Demolish old tiles + New tiling — TWO if demolition is mentioned
  "needs plastering" → Plastering + Painting — TWO because they're different trades

RULE OF THUMB: separate labour items only when a skilled contractor would invoice them on separate line items.`;

  const userPrompt = `Parse these voice recordings into a structured construction survey.

${transcripts}

For each room/area identified:
- Extract its name (use "General" if unclear)
- Extract any dimensions mentioned (width, length, height in meters; area in m²; window/door counts)
- For each type of work mentioned, list all materials as individual items, then 1–3 labour items (grouped by work phase)

entry_type values:
- "material" for physical consumables (paint, tiles, adhesive, foil, tape, etc.)
- "labour" for work tasks (painting, tiling, plumbing, etc.)
- "equipment" for machinery rental
- "other" for anything else

Return ONLY this JSON (no other text):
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
        { "description": "string", "quantity": number or null, "unit": "string or null", "entry_type": "material|labour|equipment|other" }
      ]
    }
  ]
}`;

  let aiData;
  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.3,
        max_tokens: 3000,
      }),
    });
    const raw = await res.json();
    if (!res.ok) return Response.json({ error: raw.error?.message || 'AI hiba' }, { status: 502 });
    logOpenAiUsage({ phoneNumber: null, userId: user.id, model: MODEL, callType: 'generate_from_voice', usage: raw.usage }).catch(() => {});
    try {
      aiData = JSON.parse(raw.choices[0].message.content);
      console.log('[generate-from-voice] AI response entries:', aiData.entries?.length, '| first entry items:', aiData.entries?.[0]?.items?.length);
    } catch {
      console.error('[generate-from-voice] JSON parse failed:', raw.choices?.[0]?.message?.content?.slice(0, 300));
      return Response.json({ error: 'AI válasz feldolgozási hiba' }, { status: 502 });
    }
  } catch (e) {
    console.error('[generate-from-voice] fetch error:', e.message);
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

    const toInsert = items.map((item, j) => ({
      survey_id:    surveyId,
      entry_id:     entry.id,
      owner_id:     user.id,
      created_by:   user.id,
      description:  item.description,
      quantity:     item.quantity != null ? Number(item.quantity) : null,
      unit:         item.unit || null,
      entry_type:   validTypes.has(item.entry_type) ? item.entry_type : 'material',
      source:       'user_note',
      is_confirmed: true,
      sort_order:   j,
    }));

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
