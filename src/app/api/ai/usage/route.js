import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getAiUsage } from '@/lib/aiUsage';
import { checkGate } from '@/lib/checkGate';

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles')
    .select('id, role, is_subscription_premium, subscription_tier, trial_ends_at')
    .eq('id', user.id)
    .single();

  const gate = checkGate(profile, 'ai_prompts');
  if (!gate.allowed) return Response.json({ used: 0, limit: 0, allowed: false });

  const usage = await getAiUsage(profile.id);
  return Response.json({ ...usage, allowed: true });
}
