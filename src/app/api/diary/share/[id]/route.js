import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { projectAccess } from '@/lib/projectAccess';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';
import { checkReadOnly } from '@/lib/readOnlyGuard';
import { ownerOnlyResponse } from '@/lib/docAccess';

// DELETE /api/diary/share/[id] — delete share token (project owner or collective owner)
export async function DELETE(request, { params }) {
  const { id } = await params;
  const supabase = await createClient();
  const admin = createAdminClient();

  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const { data: profile } = await admin.from('profiles').select('id, role, display_name').eq('id', user.id).single();
  if (!profile) return Response.json({ error: 'Forbidden' }, { status: 403 });

  const { data: token } = await admin.from('diary_share_tokens').select('id, project_id').eq('id', id).single();
  if (!token) return Response.json({ error: 'Token not found' }, { status: 404 });
  const { project, canManage } = await projectAccess(admin, token.project_id, user.id, profile.role);
  if (!project || !canManage) return ownerOnlyResponse();
  const readOnly = await checkReadOnly(admin, 'projects', project.id, profile.role);
  if (readOnly) return readOnly;
  const frozen = await checkCollectiveStatus(admin, project.collective_id);
  if (frozen) return frozen;

  const { error: delErr } = await admin.from('diary_share_tokens').delete().eq('id', id);
  if (delErr) return Response.json({ error: delErr.message }, { status: 500 });

  logAudit({
    entityId: project.collective_id || profile.id,
    userId: profile.id,
    userName: profile.display_name,
    action: 'Diary share link deleted',
    targetType: 'diary_share_token',
    targetId: id,
  });

  return Response.json({ success: true });
}
