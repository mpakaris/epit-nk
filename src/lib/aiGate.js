// Server guard for AI (`ai_prompts`) routes: tier check + monthly quota.
import { createAdminClient } from '@/lib/supabase/admin';
import { checkGate } from '@/lib/checkGate';
import { checkAndIncrementAiUsage } from '@/lib/aiUsage';

/**
 * Call right before the AI request, after input validation, so that rejected requests
 * do not use up quota.
 *
 * @param {string} userId
 * @param {object} [opts]
 * @param {boolean} [opts.count=true] - false for preparation steps (transcription, clarifying
 *   questions) whose user action is counted by the generating call
 * @returns {Promise<Response|null>} 403 / 429 when blocked, otherwise null
 */
export async function aiPromptBlock(userId, { count = true } = {}) {
  const { data: profile } = await createAdminClient().from('profiles')
    .select('role, subscription_tier, is_subscription_premium, trial_ends_at')
    .eq('id', userId).single();

  const gate = checkGate(profile, 'ai_prompts');
  if (!gate.allowed) {
    return Response.json({ error: gate.error, upgrade_required: gate.upgradeTarget }, { status: 403 });
  }
  if (!count || profile?.role === 'superadmin') return null;

  const usage = await checkAndIncrementAiUsage(userId);
  if (!usage.allowed) {
    return Response.json(
      { error: `Elérted a havi AI-korlátot (${usage.limit} hívás). Jövő hónapban újraindul.`, code: 'AI_LIMIT', limit_reached: true },
      { status: 429 }
    );
  }
  return null;
}
