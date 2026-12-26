import { createClient } from '@/lib/supabase/server';
import { elevenLabsTranscribe } from '@/lib/aiService';
import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { aiPromptBlock } from '@/lib/aiGate';
import { MAX_AUDIO_BYTES, MAX_AUDIO_SECONDS } from '@/lib/audioLimits';

export async function POST(request) {
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const { allowed } = await globalRateLimit(`ai-call:${user.id}`, { limit: 30, windowSec: 3600 });
  if (!allowed) return Response.json({ error: 'Túl sok kérés. Kérjük, próbáld újra később.' }, { status: 429 });

  const body = await request.formData();
  const audioFile = body.get('audio');
  if (!audioFile) return Response.json({ error: 'No audio file' }, { status: 400 });

  if (audioFile.size > MAX_AUDIO_BYTES) return Response.json({ error: `A felvétel túl hosszú (max ${MAX_AUDIO_SECONDS} másodperc)` }, { status: 400 });

  const aiBlocked = await aiPromptBlock(user.id, { count: false });
  if (aiBlocked) return aiBlocked;

  const mimeType    = (audioFile.type || 'audio/webm');
  const audioBuffer = await audioFile.arrayBuffer();

  console.log('[transcribe] received', audioFile.size, 'bytes,', mimeType.split(';')[0]);

  try {
    const { transcript } = await elevenLabsTranscribe({ audioBuffer, mimeType, userId: user.id });
    return Response.json({ transcript });
  } catch (err) {
    const status = err.message.includes('Rate limited') ? 429
      : err.message.includes('Recording too long')     ? 400
      : err.message.includes('No speech detected')     ? 422
      : 502;
    return Response.json({ error: err.message }, { status });
  }
}
