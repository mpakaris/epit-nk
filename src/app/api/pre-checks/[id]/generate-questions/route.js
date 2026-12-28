import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { openaiChat } from '@/lib/aiService';
import { logAudit } from '@/lib/audit';
import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { checkGate } from '@/lib/checkGate';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';
import { userText, promptBlockedResponse } from '@/lib/promptGuard';
import { MODELS } from '@/lib/aiModels';
import { aiPromptBlock } from '@/lib/aiGate';

export async function POST(request, { params }) {
  const { id } = await params;

  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const { allowed } = await globalRateLimit(`ai-call:${user.id}`, { limit: 30, windowSec: 3600 });
  if (!allowed) return Response.json({ error: 'Túl sok kérés. Kérjük, próbáld újra később.' }, { status: 429 });

  const { data: tierProfile } = await createAdminClient().from('profiles')
    .select('role, subscription_tier, is_subscription_premium, trial_ends_at')
    .eq('id', user.id).single();
  const gate = checkGate(tierProfile, 'pre_check');
  if (!gate.allowed) return Response.json({ error: gate.error, upgrade_required: gate.upgradeTarget }, { status: 403 });

  const admin = createAdminClient();
  const { data: preCheck } = await admin
    .from('pre_checks')
    .select('owner_id, collective_id, voice_notes, title')
    .eq('id', id)
    .eq('owner_id', user.id)
    .is('deleted_at', null)
    .single();

  if (!preCheck) return Response.json({ error: 'Not found' }, { status: 404 });
  const frozen = await checkCollectiveStatus(admin, preCheck.collective_id);
  if (frozen) return frozen;

  const notes = (preCheck.voice_notes || []).filter(n => n.text?.trim());
  if (!notes.length) return Response.json({ error: 'Nincs diktált szöveg a kérdések generálásához.' }, { status: 400 });

  const { data: profile } = await admin
    .from('profiles')
    .select('display_name')
    .eq('id', user.id)
    .single();

  const transcripts = notes.map((n, i) => `Felvétel ${i + 1}: "${n.text.trim()}"`).join('\n\n');

  const systemPrompt = `Te egy tapasztalt szakiparos asszisztens vagy. Feladatod: 5–7 rövid, egyértelmű kérdést generálni, amelyek segítségével a szakember eldöntheti, megéri-e kiszállni, és mire kell felkészülnie.

KÖTELEZŐ KÉRDÉSSZERKEZET (mindig ebben a sorrendben, az adott munkához igazítva):

1. A munka jellege — Újépítés/beépítés, átalakítás/módosítás, javítás/csere, vagy valami más?
   → answer_type: "choice", choices: munkafüggő 3–4 opció + "Nem tudom"

2. Érintett helyiségek — Hány helyiséget/területet érint a munka?
   → answer_type: "choice" vagy "number", pl. "1 helyiség", "2–3 helyiség", "több mint 3", "Nem tudom"

3. Hozzávetőleges méret/mennyiség — Mekkora a terület, vagy hány pont/csatlakozó/darab érintett?
   → answer_type: "number" vagy "choice" skálával (pl. "5 m² alatt", "5–15 m²", "15 m² felett", "Nem tudom")

4. Jelenlegi állapot — Újépítés/üres, meglévő felület bontással, régi épület/felújítás?
   → answer_type: "choice", choices: állapotfüggő 3–4 opció + "Nem tudom"

5. Munkafüggő specifikus kérdés a diktátum alapján — Pl. kell-e bontani? Van-e penész/vízkár/korábbi sérülés? Kell-e más szakember (villanyszerelő, vízvezetékes)?
   → answer_type: "yesno" vagy "choice"

6. (Opcionális, ha releváns) Még egy specifikus kérdés a diktátum alapján.

7. UTOLSÓ kérdés — mindig: "Van valami más, amit fontosnak tartasz megemlíteni?"
   → answer_type: "text", NEM kötelező

SZIGORÚ TILALMAK — soha ne szerepeljenek:
- Fotókérés (külön médiafelöltés lesz, ne pazaroljunk rá kérdést)
- Stílus, szín, anyagminőség, design preferencia
- Budget, ár
- Parkolás, megközelíthetőség, időpont
- Konkrét termékek, márkák, modellek

MINŐSÉGI SZABÁLYOK:
- Rövid, hétköznapi nyelv — semmi szakzsargon
- Ahol a vevő nem biztos: mindig adj "Nem tudom" opciót
- Semmi kötelező kitöltés olyannál, amit a vevő valószínűleg nem tud
- Válaszolj CSAK érvényes JSON-nal

Válasz típusok:
- "choice" — egy opció (choices tömb: 3–4 lehetőség)
- "yesno" — Igen / Nem / Nem tudom
- "number" — szám (m², db, stb.)
- "text" — rövid szöveges (csak az utolsó "van-e más" kérdéshez)`;

  const userPrompt = `Munka típusa:
${userText(preCheck.title, 200)}

A szakember ezt diktálta a telefonhívás után (kontextus a munka jellegéhez):
${userText(transcripts)}

Generálj 5–7 kérdést a fenti struktúra szerint. Igazítsd a kérdéseket és a válaszlehetőségeket a konkrét munkafajtához.

Visszaadandó JSON (semmi más):
{
  "questions": [
    {
      "id": "q1",
      "text": "...",
      "answer_type": "choice|yesno|number|text",
      "choices": ["...", "...", "Nem tudom"]
    }
  ]
}

"choices" csak "choice" típusnál kell.`;

  const aiBlocked = await aiPromptBlock(user.id);
  if (aiBlocked) return aiBlocked;

  let aiData;
  try {
    const { content } = await openaiChat({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user',   content: userPrompt   },
      ],
      model:      MODELS.small,
      temperature: 0.4,
      maxTokens:  1200,
      callType:   'pre_check_generate_questions',
      userId:     user.id,
      entityType: 'pre_check',
      entityId:   id,
    });
    aiData = JSON.parse(content);
  } catch (e) {
    const blocked = promptBlockedResponse(e);
    if (blocked) return blocked;
    if (e instanceof SyntaxError) return Response.json({ error: 'AI válasz feldolgozási hiba' }, { status: 502 });
    return Response.json({ error: `AI hiba: ${e.message}` }, { status: 502 });
  }

  const rawQuestions = (aiData.questions || []).slice(0, 8);
  const validTypes = new Set(['text', 'yesno', 'choice', 'number']);
  const questions = rawQuestions
    .filter(q => q.text?.trim())
    .map((q, i) => ({
      id:          q.id || `q${i + 1}`,
      text:        q.text.trim(),
      answer_type: validTypes.has(q.answer_type) ? q.answer_type : 'text',
      choices:     Array.isArray(q.choices) ? q.choices.filter(Boolean) : undefined,
    }));

  if (!questions.length)
    return Response.json({ error: 'Az AI nem tudott kérdéseket generálni.' }, { status: 502 });

  const { data: updated, error: updateErr } = await admin
    .from('pre_checks')
    .update({ questions })
    .eq('id', id)
    .select()
    .single();

  if (updateErr) return Response.json({ error: updateErr.message }, { status: 500 });

  logAudit({
    entityId:   preCheck.collective_id || user.id,
    userId:     user.id,
    userName:   profile?.display_name || '',
    action:     'Pre-check questions AI-generated',
    targetType: 'pre_check',
    targetId:   id,
    details:    { question_count: questions.length },
  });

  return Response.json({ questions, pre_check: updated });
}
