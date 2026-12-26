import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { checkSurveyAccess } from '@/lib/surveyAccess';
import { logAudit } from '@/lib/audit';
import { checkGate } from '@/lib/checkGate';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';

async function getCtx(surveyId) {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { err: 'Unauthenticated', status: 401 };
  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles').select('id, role, display_name, is_subscription_premium, subscription_tier, trial_ends_at').eq('id', user.id).single();
  if (!profile) return { err: 'Forbidden', status: 403 };
  const { data: survey } = await admin.from('surveys').select('owner_id, collective_id, shared_with, created_by, is_read_only').eq('id', surveyId).is('deleted_at', null).single();
  if (!survey) return { err: 'Not found', status: 404 };

  if (profile.role !== 'superadmin') {
    const access = await checkSurveyAccess(admin, survey, user.id, surveyId);
    if (!access.allowed) return { err: 'Forbidden', status: 403 };
  }
  return { user, profile, admin, survey };
}

export async function GET(request, { params }) {
  const { id: surveyId } = await params;
  const ctx = await getCtx(surveyId);
  if (ctx.err) return Response.json({ error: ctx.err }, { status: ctx.status });

  const { data: items, error } = await ctx.admin.from('survey_entry_items')
    .select('*')
    .eq('survey_id', surveyId)
    .order('sort_order')
    .order('created_at');
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ items });
}

export async function POST(request, { params }) {
  const { id: surveyId } = await params;
  const ctx = await getCtx(surveyId);
  if (ctx.err) return Response.json({ error: ctx.err }, { status: ctx.status });

  if (ctx.profile.role !== 'superadmin' && ctx.survey.is_read_only)
    return Response.json({ error: 'Ez a dokumentum csak olvasható. Prémium csomagra váltva újra szerkeszthetővé válik.', read_only: true }, { status: 403 });

  const frozen = await checkCollectiveStatus(ctx.admin, ctx.survey.collective_id);
  if (frozen) return frozen;

  const body = await request.json();
  const { entry_id, description, quantity, unit, notes, entry_type = 'material', source = 'manual', is_confirmed = true, catalogue_item_id, sort_order = 0, from_template = false, suggested_unit_price_huf = null, suggested_price_huf = null } = body;

  if (from_template) {
    const gate = checkGate(ctx.profile, 'templates_manual');
    if (!gate.allowed)
      return Response.json({ error: gate.error, upgrade_required: gate.upgradeTarget }, { status: 403 });
  }

  if (!entry_id) return Response.json({ error: 'entry_id kötelező' }, { status: 400 });
  if (!description?.trim()) return Response.json({ error: 'A tétel leírása kötelező' }, { status: 400 });

  const { data: entryCheck } = await ctx.admin.from('survey_entries').select('id').eq('id', entry_id).eq('survey_id', surveyId).maybeSingle();
  if (!entryCheck) return Response.json({ error: 'Helyiség nem található' }, { status: 404 });

  const { data: item, error } = await ctx.admin.from('survey_entry_items').insert([{
    survey_id: surveyId,
    entry_id,
    owner_id: ctx.user.id,
    created_by: ctx.user.id,
    description: description.trim(),
    quantity: quantity != null ? Number(quantity) : null,
    unit: unit?.trim() || null,
    notes: notes?.trim() || null,
    entry_type: ['material', 'labour', 'equipment', 'transport', 'other'].includes(entry_type) ? entry_type : 'material',
    source,
    is_confirmed,
    catalogue_item_id:        catalogue_item_id || null,
    sort_order,
    suggested_unit_price_huf: suggested_unit_price_huf != null ? Number(suggested_unit_price_huf) : null,
    suggested_price_huf:      suggested_price_huf != null ? Number(suggested_price_huf) : null,
  }]).select().single();

  if (error) {
    logAudit({ entityId: ctx.survey?.collective_id || ctx.user.id, userId: ctx.user.id, userName: ctx.profile.display_name || '', action: 'Survey item creation failed', targetType: 'survey_item', details: { error: error.message, survey_id: surveyId } });
    return Response.json({ error: error.message }, { status: 500 });
  }
  logAudit({ entityId: ctx.survey?.collective_id || ctx.user.id, userId: ctx.user.id, userName: ctx.profile.display_name || '', action: 'Survey item created', targetType: 'survey_item', targetId: item.id, targetName: item.description });
  return Response.json({ item }, { status: 201 });
}
