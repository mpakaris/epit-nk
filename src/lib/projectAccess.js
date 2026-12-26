import { isDocOwner } from '@/lib/docAccess';
// Who may see and who may manage a project (R3). Contributors and project members only see it.
// `project` is null when it does not exist or is deleted.
export async function projectAccess(admin, projectId, userId, profileRole) {
  const none = { project: null, canView: false, canManage: false };
  if (!projectId) return none;
  const { data: project } = await admin.from('projects')
    .select('id, name, owner_id, created_by, collective_id')
    .eq('id', projectId).is('deleted_at', null).maybeSingle();
  if (!project) return none;

  if (profileRole === 'superadmin' || isDocOwner(project, userId)) {
    return { project, canView: true, canManage: true };
  }
  if (project.collective_id) {
    const { data: mem } = await admin.from('collective_members').select('role')
      .eq('collective_id', project.collective_id).eq('user_id', userId).eq('status', 'active').maybeSingle();
    if (mem) return { project, canView: true, canManage: mem.role === 'owner' };
  }
  const { data: member } = await admin.from('project_members').select('user_id')
    .eq('project_id', projectId).eq('user_id', userId).maybeSingle();
  return { project, canView: !!member, canManage: false };
}
