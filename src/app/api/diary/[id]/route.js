import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';
import { sendEmail } from '@/lib/email';
import { buildDiaryNotificationHtml, wrapEmail } from '@/lib/emailTemplates';

async function getAuth(supabase, admin) {
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return { error: 'Unauthenticated', status: 401 };
  const { data: profile } = await admin.from('profiles').select('id, role, display_name').eq('id', user.id).single();
  if (!profile) return { error: 'Profile not found', status: 403 };
  return { user, profile };
}

async function resolveEntry(entryId, userId, profile, admin) {
  const { data: entry } = await admin.from('diary_entries')
    .select('id, title, project_id, created_by, is_public, portal_notified_at')
    .eq('id', entryId)
    .is('deleted_at', null)
    .single();
  if (!entry) return null;
  if (profile.role === 'superadmin') return { ...entry, isKollektivOwner: true, collectiveId: null };
  // Verify user can access the project
  const { data: project } = await admin.from('projects').select('owner_id, collective_id, created_by').eq('id', entry.project_id).is('deleted_at', null).single();
  if (!project) return null;
  const collectiveId = project.collective_id || null;
  const isProjectOwner = project.owner_id === userId || project.created_by === userId;
  if (isProjectOwner) return { ...entry, isKollektivOwner: true, collectiveId };
  if (collectiveId) {
    const { data: mem } = await admin.from('collective_members').select('role').eq('collective_id', collectiveId).eq('user_id', userId).eq('status', 'active').maybeSingle();
    if (mem) return { ...entry, isKollektivOwner: mem.role === 'owner' || mem.role === 'admin', collectiveId };
  }
  return null;
}

