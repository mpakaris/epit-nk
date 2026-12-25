import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { checkReadOnly } from '@/lib/readOnlyGuard';

export async function POST(request, { params }) {
  const { id } = await params;

  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const admin = createAdminClient();
  const [{ data: profile }, { data: invoice }] = await Promise.all([
    admin.from('profiles').select('role, display_name').eq('id', user.id).single(),
    admin.from('invoices').select('id, project_id, uploaded_by, value_huf, category, is_approved').eq('id', id).is('deleted_at', null).single(),
  ]);
  if (!profile || !invoice) return Response.json({ error: 'Nem található' }, { status: 404 });

  const { data: project } = await admin.from('projects')
    .select('id, owner_id, created_by, collective_id, name, status')
    .eq('id', invoice.project_id).is('deleted_at', null).single();
  if (!project) return Response.json({ error: 'Projekt nem található' }, { status: 404 });
  if (project.status === 'closed' || project.status === 'expired')
    return Response.json({ error: 'Lezárt projekt.' }, { status: 423 });

  if (profile.role !== 'superadmin') {
    const isOwner = project.owner_id === user.id || project.created_by === user.id;
    let isKollektivOwner = false;
    if (!isOwner && project.collective_id) {
      const { data: mem } = await admin.from('collective_members').select('role')
        .eq('collective_id', project.collective_id).eq('user_id', user.id).eq('status', 'active').maybeSingle();
      isKollektivOwner = mem?.role === 'owner' || mem?.role === 'admin';
    }
    if (!isOwner && !isKollektivOwner)
      return Response.json({ error: 'Csak a projekt tulajdonosa hagyhatja jóvá a számlát.' }, { status: 403 });
  }

  const readOnly = await checkReadOnly(admin, 'projects', project.id, profile.role);
  if (readOnly) return readOnly;

  if (invoice.is_approved) return Response.json({ error: 'Ez a számla már jóvá van hagyva.' }, { status: 409 });

  const { data: updated, error } = await admin.from('invoices')
    .update({ is_approved: true, approved_by: user.id, approved_at: new Date().toISOString() })
    .eq('id', id)
    .select().single();
  if (error) {
    logAudit({ entityId: project.collective_id || user.id, userId: user.id, userName: profile.display_name || user.email, action: 'invoice.approve_failed', targetType: 'project', targetId: project.id, targetName: project.name, details: { invoice_id: id, error: error.message } });
    return Response.json({ error: error.message }, { status: 400 });
  }

  logAudit({
    entityId:   project.collective_id || user.id,
    userId:     user.id,
    userName:   profile.display_name || user.email,
    action:     'invoice.approved',
    targetType: 'project',
    targetId:   project.id,
    targetName: project.name,
    details:    { invoice_id: id, value_huf: invoice.value_huf, category: invoice.category },
  });

  return Response.json({ invoice: updated });
}
