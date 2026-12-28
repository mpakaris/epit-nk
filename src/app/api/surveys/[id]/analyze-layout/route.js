import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { openaiChat } from '@/lib/aiService';
import { checkReadOnly } from '@/lib/readOnlyGuard';
import { aiPromptBlock } from '@/lib/aiGate';
import { promptBlockedResponse } from '@/lib/promptGuard';
import { isDocOwner } from '@/lib/docAccess';
import { MODELS } from '@/lib/aiModels';

export async function POST(request, { params }) {
  try {
    return await handlePost(request, { params });
  } catch (e) {
    const blocked = promptBlockedResponse(e);
    if (blocked) return blocked;
    throw e;
  }
}

async function handlePost(request, { params }) {
  const { id: surveyId } = await params;

  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });
  const { allowed: rlAllowed } = await globalRateLimit(`ai-call:${user.id}`, { limit: 30, windowSec: 3600 });
  if (!rlAllowed) return Response.json({ error: 'Túl sok kérés. Kérjük, próbáld újra később.' }, { status: 429 });


  const admin = createAdminClient();
  const { data: survey } = await admin.from('surveys')
    .select('owner_id, created_by, collective_id').eq('id', surveyId).is('deleted_at', null).single();
  if (!survey) return Response.json({ error: 'Not found' }, { status: 404 });

  const { data: profile } = await admin.from('profiles').select('role').eq('id', user.id).single();
  if (profile?.role !== 'superadmin') {
    const isOwner = isDocOwner(survey, user.id);
    if (!isOwner) {
      if (survey.collective_id) {
        const { data: mem } = await admin.from('collective_members')
          .select('collective_id').eq('collective_id', survey.collective_id)
          .eq('user_id', user.id).eq('status', 'active').maybeSingle();
        if (!mem) return Response.json({ error: 'Forbidden' }, { status: 403 });
      } else {
        return Response.json({ error: 'Forbidden' }, { status: 403 });
      }
    }
  }

  const readOnly = await checkReadOnly(admin, 'surveys', surveyId, profile?.role);
  if (readOnly) return readOnly;

  const { imageUrl } = await request.json();
  if (!imageUrl) return Response.json({ error: 'imageUrl required' }, { status: 400 });
  const r2Base = process.env.NEXT_PUBLIC_R2_PUBLIC_URL;
  if (r2Base && !imageUrl.startsWith(r2Base)) {
    return Response.json({ error: 'Invalid imageUrl' }, { status: 400 });
  }

  const aiBlocked = await aiPromptBlock(user.id);
  if (aiBlocked) return aiBlocked;

  let parsed;
  try {
    const { content } = await openaiChat({
      messages: [
        {
          role: 'system',
          content: `You are an expert at reading architectural floor plans.
Identify every distinct room or space. For each extract:
- name: Hungarian room name (Nappali, Konyha, Hálószoba, Fürdőszoba, WC, Előtér, Előszoba, Gardrób, Terasz, Erkély, Garázs, Tároló, Dolgozószoba, Étkező, Közlekedő, Lépcső stb.)
- width_m: narrower dimension in meters — null if not annotated
- length_m: longer dimension in meters — null if not annotated
- size_m2: floor area in m² if annotated directly (e.g. "12.4 m²" or "12.4 nm") — null if not shown. If width and length are both present, do NOT calculate this; leave it null.
- door_count: integer, number of door symbols (arc/swing indicators) entering this room
- window_count: integer, number of window symbols (parallel lines in wall gaps) in this room

Rules: convert cm/mm to meters. Never estimate — only return values clearly marked on the plan.

Respond ONLY with valid JSON: { "rooms": [ { "name": "...", "width_m": 3.5, "length_m": 4.2, "size_m2": null, "door_count": 1, "window_count": 2 } ] }`,
        },
        {
          role: 'user',
          content: [
            { type: 'text', text: 'Analyze this floor plan and extract all rooms.' },
            { type: 'image_url', image_url: { url: imageUrl, detail: 'high' } },
          ],
        },
      ],
      model: MODELS.small, maxTokens: 1500,
      callType: 'analyze_layout', userId: user.id,
      entityType: 'survey', entityId: surveyId,
    });
    parsed = JSON.parse(content);
  } catch {
    return Response.json({ error: 'Az AI nem tudta elemezni az alaprajzot.' }, { status: 500 });
  }

  const toM = v => typeof v === 'number' && isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : null;
  const rooms = (Array.isArray(parsed?.rooms) ? parsed.rooms : [])
    .map(r => ({
      name:         String(r.name || '').trim().substring(0, 100),
      width_m:      toM(r.width_m),
      length_m:     toM(r.length_m),
      size_m2:      toM(r.size_m2),
      door_count:   typeof r.door_count   === 'number' ? Math.max(0, Math.round(r.door_count))   : 0,
      window_count: typeof r.window_count === 'number' ? Math.max(0, Math.round(r.window_count)) : 0,
    }))
    .filter(r => r.name);

  return Response.json({ rooms });
}
