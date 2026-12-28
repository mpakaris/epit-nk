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
    .select('owner_id, created_by, collective_id, is_read_only').eq('id', surveyId).is('deleted_at', null).single();
  if (!survey) return Response.json({ error: 'Not found' }, { status: 404 });

  const access = await checkSurveyAccess(admin, survey, user.id, surveyId);
  if (!access.allowed) return Response.json({ error: 'Forbidden' }, { status: 403 });

  if (profile.role !== 'superadmin' && survey.is_read_only)
    return Response.json({ error: 'Ez a dokumentum csak olvasható.', read_only: true }, { status: 403 });

  const { data: entry } = await admin.from('survey_entries')
    .select('name, width_m, length_m, height_m, window_count, door_count').eq('id', entryId).eq('survey_id', surveyId).single();
  if (!entry) return Response.json({ error: 'Helyiség nem található' }, { status: 404 });

  const { transcript } = await request.json();
  if (!transcript?.trim()) return Response.json({ error: 'Nincs szöveg' }, { status: 400 });

  const aiBlocked = await aiPromptBlock(user.id);
  if (aiBlocked) return aiBlocked;

  const currentDims = [
    entry.width_m  != null ? `szélesség: ${entry.width_m} m` : null,
    entry.length_m != null ? `hosszúság: ${entry.length_m} m` : null,
    entry.height_m != null ? `belmagasság: ${entry.height_m} m` : null,
    entry.window_count > 0 ? `${entry.window_count} ablak` : null,
    entry.door_count   > 0 ? `${entry.door_count} ajtó`   : null,
  ].filter(Boolean).join(', ');

  const userPrompt = `Helyiség: ${userText(entry.name, 300)}${currentDims ? ` (jelenlegi adatok: ${currentDims})` : ''}

Hangfelvétel átirata:
${userText(transcript)}

Azonosítsd ki a HELYISÉG méreti adatait és írj tömör leírást a munkákról.

Szabályok:
- Csak azt add meg, amit az átiratban EXPLICITEN mondtak — ne becsülj
- width_m és length_m: KIZÁRÓLAG a HELYISÉG oldalainak mérete (pl. "5 méter széles", "6 méter hosszú szoba"). Ha az átirat fal, osztófal, burkolat vagy más építési elem méretét mondja — az NEM a helyiség mérete, azt hagyd null-on.
- size_m2: ha az átirat a HELYISÉG alapterületét mondja (pl. "30 négyzetméteres szoba", "30 m² helyiség") — add meg. Ha nincs ilyen, null.
- height_m: a HELYISÉG belmagassága (mennyezet magassága). Ha egy fal magassága egyezik a belmagassággal, az arra is vonatkozhat.
- door_count: a HELYISÉGBE BEÉPÍTENDŐ ÖSSZES ajtó száma (pl. "2 ajtót teszünk be" → 2)
- A description: tömör, olvasható összefoglaló a munkákról és állapotokról (töltelékszavak nélkül)
- Ha adat nincs az átiratban, azt null-ként add meg

Válasz KIZÁRÓLAG ebben a JSON formátumban:
{
  "width_m":      number|null,
  "length_m":     number|null,
  "height_m":     number|null,
  "size_m2":      number|null,
  "window_count": number|null,
  "door_count":   number|null,
  "description":  "string|null"
}`;

  let aiData;
  try {
    const { content } = await openaiChat({
      messages: [{ role: 'user', content: userPrompt }],
      model: MODEL, temperature: 0.1, maxTokens: 400,
      callType: 'fill_entry', userId: user.id,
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
    width_m:      typeof aiData.width_m  === 'number' && isFinite(aiData.width_m)  && aiData.width_m  > 0 ? aiData.width_m  : null,
    length_m:     typeof aiData.length_m === 'number' && isFinite(aiData.length_m) && aiData.length_m > 0 ? aiData.length_m : null,
    height_m:     typeof aiData.height_m === 'number' && isFinite(aiData.height_m) && aiData.height_m > 0 ? aiData.height_m : null,
    size_m2:      typeof aiData.size_m2  === 'number' && isFinite(aiData.size_m2)  && aiData.size_m2  > 0 ? aiData.size_m2  : null,
    window_count: typeof aiData.window_count === 'number' ? Math.round(aiData.window_count) : null,
    door_count:   typeof aiData.door_count   === 'number' ? Math.round(aiData.door_count)   : null,
    description:  typeof aiData.description === 'string'  ? aiData.description.substring(0, 1000) : null,
  };

  return Response.json({ fields });
}
