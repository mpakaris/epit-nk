import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';
import { holdsOthersRows, ownerOnlyResponse, closedOfferResponse } from '@/lib/docAccess';
import { mayReferEntry } from '@/lib/surveyAccess';

async function getCtx(quoteId, sectionId) {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { err: 'Unauthenticated', status: 401 };

  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles').select('id, role, display_name').eq('id', user.id).single();
  if (!profile) return { err: 'Forbidden', status: 403 };

  const { data: quote } = await admin
    .from('quotes')
    .select('id, owner_id, created_by, collective_id, shared_with, is_read_only')
    .eq('id', quoteId)
    .is('deleted_at', null)
    .single();
  if (!quote) return { err: 'Quote not found', status: 404 };

  const { data: section } = await admin
    .from('quote_sections')
    .select('id, created_by, name')
    .eq('id', sectionId)
    .eq('quote_id', quoteId)
    .single();
  if (!section) return { err: 'Section not found', status: 404 };

  const isSuperAdmin  = profile.role === 'superadmin';
  const isQuoteOwner  = quote.owner_id === user.id || quote.created_by === user.id;
  const isShared      = (quote.shared_with || []).includes(user.id);
  const isSectionOwner = section.created_by === user.id;

  let isCollectiveMember = false;
  let isKollektivOwner   = false;
  if (!isSuperAdmin && !isQuoteOwner && !isShared && quote.collective_id) {
    const { data: mem } = await admin
      .from('collective_members')
      .select('role')
      .eq('collective_id', quote.collective_id)
      .eq('user_id', user.id)
      .eq('status', 'active')
      .maybeSingle();
    isCollectiveMember = !!mem;
    isKollektivOwner   = mem?.role === 'owner';
  }

  if (!isSuperAdmin && !isQuoteOwner && !isShared && !isCollectiveMember)
    return { err: 'Forbidden', status: 403 };

  return { user, profile, admin, quote, section, isSuperAdmin, isQuoteOwner, isSectionOwner, isKollektivOwner };
}

export async function PATCH(request, { params }) {
  const { id: quoteId, sectionId } = await params;
  const ctx = await getCtx(quoteId, sectionId);
  if (ctx.err) return Response.json({ error: ctx.err }, { status: ctx.status });

  if (!ctx.isSuperAdmin && ctx.quote.is_read_only)
    return Response.json({ error: 'Ez a dokumentum csak olvasható. Prémium csomagra váltva újra szerkeszthetővé válik.', read_only: true }, { status: 403 });

  // Members can only edit their own sections; quote owner/collective owner/superadmin can edit all
  if (!ctx.isSuperAdmin && !ctx.isQuoteOwner && !ctx.isKollektivOwner && !ctx.isSectionOwner)
    return ownerOnlyResponse();

  const statusBlocked = await checkCollectiveStatus(ctx.admin, ctx.quote.collective_id);
  if (statusBlocked) return statusBlocked;

  const closed = await closedOfferResponse(ctx.admin, quoteId, ctx.profile.role);
  if (closed) return closed;

  const body = await request.json();
  const allowed = ['name', 'description', 'width_m', 'length_m', 'height_m', 'window_count', 'door_count', 'sort_order', 'start_date', 'end_date', 'survey_entry_id'];
  const update = {};
  for (const k of allowed) if (k in body) update[k] = body[k];
  if ('name' in update) { update.name = update.name?.trim(); if (!update.name) return Response.json({ error: 'Név kötelező' }, { status: 400 }); }
  for (const numField of ['width_m', 'length_m', 'height_m']) {
    if (numField in update) update[numField] = update[numField] != null && update[numField] !== '' ? Number(update[numField]) : null;
  }
  for (const intField of ['window_count', 'door_count']) {
    if (intField in update) update[intField] = update[intField] != null ? Number(update[intField]) : 0;
  }
  if ('width_m' in update || 'length_m' in update) {
    const w = update.width_m  ?? null;
    const l = update.length_m ?? null;
    update.size_m2 = w > 0 && l > 0 ? w * l : null;
  }

  if (!ctx.isSuperAdmin && !await mayReferEntry(ctx.admin, update.survey_entry_id, ctx.user.id))
    return Response.json({ error: 'Not found' }, { status: 404 });

  const { data, error } = await ctx.admin.from('quote_sections').update(update).eq('id', sectionId).eq('quote_id', quoteId).select().single();
  if (error) return Response.json({ error: error.message }, { status: 400 });
  return Response.json({ section: data });
}

export async function DELETE(request, { params }) {
  const { id: quoteId, sectionId } = await params;
  const ctx = await getCtx(quoteId, sectionId);
  if (ctx.err) return Response.json({ error: ctx.err }, { status: ctx.status });

  if (!ctx.isSuperAdmin && ctx.quote.is_read_only)
    return Response.json({ error: 'Ez a dokumentum csak olvasható. Prémium csomagra váltva újra szerkeszthetővé válik.', read_only: true }, { status: 403 });

  // Members can only delete their own sections; quote owner/collective owner/superadmin can delete all
  if (!ctx.isSuperAdmin && !ctx.isQuoteOwner && !ctx.isKollektivOwner && !ctx.isSectionOwner)
    return ownerOnlyResponse();
  if (!ctx.isSuperAdmin && !ctx.isQuoteOwner && !ctx.isKollektivOwner && await holdsOthersRows(ctx.admin, ctx.user.id, sectionId, [
    ['quote_entries', 'section_id', 'user_id'], ['quote_drawings', 'section_id', 'created_by'], ['media_items', 'owner_id', 'created_by'],
  ])) return ownerOnlyResponse();

  // Section deletion is allowed even in frozen collectives — skip collective status check here.

  const closedDel = await closedOfferResponse(ctx.admin, quoteId, ctx.profile.role);
  if (closedDel) return closedDel;

  const sectionName = ctx.section.name;
  const { count: entryCount } = await ctx.admin.from('quote_entries').select('id', { count: 'exact', head: true }).eq('section_id', sectionId);
  await ctx.admin.from('quote_entries').update({ section_id: null }).eq('section_id', sectionId);
  const { error } = await ctx.admin.from('quote_sections').delete().eq('id', sectionId).eq('quote_id', quoteId);
  if (error) return Response.json({ error: error.message }, { status: 400 });

  logAudit({
    entityId: ctx.quote?.collective_id || ctx.user.id, userId: ctx.user.id,
    userName: ctx.profile?.display_name || ctx.user.email,
    action: 'section.deleted', targetType: 'quote', targetId: quoteId,
    details: { name: sectionName, entry_count: entryCount ?? 0 },
  });

  return Response.json({ success: true });
}
