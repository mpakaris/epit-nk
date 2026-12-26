import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { checkSurveyAccess } from '@/lib/surveyAccess';
import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { generateWorkProgram } from '@/lib/generateWorkProgram';
import { aiPromptBlock } from '@/lib/aiGate';
import { promptBlockedResponse } from '@/lib/promptGuard';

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

  const body = await request.json().catch(() => ({}));
  const labourOnly = body.labourOnly === true;

  const notes = (survey.voice_notes || []).filter(n => n.text?.trim());
  if (notes.length === 0) return Response.json({ entries_count: 0, items_count: 0 });

  const aiBlocked = await aiPromptBlock(user.id);
  if (aiBlocked) return aiBlocked;

  const text = notes.map(n => n.text.trim()).join(' ');
  const openaiKey = process.env.OPEN_AI_OCR_KEY;

  let result;
  try {
    result = await generateWorkProgram(admin, {
      text,
      userId: user.id,
      labourOnly,
      openaiKey,
      callType: 'generate_from_voice',
    });
  } catch (e) {
    const blocked = promptBlockedResponse(e);
    if (blocked) return blocked;
    if (e instanceof SyntaxError) return Response.json({ error: 'AI válasz feldolgozási hiba' }, { status: 502 });
    return Response.json({ error: `AI hiba: ${e.message}` }, { status: 502 });
  }

  let totalItems = 0;

  for (let i = 0; i < result.entries.length; i++) {
    const e = result.entries[i];

    const { data: entry, error: entryErr } = await admin.from('survey_entries').insert({
      survey_id:        surveyId,
      name:             e.name,
      description:      e.description,
      width_m:          e.width_m,
      length_m:         e.length_m,
      height_m:         e.height_m,
      size_m2:          e.size_m2,
      window_count:     e.window_count,
      door_count:       e.door_count,
      sort_order:       i,
      created_by:       user.id,
      created_by_name:  profile.display_name || null,
    }).select('id').single();

    if (entryErr) {
      console.error('[generate-from-voice] entry insert error:', entryErr.message);
      continue;
    }

    if (!e.items.length) continue;

    const toInsert = e.items.map((item, j) => ({
      survey_id:                 surveyId,
      entry_id:                  entry.id,
      owner_id:                  user.id,
      created_by:                user.id,
      description:               item.description,
      quantity:                  item.quantity,
      unit:                      item.unit,
      entry_type:                item.entry_type,
      source:                    'user_note',
      is_confirmed:              true,
      sort_order:                j,
      suggested_unit_price_huf:  item.suggested_unit_price_huf,
      suggested_price_huf:       item.suggested_price_huf,
      is_price_estimated:        item.is_price_estimated,
      pricing_product_id:        item.pricing_product_id,
      pricing_product_name:      item.pricing_product_name,
      pricing_product_url:       item.pricing_product_url,
      pricing_product_image_url: item.pricing_product_image_url,
    }));

    const { data: ins, error: itemsErr } = await admin.from('survey_entry_items').insert(toInsert).select('id');
    if (itemsErr) console.error('[generate-from-voice] items insert error:', itemsErr.message);
    totalItems += (ins || []).length;
  }

  logAudit({
    entityId: survey.collective_id || user.id,
    userId:   user.id,
    userName: profile.display_name || '',
    action:   'Survey AI-generated from voice recordings',
    targetType: 'survey',
    targetId:   surveyId,
    details: { entries_count: result.entries.length, items_count: totalItems, notes_count: notes.length },
  });

  return Response.json({ entries_count: result.entries.length, items_count: totalItems });
}
