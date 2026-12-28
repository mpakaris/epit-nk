import { deleteFileIfUnused } from '@/lib/mediaUsage';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { checkSurveyAccess } from '@/lib/surveyAccess';
import { logAudit } from '@/lib/audit';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';
import { readOnlyResponse } from '@/lib/readOnlyGuard';
import { holdsOthersRows, ownerOnlyResponse, isDocOwner } from '@/lib/docAccess';

async function getCtx(surveyId) {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { err: 'Unauthenticated', status: 401 };
  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles').select('id, role, display_name').eq('id', user.id).single();
  if (!profile) return { err: 'Forbidden', status: 403 };
  const { data: survey } = await admin.from('surveys').select('owner_id, collective_id, shared_with, created_by, is_read_only').eq('id', surveyId).is('deleted_at', null).single();
  if (!survey) return { err: 'Not found', status: 404 };

  const isSuperAdmin   = profile.role === 'superadmin';
  const isSurveyOwner  = isDocOwner(survey, user.id);
  let memberRole = null;

  if (!isSuperAdmin) {
    const access = await checkSurveyAccess(admin, survey, user.id, surveyId);
    if (!access.allowed) return { err: 'Forbidden', status: 403 };
    memberRole = access.isOwner ? 'owner' : (access.memberRole || null);
  }

  const isKollektivOwner = memberRole === 'owner';
  return { user, profile, admin, survey, isSurveyOwner, isKollektivOwner, isSuperAdmin, collectiveId: survey.collective_id || null };
}

export async function PATCH(request, { params }) {
  const { id: surveyId, entryId } = await params;
  const ctx = await getCtx(surveyId);
  if (ctx.err) return Response.json({ error: ctx.err }, { status: ctx.status });

  if (!ctx.isSuperAdmin && ctx.survey.is_read_only)
    return Response.json({ error: 'Ez a dokumentum csak olvasható. Prémium csomagra váltva újra szerkeszthetővé válik.', read_only: true }, { status: 403 });

  // Load entry to check ownership
  const { data: entry } = await ctx.admin.from('survey_entries').select('created_by').eq('id', entryId).eq('survey_id', surveyId).single();
  if (!entry) return Response.json({ error: 'Not found' }, { status: 404 });

  const canEdit = ctx.isSuperAdmin || ctx.isKollektivOwner || entry.created_by === ctx.user.id;
  if (!canEdit) {
    logAudit({ entityId: ctx.user.id, userId: ctx.user.id, userName: ctx.profile.display_name || '', action: 'Survey entry update denied', targetType: 'survey_entry', targetId: entryId, details: { error: 'Permission denied', entryId, surveyId } });
    return ownerOnlyResponse();
  }

  const statusBlocked = await checkCollectiveStatus(ctx.admin, ctx.collectiveId);
  if (statusBlocked) return statusBlocked;

  const fields = await request.json();
  const allowed = ['name', 'description', 'width_m', 'length_m', 'height_m', 'size_m2', 'window_count', 'door_count', 'sort_order', 'voice_notes'];
  const update = {};
  for (const k of allowed) if (k in fields) update[k] = fields[k];
  if (update.name !== undefined) update.name = update.name?.trim();
  if ('name' in update && !update.name) return Response.json({ error: 'A hely neve kötelező' }, { status: 400 });
  for (const f of ['width_m', 'length_m', 'height_m', 'size_m2']) {
    if (f in update) update[f] = update[f] != null && update[f] !== '' ? Number(update[f]) : null;
  }
  if ('width_m' in update || 'length_m' in update) {
    const w = update.width_m  ?? null;
    const l = update.length_m ?? null;
    // Recompute size_m2 from explicit w×l; direct size_m2 write is preserved when only size_m2 is sent
    if (w > 0 && l > 0) update.size_m2 = w * l;
  }

  const { data, error } = await ctx.admin.from('survey_entries').update(update).eq('id', entryId).eq('survey_id', surveyId).select().single();
  if (error) return Response.json({ error: error.message }, { status: 400 });
  logAudit({ entityId: ctx.user.id, userId: ctx.user.id, userName: ctx.profile.display_name || '', action: 'Survey entry updated', targetType: 'survey_entry', targetId: entryId, targetName: data.name });
  return Response.json({ entry: data });
}

export async function DELETE(request, { params }) {
  const { id: surveyId, entryId } = await params;
  const ctx = await getCtx(surveyId);
  if (ctx.err) return Response.json({ error: ctx.err }, { status: ctx.status });

  // Load entry to check ownership
  const { data: entry } = await ctx.admin.from('survey_entries').select('created_by').eq('id', entryId).eq('survey_id', surveyId).single();
  if (!entry) return Response.json({ error: 'Not found' }, { status: 404 });

  const canDelete = ctx.isSuperAdmin || ctx.isKollektivOwner || entry.created_by === ctx.user.id;
  if (!canDelete) {
    logAudit({ entityId: ctx.user.id, userId: ctx.user.id, userName: ctx.profile.display_name || '', action: 'Survey entry delete denied', targetType: 'survey_entry', targetId: entryId, details: { error: 'Permission denied', entryId, surveyId } });
    return ownerOnlyResponse();
  }
  if (!ctx.isSuperAdmin && !ctx.isKollektivOwner && await holdsOthersRows(ctx.admin, ctx.user.id, entryId, [
    ['survey_entry_items', 'entry_id', 'created_by'], ['survey_media', 'entry_id', 'uploaded_by'], ['survey_drawings', 'entry_id', 'created_by'],
  ])) return ownerOnlyResponse();

  const readOnly = readOnlyResponse(ctx.survey, ctx.profile.role);
  if (readOnly) return readOnly;

  // Section deletion is allowed even in frozen collectives — skip collective status check here.

  const { data: media } = await ctx.admin.from('survey_media').select('id, drive_file_id').eq('entry_id', entryId);
  if (media?.length) {
    await ctx.admin.from('survey_media').delete().eq('entry_id', entryId);
    await Promise.allSettled(media.map(m => deleteFileIfUnused(ctx.admin, m.drive_file_id)));
  }

  await ctx.admin.from('survey_drawings').delete().eq('entry_id', entryId);

  const { error } = await ctx.admin.from('survey_entries').delete().eq('id', entryId).eq('survey_id', surveyId);
  if (error) return Response.json({ error: error.message }, { status: 400 });
  logAudit({ entityId: ctx.user.id, userId: ctx.user.id, userName: ctx.profile.display_name || '', action: 'Survey entry deleted', targetType: 'survey_entry', targetId: entryId });
  return Response.json({ success: true });
}
