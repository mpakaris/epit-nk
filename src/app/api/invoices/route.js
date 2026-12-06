import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';

export async function POST(request) {
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles').select('role, display_name').eq('id', user.id).single();
  if (!profile) return Response.json({ error: 'Forbidden' }, { status: 403 });

  const {
    projectId, valueHuf, category, description,
    imageUrl, storagePath, ocrSuggestedValue,
    roomId, aiLineItems, aiTotal,
    quantity, unit, unitPrice,
  } = await request.json();

  if (!projectId) return Response.json({ error: 'A projekt megadása kötelező!' }, { status: 400 });
  if (!valueHuf || Number(valueHuf) <= 0) return Response.json({ error: 'Az összeg megadása kötelező!' }, { status: 400 });

  // Verify access to the project
  const { data: project } = await admin.from('projects').select('id, owner_id, created_by, collective_id, name, status').eq('id', projectId).is('deleted_at', null).single();
  if (!project) return Response.json({ error: 'Projekt nem található' }, { status: 404 });
  if (project.status === 'closed' || project.status === 'expired') return Response.json({ error: 'Lezárt projekthez nem lehet adatot hozzáadni.' }, { status: 423 });

  const isSuperAdmin = profile.role === 'superadmin';
  const isOwner = project.owner_id === user.id || project.created_by === user.id;
  let isMember = false;
  if (!isSuperAdmin && !isOwner) {
    const { data: membership } = await admin.from('project_members').select('user_id').eq('project_id', projectId).eq('user_id', user.id).maybeSingle();
    isMember = !!membership;

    if (!isMember && project.collective_id) {
      const { data: collectiveMembership } = await admin.from('collective_members')
        .select('user_id')
        .eq('collective_id', project.collective_id)
        .eq('user_id', user.id)
        .eq('status', 'active')
        .maybeSingle();
      isMember = !!collectiveMembership;
    }
  }
  if (!isSuperAdmin && !isOwner && !isMember)
    return Response.json({ error: 'Nincs hozzáférés' }, { status: 403 });

  const statusBlocked = await checkCollectiveStatus(admin, project.collective_id);
  if (statusBlocked) return statusBlocked;

  const { data: callerProfile } = await admin.from('profiles').select('display_name').eq('id', user.id).single();

  const { data, error } = await admin.from('invoices').insert([{
    project_id:          projectId,
    uploaded_by:         user.id,
    uploader_name:       callerProfile?.display_name || user.email,
    value_huf:           Math.round(Number(valueHuf)),
    ocr_suggested_value: ocrSuggestedValue ? Math.round(Number(ocrSuggestedValue)) : null,
    category:            category || 'other',
    description:         description || '',
    image_url:           imageUrl || '',
    storage_path:        storagePath || '',
    room_id:             roomId || null,
    ai_line_items:       aiLineItems?.length > 0 ? aiLineItems : null,
    ai_total:            aiTotal ? Number(aiTotal) : null,
    quantity:            quantity != null ? Number(quantity) : null,
    unit:                unit || null,
    unit_price:          unitPrice != null ? Number(unitPrice) : null,
  }]).select().single();

  if (error) {
    logAudit({ entityId: project.collective_id || user.id, userId: user.id, userName: callerProfile?.display_name || user.email, action: 'Invoice creation failed', targetType: 'project', targetId: projectId, details: { error: error.message } });
    return Response.json({ error: error.message }, { status: 400 });
  }

  logAudit({
    entityId:   project.collective_id || user.id,
    userId:     user.id,
    userName:   callerProfile?.display_name || user.email,
    action:     'invoice.added',
    targetType: 'project',
    targetId:   projectId,
    targetName: project.name,
    details:    { value_huf: Math.round(Number(valueHuf)), category, description: description || null },
  });

  return Response.json({ invoice: data }, { status: 201 });
}
