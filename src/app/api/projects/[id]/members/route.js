import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { projectAccess } from '@/lib/projectAccess';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';
import { checkReadOnly } from '@/lib/readOnlyGuard';
import { listLimitBlock } from '@/lib/listLimits';

export async function PUT(request, { params }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles').select('role, display_name').eq('id', user.id).single();
  if (!profile) return Response.json({ error: 'Forbidden' }, { status: 403 });

  const { project, canManage } = await projectAccess(admin, id, user.id, profile.role);
  if (!project) return Response.json({ error: 'Not found' }, { status: 404 });
  if (!canManage) return Response.json({ error: 'Forbidden' }, { status: 403 });

  const readOnly = await checkReadOnly(admin, 'projects', id, profile.role);
  if (readOnly) return readOnly;
  const frozen = await checkCollectiveStatus(admin, project.collective_id);
  if (frozen) return frozen;

  const { memberIds = [] } = await request.json();
  const tooMany = listLimitBlock({ memberIds });
  if (tooMany) return tooMany;
  // Only people of the project's own collective; a personal project has no members
  if (!Array.isArray(memberIds) || (memberIds.length > 0 && !project.collective_id))
    return Response.json({ error: 'Invalid members' }, { status: 400 });

  let validIds = [];
  if (memberIds.length > 0) {
    const { data: validMembers, error: membersErr } = await admin
      .from('collective_members')
      .select('user_id')
      .eq('collective_id', project.collective_id)
      .in('user_id', memberIds)
      .eq('status', 'active');
    if (membersErr) return Response.json({ error: membersErr.message }, { status: 500 });
    validIds = (validMembers || []).map(m => m.user_id);
  }

  await admin.from('project_members').delete().eq('project_id', id);
  if (validIds.length > 0) {
    await admin.from('project_members').insert(
      validIds.map(uId => ({ project_id: id, user_id: uId }))
    );
  }

  logAudit({
    entityId: project.collective_id || user.id,
    userId:   user.id,
    userName: profile.display_name || user.email,
    action:   'project.members_updated',
    targetType: 'project',
    targetId:   id,
    targetName: project.name,
    details: { memberCount: validIds.length },
  });

  return Response.json({ success: true, memberIds: validIds });
}
