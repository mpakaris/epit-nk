import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { deleteFromR2 } from '@/lib/r2';
import { logAudit } from '@/lib/audit';
import { projectAccess } from '@/lib/projectAccess';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';
import { checkReadOnly } from '@/lib/readOnlyGuard';
import { ownerOnlyResponse } from '@/lib/docAccess';

export async function DELETE(request, { params }) {
  const { id: itemId, fileId } = await params;

  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles').select('role').eq('id', user.id).single();
  if (!profile) {
    return Response.json({ error: 'Nincs jogosultság' }, { status: 403 });
  }

  const { data: file } = await admin
    .from('payment_item_files')
    .select('storage_path')
    .eq('id', fileId)
    .eq('item_id', itemId)
    .single();

  if (!file) return Response.json({ error: 'Fájl nem található' }, { status: 404 });

  const { data: item } = await admin.from('payment_plan_items').select('project_id').eq('id', itemId).maybeSingle();
  const { project, canManage } = await projectAccess(admin, item?.project_id, user.id, profile.role);
  if (!project) return Response.json({ error: 'Projekt nem található' }, { status: 404 });
  if (!canManage) return ownerOnlyResponse();
  const readOnly = await checkReadOnly(admin, 'projects', project.id, profile.role);
  if (readOnly) return readOnly;
  const frozen = await checkCollectiveStatus(admin, project.collective_id);
  if (frozen) return frozen;

  if (file.storage_path) {
    try { await deleteFromR2(file.storage_path); } catch { /* continue even if R2 delete fails */ }
  }

  const { error } = await admin.from('payment_item_files').delete().eq('id', fileId);
  if (error) return Response.json({ error: error.message }, { status: 400 });
  logAudit({ userId: user.id, action: 'Payment file deleted', targetType: 'payment_file', targetId: fileId, details: { item_id: itemId } });
  return Response.json({ ok: true });
}
