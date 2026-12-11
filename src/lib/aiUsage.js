import { createAdminClient } from '@/lib/supabase/admin';

/**
 * Checks whether the user has remaining AI calls this month,
 * and increments the counter if so.
 *
 * Increments BEFORE the AI call to prevent concurrent abuse.
 * If the AI call fails downstream, the increment stands (conservative).
 *
 * @param {string} userId
 * @returns {{ allowed: boolean, currentCount: number, limit: number }}
 */
export async function checkAndIncrementAiUsage(userId) {
  const admin = createAdminClient();
  const yearMonth = new Date().toISOString().slice(0, 7); // 'YYYY-MM'

  const [usageRes, cfgRes] = await Promise.all([
    admin.from('ai_usage')
      .select('call_count')
      .eq('user_id', userId)
      .eq('year_month', yearMonth)
      .single(),
    admin.from('pricing_config')
      .select('value')
      .eq('key', 'ai_monthly_prompts')
      .single(),
  ]);

  const limit = Number(cfgRes.data?.value ?? 20);
  const currentCount = usageRes.data?.call_count ?? 0;

  if (currentCount >= limit) {
    return { allowed: false, currentCount, limit };
  }

  await admin.from('ai_usage').upsert(
    {
      user_id: userId,
      year_month: yearMonth,
      call_count: currentCount + 1,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,year_month' }
  );

  return { allowed: true, currentCount: currentCount + 1, limit };
}

/**
 * Returns the current AI usage for a user this month (read-only, no increment).
 * @param {string} userId
 * @returns {{ used: number, limit: number, yearMonth: string }}
 */
export async function getAiUsage(userId) {
  const admin = createAdminClient();
  const yearMonth = new Date().toISOString().slice(0, 7);

  const [usageRes, cfgRes] = await Promise.all([
    admin.from('ai_usage')
      .select('call_count')
      .eq('user_id', userId)
      .eq('year_month', yearMonth)
      .single(),
    admin.from('pricing_config')
      .select('value')
      .eq('key', 'ai_monthly_prompts')
      .single(),
  ]);

  return {
    used: usageRes.data?.call_count ?? 0,
    limit: Number(cfgRes.data?.value ?? 20),
    yearMonth,
  };
}