// PATCH /api/diary/[id] — collective owner/admin or entry creator
export async function PATCH(request, { params }) {
  const { id } = await params;
  const supabase = await createClient();
  const admin = createAdminClient();

  const { user, profile, error, status } = await getAuth(supabase, admin);
  if (error) return Response.json({ error }, { status });

  const isSuperAdmin = profile.role === 'superadmin';
  const entry = await resolveEntry(id, user.id, profile, admin);
  if (!entry) return Response.json({ error: 'Entry not found or access denied' }, { status: 404 });

  const isCreator = entry.created_by === user.id;
  if (!isSuperAdmin && !entry.isKollektivOwner && !isCreator) {
    logAudit({ entityId: entry.project_id, userId: user.id, userName: profile.display_name, action: 'Diary entry edit denied', targetType: 'diary_entry', targetId: id, details: { error: 'Permission denied' } });
    return Response.json({ error: 'Nincs jogosultsága szerkeszteni ezt a bejegyzést.' }, { status: 403 });
  }

  const statusBlocked = await checkCollectiveStatus(admin, entry.collectiveId);
  if (statusBlocked) return statusBlocked;

  const body = await request.json();
  const { title, body: entryBody, work_type, internal_note, client_note, entry_date, add_photo_ids, is_public, room_id } = body;

  const updateFields = {};
  if ('title'         in body) updateFields.title         = title?.trim();
  if ('body'          in body) updateFields.body          = entryBody?.trim() || null;
  if ('work_type'     in body) updateFields.work_type     = work_type?.trim() || null;
  if ('internal_note' in body) updateFields.internal_note = internal_note?.trim() || null;
  if ('client_note'   in body) updateFields.client_note   = client_note?.trim() || null;
  if ('entry_date'    in body) updateFields.entry_date    = entry_date || undefined;
  if ('is_public'     in body) updateFields.is_public     = typeof is_public === 'boolean' ? is_public : undefined;
  if ('room_id'       in body) updateFields.room_id       = room_id || null;

  if ('title' in updateFields && !updateFields.title)
    return Response.json({ error: 'A cím nem lehet üres' }, { status: 400 });

  let updated = entry;
  if (Object.keys(updateFields).length) {
    const { data, error: updateErr } = await admin.from('diary_entries')
      .update(updateFields)
      .eq('id', id)
      .select()
      .single();
    if (updateErr) {
      logAudit({ entityId: entry.project_id, userId: user.id, userName: profile.display_name, action: 'Diary entry update failed', targetType: 'diary_entry', targetId: id, details: { error: updateErr.message } });
      return Response.json({ error: updateErr.message }, { status: 500 });
    }
    updated = data;
  }

  if (Array.isArray(add_photo_ids) && add_photo_ids.length > 0) {
    await admin.from('diary_photos').update({ entry_id: id }).in('id', add_photo_ids);
  }

  const { data: photos } = await admin
    .from('diary_photos').select('*').eq('entry_id', id).order('created_at');

  const wasVisibilityChange = typeof is_public === 'boolean' && is_public !== entry.is_public;
  const auditAction = wasVisibilityChange
    ? (is_public ? 'Diary entry published to client' : 'Diary entry hidden from client')
    : 'Napló bejegyzés módosítva';

  // Send client notification on FIRST time diary entry is made public
  if (wasVisibilityChange && is_public && !entry.portal_notified_at) {
    try {
      const { data: project } = await admin
        .from('projects')
        .select('name, client_id, owner_id')
        .eq('id', entry.project_id)
        .single();

      if (project?.client_id) {
        const [{ data: client }, { data: contractor }] = await Promise.all([
          admin.from('clients').select('email, name').eq('id', project.client_id).is('deleted_at', null).single(),
          admin.from('profiles').select('locale').eq('id', project.owner_id).single(),
        ]);

        if (client?.email) {
          const clientLocale = contractor?.locale || 'hu';
          const rawAppUrl = process.env.NEXT_PUBLIC_APP_URL || '';
          const appUrl = rawAppUrl.includes('localhost') ? 'https://okosszaki.hu' : (rawAppUrl || 'https://okosszaki.hu');
          const portalUrl = `${appUrl}/portal?email=${encodeURIComponent(client.email)}&lang=${clientLocale}`;

          const subjectMap = {
            hu: `Új napló bejegyzés: ${project.name}`,
            de: `Neuer Tagebucheintrag: ${project.name}`,
            en: `New diary entry: ${project.name}`,
          };
          const subject = subjectMap[clientLocale] || subjectMap.hu;
          const bodyHtml = buildDiaryNotificationHtml({
            projectName: project.name,
            entryTitle: updated.title || entry.title,
            portalUrl,
            locale: clientLocale,
          });

          await sendEmail({ to: client.email, subject, html: wrapEmail(bodyHtml, subject, clientLocale) });

          await admin.from('diary_entries')
            .update({ portal_notified_at: new Date().toISOString() })
            .eq('id', id);
        }
      }
    } catch { /* non-fatal — notification failure must not block the response */ }
  }

  logAudit({
    entityId: entry.project_id,
    userId: profile.id,
    userName: profile.display_name,
    action: auditAction,
    targetType: 'diary_entry',
    targetId: id,
    targetName: updated.title || entry.title,
  });

  return Response.json({ entry: { ...updated, photos: photos || [] } });
}

// DELETE /api/diary/[id] — admin, superadmin, or entry owner
export async function DELETE(request, { params }) {
  const { id } = await params;
  const supabase = await createClient();
  const admin = createAdminClient();

  const { user, profile, error, status } = await getAuth(supabase, admin);
  if (error) return Response.json({ error }, { status });

  const isSuperAdmin = profile.role === 'superadmin';
  const entry = await resolveEntry(id, user.id, profile, admin);
  if (!entry) return Response.json({ error: 'Entry not found or access denied' }, { status: 404 });

  const isCreator = entry.created_by === user.id;
  if (!isSuperAdmin && !entry.isKollektivOwner && !isCreator) {
    return Response.json({ error: 'Nincs jogosultsága törölni ezt a bejegyzést' }, { status: 403 });
  }

  const statusBlockedDel = await checkCollectiveStatus(admin, entry.collectiveId);
  if (statusBlockedDel) return statusBlockedDel;

  const { error: delErr } = await admin.from('diary_entries')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', id);
  if (delErr) {
    logAudit({ entityId: entry.project_id, userId: user.id, userName: profile.display_name, action: 'Diary entry deletion failed', targetType: 'diary_entry', targetId: id, details: { error: delErr.message } });
    return Response.json({ error: delErr.message }, { status: 500 });
  }

  logAudit({
    entityId: entry.project_id,
    userId: profile.id,
    userName: profile.display_name,
    action: 'Napló bejegyzés törölve',
    targetType: 'diary_entry',
    targetId: id,
    targetName: entry.title,
  });

  return Response.json({ success: true });
}
