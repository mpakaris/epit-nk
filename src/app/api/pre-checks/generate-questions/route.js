import { createClient } from '@/lib/supabase/server';
import { openaiChat } from '@/lib/aiService';
import { globalRateLimit } from '@/lib/rateLimitGlobal';

// Stateless: generates questions from title + text without creating a DB entry.
export async function POST(request) {
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const { allowed } = await globalRateLimit(`ai-call:${user.id}`, { limit: 30, windowSec: 3600 });
  if (!allowed) return Response.json({ error: 'Túl sok kérés. Kérjük, próbáld újra később.' }, { status: 429 });

  const body = await request.json().catch(() => ({}));
  const { title, text } = body;

  if (!title?.trim()) return Response.json({ error: 'Cím megadása kötelező.' }, { status: 400 });
  if (!text?.trim())  return Response.json({ error: 'Szöveg megadása kötelező.' }, { status: 400 });

  const systemPrompt = `Te egy tapasztalt szakiparos asszisztens vagy. Feladatod: pontosan 8 rövid, egyértelmű kérdést generálni, amelyek segítségével a szakember eldöntheti, megéri-e kiszállni, és mire kell felkészülnie.

KÖTELEZŐ KÉRDÉSSZERKEZET (mindig ebben a sorrendben, az adott munkához igazítva):

1. A munka jellege — Újépítés/beépítés, átalakítás/módosítás, javítás/csere, vagy valami más?
   → answer_type: "choice", choices: munkafüggő 3–4 opció + "Nem tudom"

2. Érintett helyiségek — Hány helyiséget/területet érint a munka?
   → answer_type: "choice" vagy "number", pl. "1 helyiség", "2–3 helyiség", "több mint 3", "Nem tudom"

3. Hozzávetőleges méret/mennyiség — Mekkora a terület, vagy hány pont/csatlakozó/darab érintett?
   → answer_type: "number" vagy "choice" skálával (pl. "5 m² alatt", "5–15 m²", "15 m² felett", "Nem tudom")

4. Jelenlegi állapot — Újépítés/üres, meglévő felület bontással, régi épület/felújítás?
   → answer_type: "choice", choices: állapotfüggő 3–4 opció + "Nem tudom"

5. Munkafüggő specifikus kérdés #1 — a diktátum alapján (pl. kell-e bontani? Van-e vízkár/penész/repedés?)
   → answer_type: "yesno" vagy "choice"

6. Érintett szakmaterületek — Kérdezz rá, hogy szükséges-e a főmunkán kívül más jellegű munka is.
   FONTOS: soha ne kérdezz szakemberről ("kell-e vízszerelő?") — az ügyfél nem tudja. Ehelyett mindig
   a MUNKA TÍPUSÁT kérdezd, zárójelben konkrét példákkal. Igazítsd a diktátumhoz.
   Példák (csak inspiráció, nem szó szerint másolandó):
   - Vízvezetékes munka szükséges? (pl. csövek cseréje, szerelvény áthelyezése, vízelvezetés módosítása)
   - Villanyszerelési munka szükséges? (pl. konnektorok áthelyezése, új lámpa bekötése, kapcsoló csere)
   - Gázszerelési munka szükséges? (pl. kazáncsere, fűtési rendszer módosítása)
   - Ácsmunka szükséges? (pl. tetőgerendák, mennyezeti szerkezet)
   → answer_type: "yesno", a kérdés szövegébe mindig kerüljön zárójelben 2–3 konkrét példa

7. Munkafüggő specifikus kérdés #3 — a diktátum alapján (pl. különleges körülmény, meglévő anyag, hozzáférés)
   → answer_type: "yesno" vagy "choice"

8. UTOLSÓ kérdés — mindig: "Van valami más, amit fontosnak tartasz megemlíteni?"
   → answer_type: "text", NEM kötelező

SZIGORÚ TILALMAK — soha ne szerepeljenek:
- Fotókérés (külön médiafelöltés lesz, ne pazaroljunk rá kérdést)
- Stílus, szín, anyagminőség, design preferencia
- Budget, ár
- Parkolás, megközelíthetőség, időpont
- Konkrét termékek, márkák, modellek
- Szakember neve / foglalkozása ("kell-e vízszerelő/villanyszerelő/stb.") — mindig a munka típusát kérdezd

MINŐSÉGI SZABÁLYOK:
- Rövid, hétköznapi nyelv — semmi szakzsargon
- A kérdés szövegébe mindig kerüljön zárójelben 2–3 konkrét példa, amit az ügyfél felismer
- Ahol a vevő nem biztos: mindig adj "Nem tudom" opciót
- Semmi kötelező kitöltés olyannál, amit a vevő valószínűleg nem tud
- Válaszolj CSAK érvényes JSON-nal

Válasz típusok:
- "choice" — egy opció (choices tömb: 3–4 lehetőség)
- "yesno" — Igen / Nem / Nem tudom
- "number" — szám (m², db, stb.)
- "text" — rövid szöveges (csak az utolsó "van-e más" kérdéshez)`;

  const userPrompt = `Munka típusa: "${title.trim()}"

A szakember ezt írta/diktálta a munkáról:
"${text.trim()}"

Generálj pontosan 8 kérdést a fenti struktúra szerint. Igazítsd a kérdéseket és a válaszlehetőségeket a konkrét munkafajtához.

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

  let aiData;
  try {
    const { content } = await openaiChat({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user',   content: userPrompt   },
      ],
      model:      'gpt-4o',
      temperature: 0.4,
      maxTokens:  1600,
      callType:   'pre_check_generate_questions',
      userId:     user.id,
      entityType: 'pre_check',
    });
    aiData = JSON.parse(content);
  } catch (e) {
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

  return Response.json({ questions });
}
