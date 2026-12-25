import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { deleteFromR2 } from '@/lib/r2';
import { logAudit } from '@/lib/audit';
import { checkReadOnly } from '@/lib/readOnlyGuard';

// DELETE /api/diary/photos/[id] — admin or entry owner only
export async function DELETE(request, { params }) {
  const { id } = await params;
  const supabase = await createClient();
  const admin = createAdminClient();

  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const { data: profile } = await admin.from('profiles').select('id, role').eq('id', user.id).single();
  if (!profile) return Response.json({ error: 'Profile not found' }, { status: 403 });

  const { data: photo } = await admin.from('diary_photos').select('id, drive_file_id, entry_id').eq('id', id).single();

  if (!photo) return Response.json({ error: 'Photo not found or access denied' }, { status: 404 });

  // Check permission: superadmin/admin always; entry creator; or project owner
  const isSuperAdmin = profile.role === 'superadmin';
  const isAdminRole  = profile.role === 'admin';
  if (!isSuperAdmin && !isAdminRole && photo.entry_id) {
    const { data: entry } = await admin
      .from('diary_entries')
      .select('created_by, project_id')
      .eq('id', photo.entry_id)
      .is('deleted_at', null).single();
    if (!entry) return Response.json({ error: 'Nincs jogosultsága törölni ezt a fotót' }, { status: 403 });

    const isEntryCreator = entry.created_by === profile.id;
    let isProjectOwner = false;
    if (!isEntryCreator && entry.project_id) {
      const { data: proj } = await admin.from('projects').select('owner_id, created_by, collective_id').eq('id', entry.project_id).single();
      if (proj) {
        isProjectOwner = proj.owner_id === profile.id || proj.created_by === profile.id;
        if (!isProjectOwner && proj.collective_id) {
          const { data: mem } = await admin.from('collective_members').select('role').eq('collective_id', proj.collective_id).eq('user_id', profile.id).eq('status', 'active').maybeSingle();
          isProjectOwner = mem?.role === 'owner' || mem?.role === 'admin';
        }
      }
    }
    if (!isEntryCreator && !isProjectOwner) {
      logAudit({ userId: user.id, action: 'Diary photo delete denied', targetType: 'diary_photo', targetId: id, details: { error: 'Permission denied' } });
      return Response.json({ error: 'Nincs jogosultsága törölni ezt a fotót' }, { status: 403 });
    }
  }

  if (photo.entry_id) {
    const { data: parentEntry } = await admin.from('diary_entries').select('project_id').eq('id', photo.entry_id).maybeSingle();
    const readOnly = await checkReadOnly(admin, 'projects', parentEntry?.project_id, profile.role);
    if (readOnly) return readOnly;
  }

  // Delete from R2 (drive_file_id stores the R2 object key)
  if (photo.drive_file_id) {
    try {
      await deleteFromR2(photo.drive_file_id);
    } catch {
      // Log but don't fail — orphaned R2 objects are preferable to DB inconsistency
    }
  }

  // Delete from DB
  const { error: delErr } = await admin
    .from('diary_photos')
    .delete()
    .eq('id', id);

  if (delErr) return Response.json({ error: delErr.message }, { status: 500 });

  logAudit({ userId: user.id, action: 'Diary photo deleted', targetType: 'diary_photo', targetId: id });
  return Response.json({ success: true });
}
