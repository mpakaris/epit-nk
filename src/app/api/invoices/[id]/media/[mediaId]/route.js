import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { checkReadOnly } from '@/lib/readOnlyGuard';
import { ownerOnlyResponse } from '@/lib/docAccess';

export async function DELETE(request, { params }) {
  const { id, mediaId } = await params;
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const admin = createAdminClient();
  const { data: invoice } = await admin.from('invoices')
    .select('project_id, uploaded_by, is_approved').eq('id', id).is('deleted_at', null).single();
  if (!invoice) return Response.json({ error: 'Not found' }, { status: 404 });

  const { data: project } = await admin.from('projects')
    .select('owner_id, created_by, collective_id').eq('id', invoice.project_id).is('deleted_at', null).single();
  const { data: profile } = await admin.from('profiles').select('role').eq('id', user.id).single();

  const isSuperAdmin   = profile?.role === 'superadmin';
  const isProjectOwner = project?.owner_id === user.id || project?.created_by === user.id;
  const isEntryOwner   = invoice.uploaded_by === user.id;

  let isKollektivOwner = false;
  let isMember = false;
  if (!isSuperAdmin && !isProjectOwner && project?.collective_id) {
    const { data: mem } = await admin.from('collective_members')
      .select('role').eq('collective_id', project.collective_id)
      .eq('user_id', user.id).eq('status', 'active').maybeSingle();
    isKollektivOwner = mem?.role === 'owner';
    isMember = !!mem;
  }

  const manages = isSuperAdmin || isProjectOwner || isKollektivOwner;
  const ownOpen = isEntryOwner && !invoice.is_approved && (!project?.collective_id || isMember);
  if (!manages && !ownOpen) {
    logAudit({ userId: user.id, action: 'Invoice media delete denied', targetType: 'invoice_media', targetId: mediaId, details: { error: 'Permission denied', invoice_id: id } });
    return ownerOnlyResponse();
  }

  const readOnly = await checkReadOnly(admin, 'projects', invoice.project_id, profile?.role);
  if (readOnly) return readOnly;

  const { error: err } = await admin.from('invoice_media')
    .delete().eq('id', mediaId).eq('invoice_id', id);
  if (err) return Response.json({ error: err.message }, { status: 400 });

  logAudit({ entityId: project?.collective_id || user.id, userId: user.id, action: 'Invoice media deleted', targetType: 'invoice_media', targetId: mediaId });
  return Response.json({ ok: true });
}
