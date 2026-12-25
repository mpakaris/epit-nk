import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';
import { logAudit } from '@/lib/audit';

// Table, name column, and which documents may be renamed with the card
const DOCUMENTS = [
  ['surveys', 'title', () => true],
  ['pre_checks', 'title', () => true],
  // A sent or accepted offer keeps the name the client has seen
  ['quotes', 'title', q => !q.status || q.status === 'draft'],
  ['projects', 'name', () => true],
];

// PATCH /api/jobs/[id] { title }: rename a project card and its documents
export async function PATCH(request, { params }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles').select('role, display_name').eq('id', user.id).single();
  if (!profile) return Response.json({ error: 'Forbidden' }, { status: 403 });

  const { data: job } = await admin.from('jobs').select('*').eq('id', id).is('deleted_at', null).maybeSingle();
  if (!job) return Response.json({ error: 'A projekt nem található.' }, { status: 404 });

  if (profile.role !== 'superadmin') {
    let allowed = job.owner_id === user.id;
    if (job.collective_id) {
      const { data: mem } = await admin.from('collective_members').select('role')
        .eq('user_id', user.id).eq('collective_id', job.collective_id).eq('status', 'active').maybeSingle();
      // Only the collective's owner renames its projects
      allowed = mem?.role === 'owner';
    }
    if (!allowed) return Response.json({ error: 'Nincs jogosultságod átnevezni.' }, { status: 403 });
  }

  const statusBlocked = await checkCollectiveStatus(admin, job.collective_id);
  if (statusBlocked) return statusBlocked;

  const title = String((await request.json().catch(() => ({}))).title || '').trim().slice(0, 200);
  if (!title) return Response.json({ error: 'A cím kötelező' }, { status: 400 });

  const audit = { entityId: job.collective_id || user.id, userId: user.id, userName: profile.display_name || user.email, targetType: 'job', targetId: id, targetName: title };
  const { error } = await admin.from('jobs').update({ title, updated_at: new Date().toISOString() }).eq('id', id);
  if (error) {
    logAudit({ ...audit, action: 'Job rename failed', details: { error: error.message } });
    return Response.json({ error: error.message }, { status: 500 });
  }

  for (const [table, column, renameable] of DOCUMENTS) {
    const { data: docs } = await admin.from(table).select('*').eq('job_id', id).is('deleted_at', null);
    const ids = (docs || []).filter(d => !d.is_read_only && !d.locked_reason && renameable(d)).map(d => d.id);
    if (!ids.length) continue;
    const { error: docError } = await admin.from(table).update({ [column]: title }).in('id', ids);
    if (docError) logAudit({ ...audit, action: 'Job rename failed', details: { table, error: docError.message } });
  }

  logAudit({ ...audit, action: 'Projekt átnevezve' });
  return Response.json({ job: { id, title } });
}
