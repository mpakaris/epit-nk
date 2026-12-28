import { readOnlyResponse } from '@/lib/readOnlyGuard';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { checkSurveyAccess } from '@/lib/surveyAccess';
import { documentCreateBlock } from '@/lib/checkGate';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';
import { ownerOnlyResponse } from '@/lib/docAccess';
import { copySurveyContent, COPIED_SURVEY_FIELDS } from '@/lib/surveyCopy';

export async function POST(request, { params }) {
  const { id: sourceId } = await params;

  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const admin = createAdminClient();
  const { data: profile } = await admin
    .from('profiles')
    .select('id, role, display_name, is_subscription_premium, subscription_tier, trial_ends_at')
    .eq('id', user.id)
    .single();
  if (!profile) return Response.json({ error: 'Forbidden' }, { status: 403 });

  const { data: source } = await admin
    .from('surveys')
    .select('*')
    .eq('id', sourceId)
    .is('deleted_at', null)
    .single();
  if (!source) return Response.json({ error: 'Forrás felmérés nem található' }, { status: 404 });

  if (profile.role !== 'superadmin') {
    const access = await checkSurveyAccess(admin, source, user.id, sourceId);
    if (!access.allowed) return Response.json({ error: 'Forbidden' }, { status: 403 });
    // Copying a collective survey takes its content out of the collective's hands
    if (source.collective_id && !access.isOwner && access.memberRole !== 'owner') return ownerOnlyResponse();
  }

  // A copy of a locked document would be an editable one
  const readOnly = readOnlyResponse(source, profile.role);
  if (readOnly) return readOnly;

  const body = await request.json();
  const collectiveId = body.collective_id !== undefined ? (body.collective_id || null) : null;

  const createBlocked = documentCreateBlock(profile, 'survey', !!collectiveId);
  if (createBlocked) return createBlocked;

  if (collectiveId && profile.role !== 'superadmin') {
    const { data: mem } = await admin
      .from('collective_members')
      .select('role')
      .eq('user_id', user.id)
      .eq('collective_id', collectiveId)
      .eq('status', 'active')
      .maybeSingle();
    if (!mem || (mem.role !== 'owner'))
      return ownerOnlyResponse();
  }

  const statusBlocked = await checkCollectiveStatus(admin, collectiveId);
  if (statusBlocked) return statusBlocked;

  const title = body.title || `${source.title}_copy`;
  const { data: newSurvey, error: surveyErr } = await admin
    .from('surveys')
    .insert([{
      owner_id: user.id,
      collective_id: collectiveId,
      ...Object.fromEntries(COPIED_SURVEY_FIELDS.map(f => [f, source[f] ?? null])),
      client_id: source.client_id || null,
      title,
      date: new Date().toISOString().split('T')[0],
      created_by: user.id,
    }])
    .select()
    .single();

  if (surveyErr) return Response.json({ error: surveyErr.message }, { status: 500 });

  try {
    await copySurveyContent(admin, { sourceId, survey: newSurvey, userId: user.id, userName: profile.display_name || null });
  } catch (err) {
    // No half copies: take the new survey out again and say so
    await admin.from('surveys').update({ deleted_at: new Date().toISOString(), deleted_by: user.id }).eq('id', newSurvey.id);
    logAudit({ entityId: collectiveId || user.id, userId: user.id, userName: profile.display_name || user.email, action: 'Felmérés duplikálása sikertelen', targetType: 'survey', targetId: sourceId, details: { error: err.message } });
    return Response.json({ error: 'A másolás nem sikerült. Kérjük, próbálja újra.' }, { status: 500 });
  }

  logAudit({
    entityId:   collectiveId || user.id,
    userId:     user.id,
    userName:   profile.display_name || user.email,
    action:     'Felmérés duplikálva',
    targetType: 'survey',
    targetId:   newSurvey.id,
    targetName:  newSurvey.title,
    details:    { source_survey_id: sourceId, source_title: source.title },
  });

  return Response.json({ survey: newSurvey }, { status: 201 });
}
