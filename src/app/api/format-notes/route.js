import { createClient } from '@/lib/supabase/server';
import { openaiChat } from '@/lib/aiService';
import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { aiPromptBlock } from '@/lib/aiGate';
import { userText, promptBlockedResponse } from '@/lib/promptGuard';
import { MODELS } from '@/lib/aiModels';

const MODEL = MODELS.small;

export async function POST(request) {
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });
  const { allowed: rlAllowed } = await globalRateLimit(`ai-call:${user.id}`, { limit: 30, windowSec: 3600 });
  if (!rlAllowed) return Response.json({ error: 'Túl sok kérés. Kérjük, próbáld újra később.' }, { status: 429 });


  const { transcript } = await request.json();
  if (!transcript?.trim()) return Response.json({ error: 'Nincs szöveg' }, { status: 400 });

  const aiBlocked = await aiPromptBlock(user.id);
  if (aiBlocked) return aiBlocked;

  const userPrompt = `Formázd meg az alábbi hangfelvétel-átiratot olvasható, tömör felmérési megjegyzéssé.

Szabályok:
- Számokat MINDIG számjegyekkel írd: 5 nem „öt", 30 nem „harminc", 2,5 nem „kettő és fél"
- Mértékegységeket rövidítsd: négyzetméter → m², folyóméter → fm, méter → m, kilogramm → kg, liter → l, darab → db
- Ha több különálló megfigyelést, mérést vagy elemet tartalmaz, minden egyes elem kerüljön saját sorba „- " előtaggal
- Töltelékszavakat távolítsd el (szóval, hát, ugye, tehát, na)
- Semmit ne hagyj ki és ne találj ki — csak azt tartalmazza, amit a felhasználó mondott
- Magyarul maradj
- Ha egyetlen rövid mondat vagy gondolat, hagyd úgy — ne fújd fel

Átirat:
${userText(transcript)}

Válasz: csak a formázott szöveg, semmi más.`;

  try {
    const { content } = await openaiChat({
      messages: [{ role: 'user', content: userPrompt }],
      model: MODEL, temperature: 0.2, maxTokens: 600,
      responseFormat: null,
      callType: 'format_notes', userId: user.id,
    });
    return Response.json({ formatted: content.trim() });
  } catch (e) {
    const blocked = promptBlockedResponse(e);
    if (blocked) return blocked;
    return Response.json({ error: `AI hiba: ${e.message}` }, { status: 502 });
  }
}
