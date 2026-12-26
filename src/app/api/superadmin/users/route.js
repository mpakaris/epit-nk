import { requireSuperadmin } from '@/lib/superadminGuard';
import { authUsers, aiRows, sumCost, lockedByOwner, monthStart } from '@/lib/superadminData';
import { diagnoseUser } from '@/lib/userDiagnosis';
import { getEffectiveTier } from '@/lib/featureGates';

// GET - every account with what the list shows: plan, last sign-in, AI cost this month, problems.
export async function GET() {
  const { response, admin } = await requireSuperadmin();
  if (response) return response;
  try {
    const [profiles, accounts, ai, locked, members] = await Promise.all([
      admin.from('profiles').select('*').is('deleted_at', null).order('created_at', { ascending: false }),
      authUsers(admin),
      aiRows(admin, monthStart()),
      lockedByOwner(admin),
      admin.from('collective_members').select('user_id, collective_id').eq('status', 'active'),
    ]);
    if (profiles.error || members.error) throw new Error((profiles.error || members.error).message);

    const byId = Object.fromEntries(accounts.map(a => [a.id, a]));
    const cost = Object.fromEntries(sumCost(ai, r => r.user_id).map(c => [c.key, c.micro]));
    const users = profiles.data.map(p => {
      const account = byId[p.id];
      const teams = members.data.filter(m => m.user_id === p.id).map(m => m.collective_id);
      // Without subscriptions and seeds: those checks are only run on the user's own page
      const problems = p.role === 'superadmin' ? [] : diagnoseUser({
        profile: p, account, locked: locked[p.id] || 0, activeCollectiveIds: teams, subscriptions: [{ status: 'active' }],
      }).filter(d => d.level === 'problem');
      return {
        id: p.id, name: p.display_name || p.email, email: p.email, role: p.role,
        tier: getEffectiveTier(p), storedTier: p.subscription_tier, trialEndsAt: p.trial_ends_at,
        createdAt: p.created_at, lastSignIn: account?.last_sign_in_at || null,
        deletionAt: p.scheduled_deletion_at, teams: teams.length, aiMicro: cost[p.id] || 0,
        problems: problems.length,
      };
    });
    return Response.json({ users });
  } catch (err) {
    console.error('superadmin/users:', err.message);
    return Response.json({ error: 'Could not load the users.' }, { status: 500 });
  }
}
