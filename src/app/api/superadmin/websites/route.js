import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { applyDowngradeLock, clearDowngradeLock } from '@/lib/downgradeLock';

async function requireSuperadmin() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { error: 'Unauthenticated', status: 401 };
  const admin = createAdminClient();
  const { data: caller } = await admin.from('profiles').select('role').eq('id', user.id).single();
  if (caller?.role !== 'superadmin') return { error: 'Forbidden', status: 403 };
  return { admin, user };
}

export async function GET() {
  const auth = await requireSuperadmin();
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });
  const { admin } = auth;

  const { data: profiles, error } = await admin
    .from('profiles')
    .select('id, display_name, email, is_subscription_premium, user_websites(id, slug, status, published_at, trade_id)')
    .order('display_name');

  if (error) return Response.json({ error: error.message }, { status: 500 });

  const withWebsite = profiles.filter(p => p.user_websites?.length > 0).map(p => ({
    id: p.id,
    display_name: p.display_name,
    email: p.email,
    is_subscription_premium: p.is_subscription_premium ?? false,
    website: p.user_websites[0],
  }));

  return Response.json({ users: withWebsite });
}

export async function PATCH(request) {
  const auth = await requireSuperadmin();
  if (auth.error) return Response.json({ error: auth.error }, { status: auth.status });
  const { admin, user } = auth;

  const body = await request.json();
  const { userId, is_subscription_premium } = body;
  if (!userId || typeof is_subscription_premium !== 'boolean') {
    return Response.json({ error: 'userId and is_subscription_premium required' }, { status: 400 });
  }

  // is_subscription_premium is now derived from subscription_tier via DB trigger.
  // Setting subscription_tier is the correct path; the trigger syncs the boolean.
  // Removing Premium drops to Free (Basic is a paid tier), with the usual document lock.
  const tier = is_subscription_premium ? 'premium' : 'free';
  const { error } = await admin
    .from('profiles')
    .update(is_subscription_premium
      ? { subscription_tier: tier }
      : { subscription_tier: tier, is_subscription_premium: false, trial_ends_at: null })
    .eq('id', userId);

  if (error) return Response.json({ error: error.message }, { status: 500 });
  if (is_subscription_premium) await clearDowngradeLock(userId, admin);
  else await applyDowngradeLock(userId, admin);
  logAudit({ userId: user.id, userName: '', action: 'Website subscription override', targetType: 'subscription', targetId: userId, details: { subscription_tier: tier } });
  return Response.json({ ok: true });
}
