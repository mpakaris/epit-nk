import { amountError, quantityError, wholeForints } from '@/lib/documentInput';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';
import { isActiveMember, ownerOnlyResponse, rowBelongs, closedOfferResponse, isDocOwner } from '@/lib/docAccess';
import { cleanSteps } from '@/lib/itemSteps';

async function getCtx(quoteId, entryId) {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { err: 'Unauthenticated', status: 401 };

  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles').select('role').eq('id', user.id).single();
  const { data: entry } = await admin.from('quote_entries').select('*').eq('id', entryId).eq('quote_id', quoteId).maybeSingle();
  if (!entry) return { err: 'Not found', status: 404 };

  const isSuperAdmin = profile?.role === 'superadmin';
  const isOwn = entry.user_id === user.id;

  // Always fetch quote so we have collective_id for status check
  const { data: quote } = await admin.from('quotes').select('collective_id, owner_id, created_by, is_read_only').eq('id', quoteId).is('deleted_at', null).single();
  if (!quote) return { err: 'Not found', status: 404 };
  const collectiveId = quote.collective_id || null;
  const isReadOnly   = !!quote?.is_read_only;

  if (isSuperAdmin || (isOwn && (!collectiveId || await isActiveMember(admin, collectiveId, user.id)))) return { user, admin, entry, isSuperAdmin, collectiveId, isReadOnly };

  // Quote owner or collective owner can also modify
  const isQuoteOwner = isDocOwner(quote, user.id);
  if (isQuoteOwner) return { user, admin, entry, isSuperAdmin, collectiveId, isReadOnly };

  if (collectiveId) {
    const { data: mem } = await admin.from('collective_members')
      .select('role').eq('collective_id', collectiveId).eq('user_id', user.id).eq('status', 'active').maybeSingle();
    if (mem?.role === 'owner') return { user, admin, entry, isSuperAdmin, collectiveId, isReadOnly };
  }

  return { err: 'Forbidden', status: 403, ownerOnly: !!collectiveId && await isActiveMember(admin, collectiveId, user.id) };
}

export async function PATCH(request, { params }) {
  const { id: quoteId, entryId } = await params;
  const ctx = await getCtx(quoteId, entryId);
  if (ctx.ownerOnly) return ownerOnlyResponse();
  if (ctx.err) return Response.json({ error: ctx.err }, { status: ctx.status });

  if (!ctx.isSuperAdmin && ctx.isReadOnly)
    return Response.json({ error: 'Ez a dokumentum csak olvasható. Prémium csomagra váltva újra szerkeszthetővé válik.', read_only: true }, { status: 403 });

  const statusBlocked = await checkCollectiveStatus(ctx.admin, ctx.collectiveId);
  if (statusBlocked) return statusBlocked;

  const closed = await closedOfferResponse(ctx.admin, quoteId, ctx.isSuperAdmin ? 'superadmin' : null);
  if (closed) return closed;

  const fields = await request.json();
  const allowed = ['work_description', 'quantity', 'unit', 'unit_price', 'amount_huf', 'notes', 'entry_type', 'section_id', 'pricing_product_id', 'pricing_product_name', 'pricing_product_image_url', 'pricing_product_url'];
  const update = {};
  for (const k of allowed) if (k in fields) update[k] = fields[k];
  const badAmount = ('amount_huf' in update ? amountError(update.amount_huf) : null) || quantityError(update.quantity);
  if (update.quantity === '') update.quantity = null;
  if (badAmount) return Response.json({ error: badAmount }, { status: 400 });
  for (const k of ['amount_huf', 'unit_price']) if (k in update) update[k] = wholeForints(update[k]);
  if ('steps' in fields) update.steps = cleanSteps(fields.steps);

  if (!await rowBelongs(ctx.admin, 'quote_sections', update.section_id, 'quote_id', quoteId))
    return Response.json({ error: 'Not found' }, { status: 404 });

  const { data, error } = await ctx.admin.from('quote_entries').update(update).eq('id', entryId).select().single();
  if (error) return Response.json({ error: error.message }, { status: 400 });

  const { data: prof } = await ctx.admin.from('profiles').select('display_name').eq('id', ctx.user.id).single();
  logAudit({
    entityId: ctx.collectiveId || ctx.user.id, userId: ctx.user.id,
    userName: prof?.display_name || ctx.user.email,
    action: 'entry.edited', targetType: 'quote', targetId: quoteId,
    details: { work_description: data.work_description, amount_huf: data.amount_huf },
  });

  return Response.json({ entry: data });
}

export async function DELETE(request, { params }) {
  const { id: quoteId, entryId } = await params;
  const ctx = await getCtx(quoteId, entryId);
  if (ctx.ownerOnly) return ownerOnlyResponse();
  if (ctx.err) return Response.json({ error: ctx.err }, { status: ctx.status });

  if (!ctx.isSuperAdmin && ctx.isReadOnly)
    return Response.json({ error: 'Ez a dokumentum csak olvasható. Prémium csomagra váltva újra szerkeszthetővé válik.', read_only: true }, { status: 403 });

  const statusBlockedDel = await checkCollectiveStatus(ctx.admin, ctx.collectiveId);
  if (statusBlockedDel) return statusBlockedDel;

  const closedDel = await closedOfferResponse(ctx.admin, quoteId, ctx.isSuperAdmin ? 'superadmin' : null);
  if (closedDel) return closedDel;

  const entryName = ctx.entry.work_description;
  const entryAmt  = ctx.entry.amount_huf;
  const { error } = await ctx.admin.from('quote_entries').delete().eq('id', entryId);
  if (error) return Response.json({ error: error.message }, { status: 400 });

  const { data: prof } = await ctx.admin.from('profiles').select('display_name').eq('id', ctx.user.id).single();
  logAudit({
    entityId: ctx.collectiveId || ctx.user.id, userId: ctx.user.id,
    userName: prof?.display_name || ctx.user.email,
    action: 'entry.deleted', targetType: 'quote', targetId: quoteId,
    details: { work_description: entryName, amount_huf: entryAmt },
  });

  return Response.json({ success: true });
}
