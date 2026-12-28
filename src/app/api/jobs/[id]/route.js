import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';
import { logAudit } from '@/lib/audit';
import { hasPendingTransfer } from '@/lib/transferLock';

// Table, name column, and which documents may be renamed with the card
const DOCUMENTS = [
  ['surveys', 'title', () => true],
  ['pre_checks', 'title', () => true],
  // A sent or accepted offer keeps the name the client has seen
  ['quotes', 'title', q => !q.status || q.status === 'draft'],
  ['projects', 'name', () => true],
];

const LOCKED = 'Az ajánlat már elment, az ügyfél nem módosítható.';

async function chooseClient(admin, { job, clientId, user, profile }) {
  const audit = { entityId: job.collective_id || user.id, userId: user.id, userName: profile.display_name || user.email, targetType: 'job', targetId: job.id, targetName: job.title };
  const refuse = (error, status) => {
    logAudit({ ...audit, action: 'Job client change denied', details: { client_id: clientId, reason: error } });
    return Response.json({ error }, { status });
  };

  // Only your own clients, also for a superadmin
  const { data: client } = await admin.from('clients').select('id, name, email, owner_id')
    .eq('id', clientId).eq('owner_id', user.id).is('deleted_at', null).maybeSingle();
  if (!client) return refuse('Az ügyfél nem található.', 404);

  if (job.client_id && job.client_id !== client.id && job.client_locked_at) return refuse(LOCKED, 423);

  for (const table of ['surveys', 'quotes', 'projects']) {
    const { data: docs } = await admin.from(table).select('*').eq('job_id', job.id).is('deleted_at', null);
    for (const doc of docs || []) {
      if (doc.client_id === client.id) continue;
      if (table === 'quotes' && doc.client_id && (doc.portal_visible || ['sent', 'accepted', 'rejected'].includes(doc.status))) return refuse(LOCKED, 423);
      if (doc.is_read_only || doc.locked_reason) return refuse('A projekt egyik dokumentuma csak olvasható.', 423);
      if (await hasPendingTransfer(table.slice(0, -1), doc.id)) return refuse('A projekt egyik dokumentuma átadás alatt áll.', 423);
    }
  }

  const { data: saved, error } = await admin.from('jobs')
    .update({ client_id: client.id, updated_at: new Date().toISOString() })
    .eq('id', job.id).select('client_locked_at').single();
  if (error) return refuse(error.message.includes('client_locked') ? LOCKED : error.message, error.message.includes('client_locked') ? 423 : 500);

  logAudit({ ...audit, action: 'Projekt ügyfele beállítva', details: { client_id: client.id, client_name: client.name, previous_client_id: job.client_id || null } });
  return Response.json({ job: { id: job.id, client_id: client.id, client_locked_at: saved.client_locked_at, client } });
}

// PATCH /api/jobs/[id] { title }: rename a project card and its documents
// PATCH /api/jobs/[id] { closed }: close or reopen the card; its documents stay as they are
// PATCH /api/jobs/[id] { clientId }: set the project's client; the database copies it to the documents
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

  const body = await request.json().catch(() => ({}));
  const closing = typeof body.closed === 'boolean';
  const choosing = typeof body.clientId === 'string';
  if (closing && body.title !== undefined) return Response.json({ error: 'Érvénytelen kérés' }, { status: 400 });

  if (profile.role !== 'superadmin') {
    let allowed = job.owner_id === user.id;
    if (job.collective_id) {
      const { data: mem } = await admin.from('collective_members').select('role')
        .eq('user_id', user.id).eq('collective_id', job.collective_id).eq('status', 'active').maybeSingle();
      // Only the collective's owner renames its projects sets their client, closes and reopens them
      allowed = mem?.role === 'owner';
    }
    if (!allowed) {
      logAudit({ entityId: job.collective_id || user.id, userId: user.id, userName: profile.display_name || user.email, action: 'Job change denied', targetType: 'job', targetId: id });
      const error = choosing ? 'Nincs jogosultságod az ügyfél megadásához.' : closing ? 'Nincs jogosultságod a projekt lezárásához.' : 'Nincs jogosultságod átnevezni.';
      return Response.json({ error }, { status: 403 });
    }
  }

  const statusBlocked = await checkCollectiveStatus(admin, job.collective_id);
  if (statusBlocked) return statusBlocked;

  if (choosing) return chooseClient(admin, { job, clientId: body.clientId, user, profile });

  if (closing) {
    const entry = { entityId: job.collective_id || user.id, userId: user.id, userName: profile.display_name || user.email, targetType: 'job', targetId: id, targetName: job.title };
    const closedAt = body.closed ? new Date().toISOString() : null;
    const { error } = await admin.from('jobs').update({ closed_at: closedAt, updated_at: new Date().toISOString() }).eq('id', id);
    if (error) {
      logAudit({ ...entry, action: 'Job close failed', details: { closed: body.closed, error: error.message } });
      return Response.json({ error: error.message }, { status: 500 });
    }
    logAudit({ ...entry, action: body.closed ? 'Projekt lezárva' : 'Projekt újranyitva' });
    return Response.json({ job: { id, closed_at: closedAt } });
  }

  const title = String(body.title || '').trim().slice(0, 200);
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
