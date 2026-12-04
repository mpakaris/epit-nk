import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { checkSurveyAccess } from '@/lib/surveyAccess';
import { isEffectivePremium, checkPersonalLimit } from '@/lib/subscriptionLimits';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';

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
  }

  const body = await request.json();
  const collectiveId = body.collective_id !== undefined ? (body.collective_id || null) : null;

  if (!collectiveId && profile.role !== 'superadmin' && !isEffectivePremium(profile)) {
    const check = await checkPersonalLimit(admin, user.id, 'surveys', 'basic_max_surveys');
    if (!check.allowed)
      return Response.json({ error: `Bázis csomagban maximum ${check.limit} felmérés hozható létre. Váltj Prémiumra a korlátlan használathoz.`, code: 'LIMIT_REACHED', docType: 'survey', limit: check.limit }, { status: 403 });
  }

  if (collectiveId && profile.role !== 'superadmin') {
    const { data: mem } = await admin
      .from('collective_members')
      .select('role')
      .eq('user_id', user.id)
      .eq('collective_id', collectiveId)
      .eq('status', 'active')
      .maybeSingle();
    if (!mem || (mem.role !== 'owner' && mem.role !== 'admin'))
      return Response.json({ error: 'Csak a kollektíva tulajdonosa hozhat létre felmérést.' }, { status: 403 });
  }

  const statusBlocked = await checkCollectiveStatus(admin, collectiveId);
  if (statusBlocked) return statusBlocked;

  const title = body.title || `${source.title}_copy`;
  const { data: newSurvey, error: surveyErr } = await admin
    .from('surveys')
    .insert([{
      owner_id: user.id,
      collective_id: collectiveId,
      client_id: source.client_id || null,
      title,
      notes: source.notes || null,
      date: new Date().toISOString().split('T')[0],
      location: source.location || null,
      created_by: user.id,
    }])
    .select()
    .single();

  if (surveyErr) return Response.json({ error: surveyErr.message }, { status: 500 });

  const { data: sourceEntries } = await admin
    .from('survey_entries')
    .select('*')
    .eq('survey_id', sourceId)
    .order('sort_order')
    .order('created_at');

  if (sourceEntries?.length) {
    for (const entry of sourceEntries) {
      const { id: oldEntryId, survey_id, created_at, updated_at, ...entryFields } = entry;
      const { data: newEntry } = await admin
        .from('survey_entries')
        .insert([{
          ...entryFields,
          survey_id: newSurvey.id,
          created_by: user.id,
          created_by_name: profile.display_name || null,
        }])
        .select('id')
        .single();

      if (!newEntry) continue;

      const { data: sourceItems } = await admin
        .from('survey_entry_items')
        .select('*')
        .eq('entry_id', oldEntryId)
        .order('sort_order')
        .order('created_at');

      if (sourceItems?.length) {
        const itemsToInsert = sourceItems.map(({ id, entry_id, survey_id: _sid, owner_id, created_by, created_at: _ca, updated_at: _ua, ...itemFields }) => ({
          ...itemFields,
          survey_id: newSurvey.id,
          entry_id: newEntry.id,
          owner_id: user.id,
          created_by: user.id,
        }));
        await admin.from('survey_entry_items').insert(itemsToInsert);
      }
    }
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
