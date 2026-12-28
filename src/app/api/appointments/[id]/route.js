import { dateError } from '@/lib/documentInput';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { clientBlock } from '@/lib/clientAccess';
import { checkGate } from '@/lib/checkGate';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';
import { logAudit } from '@/lib/audit';

async function getCallerAndAppointment(id) {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { err: 'Unauthenticated', status: 401 };

  const admin = createAdminClient();
  const { data: appt } = await admin.from('appointments').select('*').eq('id', id).is('deleted_at', null).single();
  if (!appt) return { err: 'Not found', status: 404 };

  const isOwner = appt.owner_id === user.id || appt.created_by === user.id;
  if (!isOwner) return { err: 'Forbidden', status: 403 };

  return { user, admin, appt };
}

const LINKS = { linked_survey_id: 'surveys', linked_quote_id: 'quotes', linked_project_id: 'projects' };

// A linked document must live in the appointment's own workspace
async function linksInWorkspace(admin, update, appt) {
  for (const [field, table] of Object.entries(LINKS)) {
    if (!update[field]) continue;
    const { data: doc } = await admin.from(table).select('owner_id, collective_id').eq('id', update[field]).is('deleted_at', null).maybeSingle();
    if (!doc || (doc.collective_id || null) !== (appt.collective_id || null)) return false;
    if (!appt.collective_id && doc.owner_id !== appt.owner_id) return false;
  }
  return true;
}

export async function GET(request, { params }) {
  const { id } = await params;
  const ctx = await getCallerAndAppointment(id);
  if (ctx.err) return Response.json({ error: ctx.err }, { status: ctx.status });

  const { admin, appt } = ctx;

  // Check if the linked document still exists (not soft-deleted)
  let linkedDocDeleted = false;
  let linkedDocHref    = null;

  if (appt.linked_survey_id) {
    const { data } = await admin.from('surveys').select('deleted_at, title').eq('id', appt.linked_survey_id).single();
    linkedDocDeleted = !data || !!data.deleted_at;
    if (!linkedDocDeleted) linkedDocHref = `/felmeres/${appt.linked_survey_id}`;
  } else if (appt.linked_quote_id) {
    const { data } = await admin.from('quotes').select('deleted_at, title').eq('id', appt.linked_quote_id).single();
    linkedDocDeleted = !data || !!data.deleted_at;
    if (!linkedDocDeleted) linkedDocHref = `/ajanlatok/${appt.linked_quote_id}`;
  } else if (appt.linked_project_id) {
    const { data } = await admin.from('projects').select('deleted_at, name').eq('id', appt.linked_project_id).single();
    linkedDocDeleted = !data || !!data.deleted_at;
    if (!linkedDocDeleted) linkedDocHref = `/projektek/${appt.linked_project_id}`;
  }

  return Response.json({ appointment: appt, linkedDocDeleted, linkedDocHref });
}

export async function PATCH(request, { params }) {
  const { id } = await params;
  const ctx = await getCallerAndAppointment(id);
  if (ctx.err) return Response.json({ error: ctx.err }, { status: ctx.status });

  const { data: me } = await ctx.admin.from('profiles').select('role, subscription_tier, is_subscription_premium, trial_ends_at').eq('id', ctx.user.id).single();
  const gate = checkGate(me, 'calendar');
  if (!gate.allowed) return Response.json({ error: gate.error, upgrade_required: gate.upgradeTarget }, { status: 403 });
  const statusBlocked = await checkCollectiveStatus(ctx.admin, ctx.appt.collective_id);
  if (statusBlocked) return statusBlocked;

  const body = await request.json();
  const allowed = ['title', 'date', 'time', 'client_id', 'linked_survey_id', 'linked_quote_id', 'linked_project_id', 'link_type'];
  const update = {};
  for (const k of allowed) if (k in body) update[k] = body[k];

  if ('title' in update && !String(update.title ?? '').trim())
    return Response.json({ error: 'A cím kötelező' }, { status: 400 });
  const badDate = 'date' in update ? dateError(update.date) : null;
  if (badDate) return Response.json({ error: badDate }, { status: 400 });

  if (!(await linksInWorkspace(ctx.admin, update, ctx.appt)))
    return Response.json({ error: 'A kapcsolt dokumentum nem található.' }, { status: 404 });
  const badClient = await clientBlock(ctx.admin, { clientId: update.client_id, userId: ctx.user.id, currentClientId: ctx.appt.client_id, collectiveId: ctx.appt.collective_id, role: me?.role });
  if (badClient) return badClient;

  const { data, error } = await ctx.admin.from('appointments').update(update).eq('id', id).select().single();
  if (error) return Response.json({ error: error.message }, { status: 400 });

  const { data: prof } = await ctx.admin.from('profiles').select('display_name').eq('id', ctx.user.id).single();
  logAudit({
    entityId:   ctx.appt.collective_id || ctx.user.id,
    userId:     ctx.user.id,
    userName:   prof?.display_name || ctx.user.email,
    action:     'Időpont módosítva',
    targetType: 'appointment',
    targetId:   id,
    targetName: data.title,
  });

  return Response.json({ appointment: data });
}

export async function DELETE(request, { params }) {
  const { id } = await params;
  const ctx = await getCallerAndAppointment(id);
  if (ctx.err) return Response.json({ error: ctx.err }, { status: ctx.status });

  const { error } = await ctx.admin.from('appointments').update({ deleted_at: new Date().toISOString() }).eq('id', id);
  if (error) return Response.json({ error: error.message }, { status: 400 });

  const { data: prof } = await ctx.admin.from('profiles').select('display_name').eq('id', ctx.user.id).single();
  logAudit({
    entityId:   ctx.appt.collective_id || ctx.user.id,
    userId:     ctx.user.id,
    userName:   prof?.display_name || ctx.user.email,
    action:     'Időpont törölve',
    targetType: 'appointment',
    targetId:   id,
    targetName: ctx.appt.title,
  });

  return Response.json({ success: true });
}
