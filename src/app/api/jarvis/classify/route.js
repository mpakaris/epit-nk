import { createClient } from '@/lib/supabase/server';
import { openaiChat } from '@/lib/aiService';
import { aiPromptBlock } from '@/lib/aiGate';
import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { userText, promptBlockedResponse } from '@/lib/promptGuard';

const SYSTEM_PROMPT = `Te JARVIS vagy, egy magyar kivitelezőket segítő AI asszisztens.
A felhasználó hangparancsát osztályozd az alábbi szándékok valamelyikébe.

SZÁNDÉKOK:
- new_survey: új felmérést akar létrehozni
- specific_survey: egy meglévő felmérést keres/nyit meg (neve alapján)
- new_quote: új ajánlatot akar létrehozni
- specific_quote: egy meglévő ajánlatot keres/nyit meg (neve alapján)
- new_project: új projektet akar létrehozni
- specific_project: egy meglévő projektet keres/nyit meg (neve alapján)
- nav_surveys: a felmérések listájára navigál
- nav_quotes: az ajánlatok listájára navigál
- nav_projects: a projektek listájára navigál
- nav_clients: az ügyfelek listájára navigál
- nav_calendar: a naptárra navigál
- nav_dashboard: a főoldalra navigál
- unknown: nem egyértelmű a szándék

Ha "specific_*" szándékot azonosítasz, keresd meg a legvalószínűbb egyezést a megadott dokumentumlistában.
Fuzzy matching: figyelj részleges névegyezésekre, becenevekre, helyszínekre is.

Válaszolj CSAK JSON-ban, ez a séma:
{
  "intent": "...",
  "matched_id": "uuid vagy null",
  "matched_name": "string vagy null",
  "confidence": 0.0-1.0,
  "display_text": "Mit értettél meg magyarul, 1 rövid mondatban"
}`;

export async function POST(request) {
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const { allowed } = await globalRateLimit(`ai-call:${user.id}`, { limit: 30, windowSec: 3600 });
  if (!allowed) return Response.json({ error: 'Túl sok kérés. Kérjük, próbáld újra később.' }, { status: 429 });

  const body = await request.json().catch(() => null);
  if (!body?.transcript) return Response.json({ error: 'Missing transcript' }, { status: 400 });

  const { transcript } = body;
  // Document names go into the prompt: cap how many and how long
  const docs = (list, key) => (Array.isArray(list) ? list : []).slice(0, 100)
    .map(d => ({ id: String(d?.id ?? '').slice(0, 60), [key]: String(d?.[key] ?? '').replace(/\s+/g, ' ').slice(0, 120) }));
  const surveys  = docs(body.surveys, 'title');
  const quotes   = docs(body.quotes, 'title');
  const projects = docs(body.projects, 'name');

  const aiBlocked = await aiPromptBlock(user.id);
  if (aiBlocked) return aiBlocked;

  const docContext = [
    surveys.length  ? `FELMÉRÉSEK:\n${surveys.map(d  => `- id:${d.id} | "${d.title}"`).join('\n')}` : '',
    quotes.length   ? `AJÁNLATOK:\n${quotes.map(d   => `- id:${d.id} | "${d.title}"`).join('\n')}` : '',
    projects.length ? `PROJEKTEK:\n${projects.map(d => `- id:${d.id} | "${d.name}"`).join('\n')}` : '',
  ].filter(Boolean).join('\n\n');

  const userMessage = docContext
    ? `Felhasználó dokumentumai:\n${docContext}\n\nHangparancs:\n${userText(transcript, 1000)}`
    : `Hangparancs:\n${userText(transcript, 1000)}`;

  try {
    const { content } = await openaiChat({
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user',   content: userMessage },
      ],
      model:          'gpt-4o-mini',
      temperature:    0.1,
      maxTokens:      256,
      responseFormat: { type: 'json_object' },
      userId:         user.id,
      callType:       'jarvis_classify',
    });

    const result = JSON.parse(content);
    // The app navigates on this answer: only an id it sent may come back
    const ids = new Set([...surveys, ...quotes, ...projects].map(d => d.id));
    if (!ids.has(result.matched_id)) result.matched_id = null;
    return Response.json(result);
  } catch (err) {
    const blocked = promptBlockedResponse(err);
    if (blocked) return blocked;
    console.error('[jarvis/classify]', err);
    return Response.json({ error: 'Classification failed' }, { status: 502 });
  }
}
