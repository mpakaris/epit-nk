import { createClient } from '@/lib/supabase/server';
import { generatePreCheckQuestions } from '@/lib/preCheckAi';
import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { checkGate } from '@/lib/checkGate';
import { createAdminClient } from '@/lib/supabase/admin';
import { promptBlockedResponse } from '@/lib/promptGuard';
import { aiPromptBlock } from '@/lib/aiGate';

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

  const aiBlocked = await aiPromptBlock(user.id);
  if (aiBlocked) return aiBlocked;

  let questions;
  try {
    questions = await generatePreCheckQuestions({ title, text, userId: user.id });
  } catch (e) {
    const blocked = promptBlockedResponse(e);
    if (blocked) return blocked;
    if (e instanceof SyntaxError) return Response.json({ error: 'AI válasz feldolgozási hiba' }, { status: 502 });
    return Response.json({ error: `AI hiba: ${e.message}` }, { status: 502 });
  }

  if (!questions.length)
    return Response.json({ error: 'Az AI nem tudott kérdéseket generálni.' }, { status: 502 });

  return Response.json({ questions });
}
