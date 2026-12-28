// One row in wa_ai_usage per AI call. Await it: a serverless function stops after its answer.
import { createAdminClient } from '@/lib/supabase/admin';

export async function recordAiUsage(f) {
  try {
    const { error } = await createAdminClient().from('wa_ai_usage').insert({
      phone_number:   f.phoneNumber   || null,
      source:         f.source        || 'web',
      user_id:        f.userId        || null,
      session_id:     f.sessionId     || null,
      provider:       f.provider      || 'openai',
      model:          f.model,
      call_type:      f.callType,
      entity_type:    f.entityType    || null,
      entity_id:      f.entityId      || null,
      prompt_text:    f.promptText    ? String(f.promptText).slice(0, 8000)   : null,
      response_text:  f.responseText  ? String(f.responseText).slice(0, 4000) : null,
      tokens_in:      f.tokensIn      ?? null,
      tokens_out:     f.tokensOut     ?? null,
      tokens_total:   f.tokensIn == null ? null : f.tokensIn + (f.tokensOut || 0),
      audio_seconds:  f.audioSeconds  ?? null,
      cost_usd_micro: f.costUsdMicro  ?? null,
      rate_snapshot:  f.rateSnapshot  || null,
    });
    if (error) console.error('[aiUsage] log error:', error.message);
  } catch (err) {
    console.error('[aiUsage] log error:', err.message);
  }
}
