import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';
import { invoiceFileRef } from '@/lib/invoiceFile';
import { ownerOnlyResponse, rowBelongs } from '@/lib/docAccess';

async function resolveAccess(user, invoiceId) {
  const admin = createAdminClient();
  const [{ data: profile }, { data: invoice }] = await Promise.all([
    admin.from('profiles').select('role, display_name').eq('id', user.id).single(),
    admin.from('invoices').select('id, project_id, uploaded_by, value_huf, category, image_url, is_approved, portal_visible, invoice_status').eq('id', invoiceId).is('deleted_at', null).single(),
  ]);
  if (!profile || !invoice) return null;

  const { data: project } = await admin
    .from('projects')
    .select('id, owner_id, created_by, collective_id, name, is_read_only')
    .eq('id', invoice.project_id)
    .is('deleted_at', null).single();
  if (!project) return null;

  const isSuperAdmin   = profile.role === 'superadmin';
  const isProjectOwner = project.owner_id === user.id || project.created_by === user.id;
  const isOwnEntry     = invoice.uploaded_by === user.id;

  if (isSuperAdmin || isProjectOwner) return { admin, profile, invoice, project, isManager: true };

  if (project.collective_id) {
    const { data: mem } = await admin.from('collective_members')
      .select('role')
      .eq('collective_id', project.collective_id)
      .eq('user_id', user.id)
      .eq('status', 'active')
      .maybeSingle();
    if (mem?.role === 'owner') return { admin, profile, invoice, project, isManager: true };
    if (mem && isOwnEntry) return { admin, profile, invoice, project, isManager: false };
    if (mem) return { ownerOnly: true };
    return null;
  }

  return isOwnEntry ? { admin, profile, invoice, project, isManager: false } : null;
}

export async function PATCH(request, { params }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const ctx = await resolveAccess(user, id);
  if (!ctx) return Response.json({ error: 'Nincs hozzáférés' }, { status: 403 });
  if (ctx.ownerOnly) return ownerOnlyResponse();
  const { admin, profile, project } = ctx;

  const statusBlocked = await checkCollectiveStatus(admin, project.collective_id);
  if (statusBlocked) return statusBlocked;

  if (ctx.profile.role !== 'superadmin' && project.is_read_only)
    return Response.json({ error: 'Ez a dokumentum csak olvasható. Prémium csomagra váltva újra szerkeszthetővé válik.', read_only: true }, { status: 403 });

  const fields = await request.json();
  const allowed = ['value_huf', 'category', 'description', 'room_id', 'ai_line_items', 'ai_total', 'portal_visible', 'quantity', 'unit', 'unit_price', 'invoice_number', 'keltes_datum', 'teljesites_datum', 'fizetesi_datum', 'payment_type', 'invoice_status'];
  const update = {};
  for (const k of allowed) if (k in fields) update[k] = fields[k];

  if (!ctx.isManager) {
    // An approved expense is the owner's decision; payment and client visibility always are
    const changes = key => key in fields && (fields[key] || false) !== (ctx.invoice[key] || false);
    if (ctx.invoice.is_approved || changes('portal_visible') || changes('invoice_status')) return ownerOnlyResponse();
    delete update.portal_visible;
    delete update.invoice_status;
  }
  if (!await rowBelongs(admin, 'project_rooms', update.room_id, 'project_id', project.id))
    return Response.json({ error: 'Not found' }, { status: 404 });

  // The storage path follows from the file, and only a changed file is checked
  if ('image_url' in fields && fields.image_url !== ctx.invoice.image_url) {
    const file = invoiceFileRef(fields.image_url, { userId: user.id, isSuperAdmin: profile.role === 'superadmin' });
    if (!file) return Response.json({ error: 'Ez a fájl nem csatolható.' }, { status: 403 });
    Object.assign(update, file);
  }

  let write = admin.from('invoices').update(update).eq('id', id);
  // An approval that lands while this request runs wins
  if (!ctx.isManager) write = write.not('is_approved', 'is', true);
  const { data, error } = await write.select().single();
  if (error) {
    logAudit({ entityId: project.collective_id || user.id, userId: user.id, userName: profile.display_name || user.email, action: 'invoice.edit_failed', targetType: 'project', targetId: project.id, targetName: project.name, details: { invoice_id: id, error: error.message } });
    return Response.json({ error: error.message }, { status: 400 });
  }

  const isPortalToggle  = 'portal_visible' in update && Object.keys(update).length === 1;
  const isStatusToggle  = 'invoice_status' in update && Object.keys(update).length === 1;
  logAudit({
    entityId:   project.collective_id || user.id,
    userId:     user.id,
    userName:   profile.display_name || user.email,
    action:     isPortalToggle
      ? (update.portal_visible ? 'invoice.portal_shown' : 'invoice.portal_hidden')
      : isStatusToggle
        ? (update.invoice_status === 'paid' ? 'invoice.marked_paid' : 'invoice.marked_unpaid')
        : 'invoice.edited',
    targetType: 'project',
    targetId:   project.id,
    targetName: project.name,
    details:    isPortalToggle
      ? { portal_visible: update.portal_visible, invoice_id: id }
      : isStatusToggle
        ? { invoice_status: update.invoice_status, invoice_id: id }
        : { value_huf: update.value_huf, category: update.category, invoice_id: id },
  });

  return Response.json({ invoice: data });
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

  if (ctx.profile.role !== 'superadmin' && project.is_read_only)
    return Response.json({ error: 'Ez a dokumentum csak olvasható. Prémium csomagra váltva újra szerkeszthetővé válik.', read_only: true }, { status: 403 });

  if (!ctx.isManager && ctx.invoice.is_approved) return ownerOnlyResponse();

  const { error } = await admin.from('invoices').update({
    deleted_at:       new Date().toISOString(),
    deleted_by_name:  profile.display_name || user.email,
  }).eq('id', id);
  if (error) {
    logAudit({ entityId: project.collective_id || user.id, userId: user.id, userName: profile.display_name || user.email, action: 'invoice.delete_failed', targetType: 'project', targetId: project.id, targetName: project.name, details: { invoice_id: id, error: error.message } });
    return Response.json({ error: error.message }, { status: 400 });
  }

  logAudit({
    entityId:   project.collective_id || user.id,
    userId:     user.id,
    userName:   profile.display_name || user.email,
    action:     'invoice.deleted',
    targetType: 'project',
    targetId:   project.id,
    targetName: project.name,
    details:    { value_huf: ctx.invoice.value_huf, category: ctx.invoice.category },
  });

  return Response.json({ ok: true });
}
