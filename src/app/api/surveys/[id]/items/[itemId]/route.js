import { quantityError } from '@/lib/documentInput';
import { CONTENT_FIELDS, patchOf, sameProposal } from '@/lib/itemProposal';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { checkSurveyAccess } from '@/lib/surveyAccess';
import { logAudit } from '@/lib/audit';
import { ownerOnlyResponse } from '@/lib/docAccess';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';
import { cleanSteps } from '@/lib/itemSteps';

async function getCtx(surveyId) {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { err: 'Unauthenticated', status: 401 };
  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles').select('id, role, display_name').eq('id', user.id).single();
  if (!profile) return { err: 'Forbidden', status: 403 };
  const { data: survey } = await admin.from('surveys').select('owner_id, collective_id, shared_with, created_by, is_read_only').eq('id', surveyId).is('deleted_at', null).single();
  if (!survey) return { err: 'Not found', status: 404 };

  const isSuperAdmin = profile.role === 'superadmin';
  let memberRole = null;

  if (!isSuperAdmin) {
    const access = await checkSurveyAccess(admin, survey, user.id, surveyId);
    if (!access.allowed) return { err: 'Forbidden', status: 403 };
    memberRole = access.isOwner ? 'owner' : (access.memberRole || null);
  } else {
    memberRole = 'owner';
  }

  const isKollektivOwner = memberRole === 'owner';
  return { user, profile, admin, survey, isSuperAdmin, isKollektivOwner };
}

export async function PUT(request, { params }) {
  const { id: surveyId, itemId } = await params;
  const ctx = await getCtx(surveyId);
  if (ctx.err) return Response.json({ error: ctx.err }, { status: ctx.status });

  if (!ctx.isSuperAdmin && ctx.survey.is_read_only)
    return Response.json({ error: 'Ez a dokumentum csak olvasható. Prémium csomagra váltva újra szerkeszthetővé válik.', read_only: true }, { status: 403 });

  const { data: existing } = await ctx.admin.from('survey_entry_items')
    .select('created_by, proposed_change').eq('id', itemId).eq('survey_id', surveyId).maybeSingle();
  if (!existing) return Response.json({ error: 'Tétel nem található' }, { status: 404 });

  const canEdit = ctx.isSuperAdmin || ctx.isKollektivOwner || existing.created_by === ctx.user.id;
  if (!canEdit) {
    logAudit({ entityId: ctx.survey?.collective_id || ctx.user.id, userId: ctx.user.id, userName: ctx.profile.display_name || '', action: 'Survey item update denied', targetType: 'survey_item', targetId: itemId, details: { error: 'Permission denied', surveyId } });
    return ownerOnlyResponse();
  }

  const frozen = await checkCollectiveStatus(ctx.admin, ctx.survey?.collective_id);
  if (frozen) return frozen;

  let body = await request.json();
  if (body.proposal) {
    // The server applies what it stored, and only if it is still what the user saw
    if (!existing.proposed_change || !sameProposal(existing.proposed_change, body.expected))
      return Response.json({ error: 'A javaslat időközben megváltozott. Frissítse az oldalt.' }, { status: 409 });
    const accepted = body.proposal === 'accept';
    if (accepted && existing.proposed_change.action === 'remove') {
      const { error } = await ctx.admin.from('survey_entry_items').delete().eq('id', itemId).eq('survey_id', surveyId);
      if (error) return Response.json({ error: error.message }, { status: 400 });
      logAudit({ entityId: ctx.survey?.collective_id || ctx.user.id, userId: ctx.user.id, userName: ctx.profile.display_name || '', action: 'Survey item deleted', targetType: 'survey_item', targetId: itemId, details: { proposal: 'accept' } });
      return Response.json({ removed: true });
    }
    body = { ...(accepted ? patchOf(existing.proposed_change) : {}), proposed_change: null };
  } else {
    delete body.proposed_change; // only the AI route writes proposals
    if (CONTENT_FIELDS.some(k => k in body)) body.proposed_change = null;
  }
  const allowed = ['description', 'quantity', 'unit', 'notes', 'entry_type', 'is_confirmed', 'sort_order',
    'suggested_unit_price_huf', 'suggested_price_huf', 'is_price_estimated',
    'pricing_product_id', 'pricing_product_name', 'pricing_product_url', 'pricing_product_image_url', 'proposed_change'];
  const update = {};
  for (const k of allowed) if (k in body) update[k] = body[k];
  if ('description' in update) {
    update.description = update.description?.trim();
    if (!update.description) return Response.json({ error: 'A tétel leírása nem lehet üres' }, { status: 400 });
  }
  if ('steps' in body) update.steps = cleanSteps(body.steps);
  const badQuantity = quantityError(update.quantity);
  if (badQuantity) return Response.json({ error: badQuantity }, { status: 400 });
  if ('quantity' in update) update.quantity = update.quantity == null || update.quantity === '' ? null : Number(update.quantity);

  const { data: item, error } = await ctx.admin.from('survey_entry_items')
    .update(update).eq('id', itemId).eq('survey_id', surveyId).select().single();
  if (error) return Response.json({ error: error.message }, { status: 400 });
  logAudit({ entityId: ctx.survey?.collective_id || ctx.user.id, userId: ctx.user.id, userName: ctx.profile.display_name || '', action: 'Survey item updated', targetType: 'survey_item', targetId: itemId, targetName: item.description });
  return Response.json({ item });
}

export async function DELETE(request, { params }) {
  const { id: surveyId, itemId } = await params;
  const ctx = await getCtx(surveyId);
  if (ctx.err) return Response.json({ error: ctx.err }, { status: ctx.status });

  if (!ctx.isSuperAdmin && ctx.survey.is_read_only)
    return Response.json({ error: 'Ez a dokumentum csak olvasható. Prémium csomagra váltva újra szerkeszthetővé válik.', read_only: true }, { status: 403 });

  const { data: existing } = await ctx.admin.from('survey_entry_items')
    .select('created_by').eq('id', itemId).eq('survey_id', surveyId).maybeSingle();
  if (!existing) return Response.json({ error: 'Tétel nem található' }, { status: 404 });

  const canDelete = ctx.isSuperAdmin || ctx.isKollektivOwner || existing.created_by === ctx.user.id;
  if (!canDelete) {
    logAudit({ entityId: ctx.survey?.collective_id || ctx.user.id, userId: ctx.user.id, userName: ctx.profile.display_name || '', action: 'Survey item delete denied', targetType: 'survey_item', targetId: itemId, details: { error: 'Permission denied', surveyId } });
    return ownerOnlyResponse();
  }

  const frozenDel = await checkCollectiveStatus(ctx.admin, ctx.survey?.collective_id);
  if (frozenDel) return frozenDel;

  const { error } = await ctx.admin.from('survey_entry_items')
    .delete().eq('id', itemId).eq('survey_id', surveyId);
  if (error) return Response.json({ error: error.message }, { status: 400 });
  logAudit({ entityId: ctx.survey?.collective_id || ctx.user.id, userId: ctx.user.id, userName: ctx.profile.display_name || '', action: 'Survey item deleted', targetType: 'survey_item', targetId: itemId });
  return Response.json({ success: true });
}
