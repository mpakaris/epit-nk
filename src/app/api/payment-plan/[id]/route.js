import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { checkReadOnly } from '@/lib/readOnlyGuard';

async function resolveItem(userId, itemId) {
  const admin = createAdminClient();
  const [{ data: profile }, { data: item }] = await Promise.all([
    admin.from('profiles').select('role, display_name').eq('id', userId).single(),
    admin.from('payment_plan_items').select('*').eq('id', itemId).single(),
  ]);
  if (!profile || !item) return { admin, profile, item, allowed: false };

  const isSuperAdmin = profile.role === 'superadmin';
  if (isSuperAdmin) return { admin, profile, item, project: null, allowed: true };

  const { data: project } = await admin.from('projects').select('owner_id, created_by, collective_id').eq('id', item.project_id).is('deleted_at', null).single();
  if (!project) return { admin, profile, item, project: null, allowed: false };

  const isOwner = project.owner_id === userId || project.created_by === userId;
  if (isOwner) return { admin, profile, item, project, allowed: true };

  if (project.collective_id) {
    const { data: mem } = await admin.from('collective_members').select('role').eq('collective_id', project.collective_id).eq('user_id', userId).eq('status', 'active').maybeSingle();
    if (mem && (mem.role === 'owner' || mem.role === 'admin')) return { admin, profile, item, project, allowed: true };
  }

  return { admin, profile, item, project, allowed: false };
}

export async function PATCH(request, { params }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const { admin, profile, item, project, allowed } = await resolveItem(user.id, id);
  if (!allowed) return Response.json({ error: 'Csak a projekt tulajdonosa módosíthatja a fizetési tervet.' }, { status: 403 });
  if (!item) return Response.json({ error: 'Nem található' }, { status: 404 });

  const readOnly = await checkReadOnly(admin, 'projects', item.project_id, profile.role);
  if (readOnly) return readOnly;

  const body = await request.json();
  const allowed_fields = ['label', 'amount_huf', 'due_date', 'note', 'status', 'paid_at', 'sent_at', 'sort_order'];
  const updates = {};
  for (const key of allowed_fields) {
    if (key in body) updates[key] = body[key];
  }

  if ('amount_huf' in updates) updates.amount_huf = Math.round(Number(updates.amount_huf));
  if (updates.status === 'paid' && !updates.paid_at) updates.paid_at = new Date().toISOString();
  if (updates.status === 'sent' && !updates.sent_at) updates.sent_at = new Date().toISOString();
  if (updates.status === 'pending') { updates.paid_at = null; updates.sent_at = null; }

  const { data: updated, error } = await admin.from('payment_plan_items').update(updates).eq('id', id).select().single();
  if (error) return Response.json({ error: error.message }, { status: 400 });
  logAudit({ entityId: project?.collective_id || user.id, userId: user.id, userName: profile.display_name || '', action: updates.status ? `Payment item marked ${updates.status}` : 'Payment item updated', targetType: 'payment_item', targetId: id, targetName: item.label });
  return Response.json({ item: updated });
}

export async function DELETE(request, { params }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const { admin, profile: profileDel, item, project, allowed } = await resolveItem(user.id, id);
  if (!allowed) return Response.json({ error: 'Csak a projekt tulajdonosa törölhet fizetési tételt.' }, { status: 403 });
  if (!item) return Response.json({ error: 'Nem található' }, { status: 404 });

  const readOnly = await checkReadOnly(admin, 'projects', item.project_id, profileDel.role);
  if (readOnly) return readOnly;

  const { error } = await admin.from('payment_plan_items').delete().eq('id', id);
  if (error) return Response.json({ error: error.message }, { status: 400 });
  logAudit({ entityId: project?.collective_id || user.id, userId: user.id, userName: profileDel.display_name || '', action: 'Payment item deleted', targetType: 'payment_item', targetId: id, targetName: item.label });
  return Response.json({ ok: true });
}
