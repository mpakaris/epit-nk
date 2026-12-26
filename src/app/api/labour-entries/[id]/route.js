import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';
import { checkReadOnly } from '@/lib/readOnlyGuard';
import { ownerOnlyResponse, rowBelongs } from '@/lib/docAccess';

async function resolveAccess(user, entryId) {
  const admin = createAdminClient();
  const [{ data: profile }, { data: entry }] = await Promise.all([
    admin.from('profiles').select('role, display_name').eq('id', user.id).single(),
    admin.from('labour_entries').select('id, project_id, uploaded_by, labour_type, hours, hourly_rate, unit, value_huf, portal_visible').eq('id', entryId).single(),
  ]);
  if (!profile || !entry) return null;

  const { data: project } = await admin
    .from('projects')
    .select('id, owner_id, created_by, collective_id, name')
    .eq('id', entry.project_id)
    .is('deleted_at', null).single();
  if (!project) return null;

  const isSuperAdmin   = profile.role === 'superadmin';
  const isProjectOwner = project.owner_id === user.id || project.created_by === user.id;
  const isOwnEntry     = entry.uploaded_by === user.id;

  if (isSuperAdmin || isProjectOwner) return { admin, profile, entry, project, isManager: true };

  if (project.collective_id) {
    const { data: mem } = await admin.from('collective_members')
      .select('role')
      .eq('collective_id', project.collective_id)
      .eq('user_id', user.id)
      .eq('status', 'active')
      .maybeSingle();
    if (mem?.role === 'owner') return { admin, profile, entry, project, isManager: true };
    if (mem && isOwnEntry) return { admin, profile, entry, project, isManager: false };
    if (mem) return { ownerOnly: true };
    return null;
  }

  return isOwnEntry ? { admin, profile, entry, project, isManager: false } : null;
}

export async function PATCH(request, { params }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const ctx = await resolveAccess(user, id);
  if (!ctx) return Response.json({ error: 'Nincs hozzáférés' }, { status: 403 });
  if (ctx.ownerOnly) return ownerOnlyResponse();
  const { admin, profile, entry, project } = ctx;

  const statusBlocked = await checkCollectiveStatus(admin, project.collective_id);
  if (statusBlocked) return statusBlocked;

  const readOnly = await checkReadOnly(admin, 'projects', project.id, profile.role);
  if (readOnly) return readOnly;

  const fields = await request.json();
  const allowed = ['labour_type', 'hours', 'hourly_rate', 'unit', 'date', 'end_date', 'description', 'room_id', 'portal_visible', 'counts_as_expense'];
  const update = {};
  for (const k of allowed) if (k in fields) update[k] = fields[k];

  if (!ctx.isManager) {
    if ('portal_visible' in update && !!update.portal_visible !== !!entry.portal_visible) return ownerOnlyResponse();
    delete update.portal_visible;
  }
  if (!await rowBelongs(admin, 'project_rooms', update.room_id, 'project_id', project.id))
    return Response.json({ error: 'Not found' }, { status: 404 });

  if ('hours' in update || 'hourly_rate' in update) {
    const h = update.hours       ?? entry.hours       ?? 0;
    const r = update.hourly_rate ?? entry.hourly_rate ?? 0;
    update.value_huf = Math.round(Number(h) * Number(r));
  }

  const { data, error } = await admin.from('labour_entries').update(update).eq('id', id).select().single();
  if (error) {
    logAudit({ entityId: project.collective_id || user.id, userId: user.id, userName: profile.display_name || user.email, action: 'labour.edit_failed', targetType: 'project', targetId: project.id, targetName: project.name, details: { entry_id: id, error: error.message } });
    return Response.json({ error: error.message }, { status: 400 });
  }

  const isPortalToggle = 'portal_visible' in update && Object.keys(update).length === 1;
  logAudit({
    entityId:   project.collective_id || user.id,
    userId:     user.id,
    userName:   profile.display_name || user.email,
    action:     isPortalToggle
      ? (update.portal_visible ? 'Munkabejegyzés megjelent a portálon' : 'Munkabejegyzés eltávolítva a portálról')
      : 'Munkabejegyzés módosítva',
    targetType: 'project',
    targetId:   project.id,
    targetName: project.name,
    details:    isPortalToggle
      ? { portal_visible: update.portal_visible, entry_id: id }
      : { labour_type: update.labour_type ?? entry.labour_type, hours: update.hours ?? entry.hours, unit: update.unit ?? entry.unit, value_huf: update.value_huf ?? entry.value_huf },
  });

  return Response.json({ labourEntry: data });
}

export async function DELETE(request, { params }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const ctx = await resolveAccess(user, id);
  if (!ctx) return Response.json({ error: 'Nincs hozzáférés' }, { status: 403 });
  if (ctx.ownerOnly) return ownerOnlyResponse();
  const { admin, profile, project } = ctx;

  const statusBlockedDel = await checkCollectiveStatus(admin, project.collective_id);
  if (statusBlockedDel) return statusBlockedDel;

  const readOnly = await checkReadOnly(admin, 'projects', project.id, profile.role);
  if (readOnly) return readOnly;

  const { error } = await admin.from('labour_entries').delete().eq('id', id);
  if (error) {
    logAudit({ entityId: project.collective_id || user.id, userId: user.id, userName: profile.display_name || user.email, action: 'labour.delete_failed', targetType: 'project', targetId: project.id, targetName: project.name, details: { entry_id: id, error: error.message } });
    return Response.json({ error: error.message }, { status: 400 });
  }

  logAudit({
    entityId:   project.collective_id || user.id,
    userId:     user.id,
    userName:   profile.display_name || user.email,
    action:     'labour.deleted',
    targetType: 'project',
    targetId:   project.id,
    targetName: project.name,
    details:    { labour_type: ctx.entry.labour_type, hours: ctx.entry.hours, unit: ctx.entry.unit, value_huf: ctx.entry.value_huf },
  });

  return Response.json({ ok: true });
}
