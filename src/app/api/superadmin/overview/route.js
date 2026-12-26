import { requireSuperadmin } from '@/lib/superadminGuard';
import { aiRows, lockedByOwner, revenue, monthStart } from '@/lib/superadminData';
import { getEffectiveTier } from '@/lib/featureGates';

const DAY = 86_400_000;

// GET - the console's start page: figures, what needs attention, latest activity.
export async function GET() {
  const { response, admin } = await requireSuperadmin();
  if (response) return response;
  try {
    const week = new Date(Date.now() - 7 * DAY).toISOString();
    const [profiles, ai, locked, money, emails, events, latest] = await Promise.all([
      admin.from('profiles').select('id, role, display_name, email, created_at, trial_ends_at, subscription_tier, is_subscription_premium, scheduled_deletion_at').is('deleted_at', null),
      aiRows(admin, monthStart()),
      lockedByOwner(admin),
      revenue(admin),
      admin.from('email_logs').select('id, to_email, subject, created_at').eq('status', 'failed').gte('created_at', week).order('created_at', { ascending: false }).limit(20),
      admin.from('audit_logs').select('id, user_id, user_name, action, target_type, created_at')
        .in('target_type', ['payment', 'error']).or('action.ilike.%fail%,action.ilike.%refused%,action.ilike.%error%')
        .gte('created_at', week).order('created_at', { ascending: false }).limit(20),
      admin.from('audit_logs').select('id, user_id, user_name, action, target_name, created_at').order('created_at', { ascending: false }).limit(15),
    ]);
    const failedQuery = [profiles, emails, events, latest].find(r => r.error);
    if (failedQuery) throw new Error(failedQuery.error.message);

    const users = profiles.data.filter(p => p.role !== 'superadmin');
    const label = p => p.display_name || p.email;
    const attention = [];
    const add = (id, title, sub, href, tone = 'bad') => attention.push({ id, title, sub, href, tone });

    for (const e of events.data) add(e.id, e.action, `${e.user_name || 'Unknown'} · ${e.created_at.slice(0, 10)}`, e.user_id ? `/superadmin/users/${e.user_id}` : '/superadmin/activity');
    if (emails.data.length) add('emails', `${emails.data.length} emails failed`, `Last 7 days · latest to ${emails.data[0].to_email}`, '/superadmin/emails?status=failed');
    for (const p of users) {
      const href = `/superadmin/users/${p.id}`;
      if (locked[p.id] && getEffectiveTier(p) !== 'free') add(`lock-${p.id}`, `${locked[p.id]} documents locked`, `${label(p)} should have access`, href);
      if (p.scheduled_deletion_at) add(`del-${p.id}`, 'Account deletion requested', `${label(p)} · due ${p.scheduled_deletion_at.slice(0, 10)}`, href, 'info');
      const left = p.trial_ends_at ? new Date(p.trial_ends_at) - Date.now() : -1;
      if (p.subscription_tier === 'trial' && left > 0 && left < 3 * DAY) add(`trial-${p.id}`, 'Trial ends soon', `${label(p)} · ${p.trial_ends_at.slice(0, 10)}`, href, 'info');
    }

    return Response.json({
      users: users.length,
      newThisWeek: users.filter(p => p.created_at >= week).length,
      paying: money.paying,
      monthlyEur: money.monthlyEur,
      aiMicro: ai.reduce((s, r) => s + (r.cost_usd_micro || 0), 0),
      attention,
      latest: latest.data,
    });
  } catch (err) {
    console.error('superadmin/overview:', err.message);
    return Response.json({ error: 'Could not load the overview.' }, { status: 500 });
  }
}
