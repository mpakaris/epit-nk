import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { softDeleteUser } from '@/lib/softDeleteUser';
import { logAudit } from '@/lib/audit';
import { accountTarget } from '@/lib/accountTarget';

export async function POST(request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const admin = createAdminClient();
  const { data: caller } = await admin.from('profiles').select('role, display_name').eq('id', user.id).single();
  if (caller?.role !== 'superadmin') return Response.json({ error: 'Forbidden' }, { status: 403 });

  const body = await request.json().catch(() => ({}));

  // One account
  if (!body.allDue) {
    const { profile, response } = await accountTarget(admin, body);
    if (response) return response;
    const entry = { userId: user.id, userName: caller.display_name || '', targetType: 'account', targetId: profile.id, targetName: profile.email };
    try {
      await softDeleteUser(profile.id);
    } catch (err) {
      await logAudit({ ...entry, action: 'User deletion failed', details: { error: err.message } });
      return Response.json({ error: err.message }, { status: 500 });
    }
    await logAudit({ ...entry, targetName: null, action: 'User deleted by admin', details: { deleted_count: 1 } });
    return Response.json({ ok: true, deleted: 1, users: [{ email: profile.email, success: true }] });
  }

  // Everyone whose waiting period has ended: only when asked for by name
  const { data: pending } = await admin
    .from('profiles')
    .select('id, email')
    .not('scheduled_deletion_at', 'is', null)
    .lt('scheduled_deletion_at', new Date().toISOString())
    .is('deleted_at', null)
    .neq('role', 'superadmin');

  if (!pending?.length) return Response.json({ ok: true, deleted: 0, users: [] });

  const results = [];
  for (const profile of pending) {
    try {
      await softDeleteUser(profile.id);
      results.push({ email: profile.email, success: true });
    } catch (err) {
      results.push({ email: profile.email, success: false, error: err.message });
    }
  }

  const successCount = results.filter(r => r.success).length;
  if (successCount > 0) {
    logAudit({ userId: user.id, userName: caller.display_name || '', action: 'Scheduled users deleted by admin', targetType: 'account', details: { deleted_count: successCount, total: pending.length } });
  }
  const failed = results.filter(r => !r.success);
  return Response.json({
    ok: !failed.length, deleted: successCount, total: pending.length, users: results,
    ...(failed.length && { error: failed.map(r => `${r.email}: ${r.error}`).join('; ') }),
  });
}
