import { createClient } from '@/lib/supabase/server';
import { openaiChat } from '@/lib/aiService';
import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { checkGate } from '@/lib/checkGate';
import { createAdminClient } from '@/lib/supabase/admin';
import { userText, promptBlockedResponse } from '@/lib/promptGuard';

// Stateless: generates questions from title + text without creating a DB entry.
export async function POST(request) {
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

  const body = await request.json().catch(() => ({}));
  const { title, text } = body;

  if (!title?.trim()) return Response.json({ error: 'Cím megadása kötelező.' }, { status: 400 });
  if (!text?.trim())  return Response.json({ error: 'Szöveg megadása kötelező.' }, { status: 400 });

  const systemPrompt = `Te egy tapasztalt generálvállalkozó asszisztens vagy. Feladatod: pontosan 8 STRATÉGIAI kérdést generálni, amelyek segítségével a szakember megbecsülheti a munkát, felkészülhet a kiszállásra, és elkerülheti a meglepetéseket.

GONDOLKODÁSMÓD — mielőtt generálsz, gondold végig a munkát:
1. Mi ez a munka valójában? Milyen lépésekből áll?
2. Milyen más szakmaterületek érintettek szinte BIZTOSAN? Példák:
   - Fürdőszoba / konyha / WC → burkolás, festés, vízvezeték-szerelés, villanyszerelés szinte MINDIG érintett
   - Szárazépítés / gipszkarton → villanyszerelés (kábelek, konnektorok áthelyezése), festés szinte MINDIG érintett
   - Tetőjavítás / -csere → szigetelés, esetleg ácsmunka, bádogos munka
   - Padlócsere → festés/lábazat, esetleg padlófűtés
   - Általánosan: mindig gondolj rá, hogy kell-e villany, víz, festés, burkolás
3. Mi az, ami megduplázhatja a munka árát? (rejtett vízkár, régi épület, bontási munka, ásatás)
4. Mi az, amit az ügyfél valószínűleg nem gondolt át, de kritikus a költségbecsléshez?

KÖTELEZŐ 8-AS STRUKTÚRA (ebben a sorrendben):

1. A munka pontos jellege — Pontosan mit kell elvégezni?
   → answer_type: "choice", choices: 3–4 munkafüggő, konkrét opció + "Valami más"

2. Méret vagy mennyiség — Mekkora területet / hány darabot érint? (Igazítsd: m², db, fm, stb.)
   → answer_type: "choice" skálával, pl. "5 m² alatt" / "5–15 m²" / "15–30 m²" / "30 m² felett" / "Nem tudom"

3. Jelenlegi állapot — Mi az induló helyzet?
   → answer_type: "choice", choices: 3–4 munkafüggő opció + "Nem tudom"
   (pl. "Üres/új falfelület" / "Meglévő burkolat bontással" / "Régi épület, ismeretlen állapot")

4. Bontási vagy előkészítési munkák — Kell-e valamit lebontani előtte?
   → answer_type: "yesno", kérdésbe kerüljön 2–3 konkrét példa zárójelben
   (pl. "Kell-e lebontani valamit előtte? (pl. régi csempék kiszedése, aljzatbontás, gipszkarton eltávolítása)")

5. ÉRINTETT SZAKMATERÜLETEK ★ — Ez a legkritikusabb kérdés! Az ügyfél TÖBB munkaterületet is jelölhet.
   Gondold végig, mi jellemző erre a munkára, és csak RELEVÁNS opciókat adj meg.
   FONTOS: a munka TÍPUSÁT kérdezd (soha nem a szakembert!), zárójelben 2–3 konkrét példával.
   → answer_type: "multiselect" (az ügyfél több opciót is bejelölhet)
   choices: 4–6 releváns munkaterület + "Egyik sem / Csak az alaptevékenység"
   Lehetséges opciók (csak a relevánsakat vedd fel, és igazítsd a munkához):
   "Vízvezetékes munka (pl. csövek cseréje, szerelvény áthelyezése, vízelvezetés módosítása)"
   "Villanyszerelési munka (pl. konnektorok, kapcsolók áthelyezése, lámpa bekötése)"
   "Burkolási munka (pl. csempézés, padlóburkolat lerakása)"
   "Festési / mázolási munka"
   "Gázszerelési munka (pl. kazáncsere, fűtési rendszer módosítása)"
   "Ácsmunka (pl. tetőszerkezet, gerendák, deszkaburkolat)"
   "Bádogos munka (pl. ereszcsatorna, lemezburkolat)"
   "Szigetelési munka (pl. hő-, hang- vagy vízszigetelés)"

6. Kritikus kérdés #1 — ami az árajánlatot leginkább befolyásolja ennél a munkánál
   Gondolj a leggyakoribb "meglepetésekre". Konkrét, munkafüggő kérdés.
   → answer_type: "yesno" vagy "choice", zárójelben konkrét példákkal
   (pl. "Van-e látható vízkár, penész vagy repedés? (pl. elszíneződés a falon, duzzadt burkolat, beázás nyoma)")

7. Kritikus kérdés #2 — rejtett kockázatok vagy különleges körülmények
   → answer_type: "yesno" vagy "choice", zárójelben konkrét példákkal
   (pl. "Tudod-e, mikor épült az épület? (Régi épületeknél előfordulhat ólomcső, azbesztlemez, elavult villany)")

8. UTOLSÓ kérdés — mindig szó szerint: "Van valami más, amit fontosnak tartasz megemlíteni?"
   → answer_type: "text", NEM kötelező

TILALMAK:
- Fotókérés (külön lépés lesz)
- Stílus, szín, anyagminőség, design preferencia
- Konkrét termékek, márkák
- Parkolás, megközelítés, időpont
- Szakember neve / foglalkozása (soha: "kell-e vízszerelő?" → mindig: "szükséges-e vízvezetékes munka?")
- Budget és időzítés (mi adjuk hozzá külön, ne generáld)

MINŐSÉGI SZABÁLYOK:
- Hétköznapi nyelv, semmi szakzsargon
- Minden kérdésbe kerüljön zárójelben 2–3 konkrét példa, amit az ügyfél felismer
- Adj mindig "Nem tudom" opciót ott, ahol az ügyfél bizonytalan lehet
- Válaszolj CSAK érvényes JSON-nal

Válasz típusok:
- "choice"      — egy opció választható (choices: 3–5 lehetőség)
- "multiselect" — több opció is jelölhető (choices: 4–6 lehetőség + "Egyik sem / Csak az alaptevékenység")
- "yesno"       — Igen / Nem / Nem tudom
- "number"      — szám (m², db, fm, stb.)
- "text"        — szabad szöveges (csak a 8. kérdéshez)`;

  const userPrompt = `Munka típusa:
${userText(title.trim(), 200)}

A szakember ezt írta/diktálta a munkáról:
${userText(text.trim())}

Gondold végig stratégiailag: milyen más szakmaterületek érintettek szinte biztosan ennél a munkánál?
Generálj pontosan 8 kérdést a fenti struktúra szerint. Igazítsd minden kérdést és opciót a konkrét munkafajtához.

Visszaadandó JSON (semmi más):
{
  "questions": [
    {
      "id": "q1",
      "text": "...",
      "answer_type": "choice|multiselect|yesno|number|text",
      "choices": ["...", "...", "Nem tudom"]
    }
  ]
}

"choices" csak "choice", "multiselect" típusnál szükséges.`;

  let aiData;
  try {
    const { content } = await openaiChat({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user',   content: userPrompt   },
      ],
      model:      'gpt-4o',
      temperature: 0.4,
      maxTokens:  1800,
      callType:   'pre_check_generate_questions',
      userId:     user.id,
      entityType: 'pre_check',
    });
    aiData = JSON.parse(content);
  } catch (e) {
    const blocked = promptBlockedResponse(e);
    if (blocked) return blocked;
    if (e instanceof SyntaxError) return Response.json({ error: 'AI válasz feldolgozási hiba' }, { status: 502 });
    return Response.json({ error: `AI hiba: ${e.message}` }, { status: 502 });
  }

  const rawQuestions = (aiData.questions || []).slice(0, 8);
  const validTypes = new Set(['text', 'yesno', 'choice', 'multiselect', 'number']);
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

  return Response.json({ questions });
}
