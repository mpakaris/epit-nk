import { requireSuperadmin } from '@/lib/superadminGuard';
import { clearDowngradeLock, unfreezeInclusiveCollective } from '@/lib/downgradeLock';
import { seedPersonalDocs } from '@/lib/seedPersonalDocs';
import { getEffectiveTier } from '@/lib/featureGates';
import { logAudit } from '@/lib/audit';

const FIXES = {
  async unlock(admin, profile) {
    const tier = getEffectiveTier(profile);
    if (tier === 'free') return 'A Free account keeps its documents locked. Change the plan first.';
    await clearDowngradeLock(profile.id, admin, 'superadmin_repair');
    // Teams are a Premium feature
    if (tier === 'premium') await unfreezeInclusiveCollective(profile.id, admin);
  },
  async seed(admin, profile) {
    const { failed } = await seedPersonalDocs(admin, profile.id);
    if (failed.length) return `Could not create: ${failed.join(', ')}`;
  },
  async workspace(admin, profile) {
    const { error } = await admin.from('profiles').update({ active_collective_id: null }).eq('id', profile.id);
    if (error) return 'Could not reset the workspace.';
  },
};

// POST { fix } - one repair on one account.
export async function POST(request, { params }) {
  const { response, admin, user, name } = await requireSuperadmin();
  if (response) return response;
  const { id } = await params;
  const { fix } = await request.json().catch(() => ({}));
  if (!Object.hasOwn(FIXES, fix)) return Response.json({ error: 'Unknown repair' }, { status: 400 });

  const { data: profile } = await admin.from('profiles').select('*').eq('id', id).maybeSingle();
  if (!profile || profile.deleted_at) return Response.json({ error: 'User not found' }, { status: 404 });
  if (profile.role === 'superadmin') return Response.json({ error: 'Not for a superadmin' }, { status: 403 });

  let problem;
  try { problem = await FIXES[fix](admin, profile); }
  catch (err) { problem = 'The repair failed.'; console.error('superadmin repair:', err.message); }

  await logAudit({
    userId: user.id, userName: name, action: problem ? 'Account repair failed' : 'Account repaired',
    targetType: 'user', targetId: id, targetName: profile.display_name || profile.email, details: { fix, ...(problem && { problem }) },
  });
  return problem ? Response.json({ error: problem }, { status: 409 }) : Response.json({ ok: true });
}
