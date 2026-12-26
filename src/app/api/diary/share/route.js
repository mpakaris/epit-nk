import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { projectAccess } from '@/lib/projectAccess';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';
import { checkReadOnly } from '@/lib/readOnlyGuard';
import { ownerOnlyResponse } from '@/lib/docAccess';

async function requireAuth(supabase, admin) {
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { error: 'Unauthenticated', status: 401 };
  const { data: profile } = await admin.from('profiles').select('id, role, display_name').eq('id', user.id).single();
  if (!profile) return { error: 'Profile not found', status: 403 };
  return { profile, user };
}

// GET /api/diary/share?project_id=X — list tokens for project (project owner or collective owner)
export async function GET(request) {
  const supabase = await createClient();
  const admin = createAdminClient();
  const { profile, error, status } = await requireAuth(supabase, admin);
  if (error) return Response.json({ error }, { status });

  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get('project_id');
  if (!projectId) return Response.json({ error: 'Missing project_id' }, { status: 400 });

  // The tokens are public links: only those who may manage the project get them
  const { project, canView, canManage } = await projectAccess(admin, projectId, profile.id, profile.role);
  if (!project || !canView) return Response.json({ error: 'Project not found or access denied' }, { status: 404 });
  if (!canManage) return Response.json({ tokens: [] });

  const { data: tokens, error: tokensErr } = await admin
    .from('diary_share_tokens')
    .select('*')
    .eq('project_id', projectId)
    .order('created_at', { ascending: false });

  if (tokensErr) return Response.json({ error: tokensErr.message }, { status: 500 });
  return Response.json({ tokens: tokens || [] });
}

// POST /api/diary/share — create share token (project owner or collective owner)
export async function POST(request) {
  const supabase = await createClient();
  const admin = createAdminClient();
  const { profile, error, status } = await requireAuth(supabase, admin);
  if (error) return Response.json({ error }, { status });

  const body = await request.json();
  const { project_id, label, expires_at } = body;
  if (!project_id) return Response.json({ error: 'Missing project_id' }, { status: 400 });

  const { project, canManage } = await projectAccess(admin, project_id, profile.id, profile.role);
  if (!project) return Response.json({ error: 'Project not found' }, { status: 404 });
  if (!canManage) return ownerOnlyResponse();

  const readOnly = await checkReadOnly(admin, 'projects', project.id, profile.role);
  if (readOnly) return readOnly;
  const frozen = await checkCollectiveStatus(admin, project.collective_id);
  if (frozen) return frozen;

  const { data: token, error: insertErr } = await admin.from('diary_share_tokens').insert([{
    project_id,
    label: label || null,
    created_by: profile.id,
    expires_at: expires_at || null,
  }]).select().single();

  if (insertErr) return Response.json({ error: insertErr.message }, { status: 500 });

  logAudit({
    entityId: project.id,
    userId: profile.id,
    userName: profile.display_name,
    action: 'Diary share link created',
    targetType: 'diary_share_token',
    targetId: token.id,
    details: { project_id, label },
  });

  return Response.json({ token }, { status: 201 });
}
