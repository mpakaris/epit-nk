import { fetchAll, sumCost, monthStart } from './superadminData';
import { diagnoseUser } from './userDiagnosis';
import { getEffectiveTier } from './featureGates';

const DOCS = ['surveys', 'quotes', 'projects'];

const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

/** Everything about one account, or null. */
export async function loadUser(admin, id) {
  const profile = ok(await admin.from('profiles').select('*').eq('id', id).maybeSingle());
  if (!profile) return null;
  const month = monthStart().slice(0, 7);

  const [auth, subs, memberships, activity, ai, emails, website, quota] = await Promise.all([
    admin.auth.admin.getUserById(id),
    admin.from('subscriptions').select('product_family, status, period_end, creem_subscription_id, updated_at').eq('user_id', id).order('updated_at', { ascending: false }).limit(5).then(ok),
    admin.from('collective_members').select('collective_id, role, status, collectives(id, name, status, collective_tier)').eq('user_id', id).then(ok),
    admin.from('audit_logs').select('id, action, target_name, created_at, details').eq('user_id', id).order('created_at', { ascending: false }).limit(30).then(ok),
    fetchAll(() => admin.from('wa_ai_usage').select('call_type, cost_usd_micro').eq('user_id', id).gte('created_at', monthStart()).order('created_at')),
    profile.email
      ? admin.from('email_logs').select('id, subject, status, error_text, created_at').eq('to_email', profile.email).order('created_at', { ascending: false }).limit(10).then(ok)
      : [],
    admin.from('user_websites').select('slug, status').eq('user_id', id).maybeSingle().then(ok),
    admin.from('ai_usage').select('call_count').eq('user_id', id).eq('year_month', month).maybeSingle().then(ok),
  ]);

  const counts = {};
  const missingSeeds = [];
  let locked = 0;
  for (const table of DOCS) {
    const rows = await fetchAll(() => admin.from(table).select('id, is_read_only, is_seed')
      .eq('owner_id', id).is('collective_id', null).is('deleted_at', null).order('id'));
    counts[table] = rows.length;
    locked += rows.filter(r => r.is_read_only).length;
    if (!rows.some(r => r.is_seed)) missingSeeds.push(table);
  }
  counts.clients = (await fetchAll(() => admin.from('clients').select('id').eq('owner_id', id).is('deleted_at', null).order('id'))).length;

  // An outage must not read as "this user has no sign-in account"
  if (auth.error && auth.error.status !== 404) throw new Error(auth.error.message);
  const account = auth.data?.user || null;
  const teams = (memberships || []).filter(m => m.collectives && m.collectives.status !== 'deleted');
  return {
    profile: {
      id: profile.id, name: profile.display_name || profile.email, email: profile.email, role: profile.role,
      phone: profile.phone, company: profile.company_name, locale: profile.locale, createdAt: profile.created_at,
      tier: getEffectiveTier(profile), storedTier: profile.subscription_tier, trialEndsAt: profile.trial_ends_at,
      deletedAt: profile.deleted_at, deletionAt: profile.scheduled_deletion_at,
    },
    lastSignIn: account?.last_sign_in_at || null,
    provider: account?.app_metadata?.provider || null,
    subscriptions: subs,
    teams: teams.map(m => ({
      id: m.collective_id, name: m.collectives.name, role: m.role, memberStatus: m.status,
      status: m.collectives.status, tier: m.collectives.collective_tier,
    })),
    counts,
    ai: sumCost(ai, r => r.call_type),
    aiQuota: quota?.call_count || 0,
    activity,
    emails,
    website,
    diagnosis: profile.role === 'superadmin' || profile.deleted_at ? [] : diagnoseUser({
      profile, account, locked, missingSeeds, subscriptions: subs,
      activeCollectiveIds: teams.filter(m => m.status === 'active').map(m => m.collective_id),
    }),
  };
}
