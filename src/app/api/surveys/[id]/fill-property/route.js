import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { openaiChat } from '@/lib/aiService';
import { checkSurveyAccess } from '@/lib/surveyAccess';
import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { aiPromptBlock } from '@/lib/aiGate';
import { userText, promptBlockedResponse } from '@/lib/promptGuard';
import { MODELS } from '@/lib/aiModels';

const MODEL = MODELS.small;

export async function POST(request, { params }) {
  const { id: surveyId } = await params;

  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });
  const { allowed: rlAllowed } = await globalRateLimit(`ai-call:${user.id}`, { limit: 30, windowSec: 3600 });
  if (!rlAllowed) return Response.json({ error: 'Túl sok kérés. Kérjük, próbáld újra később.' }, { status: 429 });


  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles').select('role').eq('id', user.id).single();
  if (!profile) return Response.json({ error: 'Forbidden' }, { status: 403 });

  const { data: survey } = await admin.from('surveys')
    .select('owner_id, created_by, collective_id, is_read_only').eq('id', surveyId).is('deleted_at', null).single();
  if (!survey) return Response.json({ error: 'Not found' }, { status: 404 });

  const access = await checkSurveyAccess(admin, survey, user.id, surveyId);
  if (!access.allowed) return Response.json({ error: 'Forbidden' }, { status: 403 });

  if (profile.role !== 'superadmin' && survey.is_read_only)
    return Response.json({ error: 'Ez a dokumentum csak olvasható.', read_only: true }, { status: 403 });

  const { transcript } = await request.json();
  if (!transcript?.trim()) return Response.json({ error: 'Nincs szöveg' }, { status: 400 });

  const aiBlocked = await aiPromptBlock(user.id);
  if (aiBlocked) return aiBlocked;

  const systemPrompt = `Te egy tapasztalt magyar építőipari szakember asszisztense vagy. Csak JSON-t adsz vissza, semmi mást.`;

  const userPrompt = `Az alábbi hangfelvétel-átirat egy ingatlan általános adatait tartalmazza.
Azonosítsd ki az adatokat és töltsd ki a struktúrált mezőket.

Átirat:
${userText(transcript)}

Fűtési típus lehetséges értékei: "radiátor", "padlófűtés", "hőszivattyú", "gázkazán", "olajkazán", "elektromos", "egyéb"
Ha több fűtési típus van, vesszővel elválasztva add meg (pl. "gázkazán, padlófűtés").

Válasz KIZÁRÓLAG ebben a JSON formátumban (ismeretlen érték = null):
{
  "plot_size_m2": number|null,
  "garden_size_m2": number|null,
  "electrical_phases": 1|3|null,
  "electrical_ampere": number|null,
  "electrical_voltage": number|null,
  "heating_type": "string"|null,
  "property_notes": "string"|null
}`;

  let aiData;
  try {
    const { content } = await openaiChat({
      messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userPrompt }],
      model: MODEL, temperature: 0.1, maxTokens: 500,
      callType: 'fill_property', userId: user.id,
      entityType: 'survey', entityId: surveyId,
    });
    aiData = JSON.parse(content);
  } catch (e) {
    const blocked = promptBlockedResponse(e);
    if (blocked) return blocked;
    if (e instanceof SyntaxError) return Response.json({ error: 'AI válasz feldolgozási hiba' }, { status: 502 });
    return Response.json({ error: `AI hiba: ${e.message}` }, { status: 502 });
  }

  const fields = {
    plot_size_m2:       typeof aiData.plot_size_m2 === 'number'       ? aiData.plot_size_m2       : null,
    garden_size_m2:     typeof aiData.garden_size_m2 === 'number'     ? aiData.garden_size_m2     : null,
    electrical_phases:  aiData.electrical_phases === 1 || aiData.electrical_phases === 3 ? aiData.electrical_phases : null,
    electrical_ampere:  typeof aiData.electrical_ampere === 'number'  ? aiData.electrical_ampere  : null,
    electrical_voltage: typeof aiData.electrical_voltage === 'number' ? aiData.electrical_voltage : null,
    heating_type:       typeof aiData.heating_type === 'string'       ? aiData.heating_type.substring(0, 200) : null,
    property_notes:     typeof aiData.property_notes === 'string'     ? aiData.property_notes.substring(0, 2000) : null,
  };

  return Response.json({ fields });
}
