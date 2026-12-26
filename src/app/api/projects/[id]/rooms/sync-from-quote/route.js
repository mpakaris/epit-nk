import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { copyQuoteRooms } from '@/lib/quoteProject';
import { ownerOnlyResponse } from '@/lib/docAccess';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';

export async function POST(request, { params }) {
  const { id: projectId } = await params;

  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles').select('id, role').eq('id', user.id).single();
  if (!profile) return Response.json({ error: 'Forbidden' }, { status: 403 });

  const { data: project } = await admin.from('projects').select('id, owner_id, created_by, collective_id, is_read_only').eq('id', projectId).is('deleted_at', null).single();
  if (!project) return Response.json({ error: 'Project not found' }, { status: 404 });

  const isSuperAdmin = profile.role === 'superadmin';
  const isOwner = project.owner_id === user.id || project.created_by === user.id;
  let isCollectiveMember = false;
  let isKollektivOwner = false;
  if (!isSuperAdmin && !isOwner && project.collective_id) {
    const { data: mem } = await admin.from('collective_members').select('role').eq('collective_id', project.collective_id).eq('user_id', user.id).eq('status', 'active').maybeSingle();
    isCollectiveMember = !!mem;
    isKollektivOwner = mem?.role === 'owner';
  }
  if (!isSuperAdmin && !isOwner && !isCollectiveMember)
    return Response.json({ error: 'Forbidden' }, { status: 403 });
  // It writes the quoted amounts, which are the owner's
  if (!isSuperAdmin && !isOwner && !isKollektivOwner) return ownerOnlyResponse();
  if (!isSuperAdmin && project.is_read_only)
    return Response.json({ error: 'Ez a dokumentum csak olvasható. Prémium csomagra váltva újra szerkeszthetővé válik.', read_only: true }, { status: 403 });

  const frozen = await checkCollectiveStatus(admin, project.collective_id);
  if (frozen) return frozen;

  // Find the linked quote (exclude soft-deleted)
  const { data: linkedQuote } = await admin
    .from('quotes')
    .select('id')
    .eq('project_id', projectId)
    .is('deleted_at', null)
    .maybeSingle();

  if (!linkedQuote) return Response.json({ created: 0, message: 'Nincs kapcsolt ajánlat' });

  const { rooms: created, total, error: insertErr } = await copyQuoteRooms(admin, projectId, linkedQuote.id);
  if (!total) return Response.json({ created: 0, message: 'Az ajánlatnak nincsenek szekciói' });
  if (!insertErr && !created.length) return Response.json({ created: 0, message: 'Minden szekció már be van importálva' });

  if (insertErr) {
    logAudit({ entityId: project.collective_id || user.id, userId: user.id, userName: profile.display_name || '', action: 'Rooms sync from quote failed', targetType: 'project_room', targetId: projectId, details: { error: insertErr.message } });
    return Response.json({ error: insertErr.message }, { status: 500 });
  }

  logAudit({ entityId: project.collective_id || user.id, userId: user.id, userName: profile.display_name || '', action: 'Rooms synced from quote', targetType: 'project_room', targetId: projectId, details: { created: created.length } });
  return Response.json({ created: created.length, rooms: created });
}
