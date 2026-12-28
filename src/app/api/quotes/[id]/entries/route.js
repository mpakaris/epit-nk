import { amountError, quantityError, wholeForints } from '@/lib/documentInput';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';
import { checkItemLimit } from '@/lib/subscriptionLimits';
import { rowBelongs, closedOfferResponse, isDocOwner } from '@/lib/docAccess';
import { stepsColumn } from '@/lib/itemSteps';

export async function POST(request, { params }) {
  const { id: quoteId } = await params;

  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const admin = createAdminClient();
  const { data: quote } = await admin.from('quotes').select('id, owner_id, created_by, collective_id, is_read_only').eq('id', quoteId).is('deleted_at', null).single();
  if (!quote) return Response.json({ error: 'Not found' }, { status: 404 });

  const isOwner = isDocOwner(quote, user.id);
  const { data: profile } = await admin.from('profiles').select('role').eq('id', user.id).single();
  const isSuperAdmin = profile?.role === 'superadmin';

  if (!isOwner && !isSuperAdmin) {
    if (!quote.collective_id) return Response.json({ error: 'Forbidden' }, { status: 403 });
    const { data: mem } = await admin.from('collective_members').select('role').eq('collective_id', quote.collective_id).eq('user_id', user.id).eq('status', 'active').maybeSingle();
    if (!mem) return Response.json({ error: 'Forbidden' }, { status: 403 });
  }

  if (!isSuperAdmin && quote.is_read_only)
    return Response.json({ error: 'Ez a dokumentum csak olvasható. Prémium csomagra váltva újra szerkeszthetővé válik.', read_only: true }, { status: 403 });

  const statusBlocked = await checkCollectiveStatus(admin, quote.collective_id);
  if (statusBlocked) return statusBlocked;

  const closed = await closedOfferResponse(admin, quoteId, profile?.role);
  if (closed) return closed;

  const body = await request.json();

  const badAmount = amountError(body.amount_huf) || quantityError(body.quantity);
  if (badAmount) return Response.json({ error: badAmount }, { status: 400 });

  if (!await rowBelongs(admin, 'quote_sections', body.section_id, 'quote_id', quoteId))
    return Response.json({ error: 'Not found' }, { status: 404 });

  if (typeof body.work_description !== 'string') return Response.json({ error: 'A tétel leírása kötelező.' }, { status: 400 });

  if (body.section_id) {
    const itemCheck = await checkItemLimit(admin, body.section_id, 'quote_entries', 'section_id');
    if (!itemCheck.allowed)
      return Response.json({ error: `Szekciónként maximum ${itemCheck.limit} tétel adható hozzá.` }, { status: 403 });
  }

  const { data: author } = await admin.from('profiles').select('display_name').eq('id', user.id).single();

  const { data, error } = await admin.from('quote_entries').insert([{
    quote_id:         quoteId,
    user_id:          user.id,
    entry_type:       body.entry_type       || 'other',
    work_description: body.work_description,
    quantity:         body.quantity         != null ? Number(body.quantity)   : null,
    unit:             body.unit             || null,
    unit_price:       wholeForints(body.unit_price),
    amount_huf:       wholeForints(body.amount_huf),
    notes:            body.notes            || '',
    ...stepsColumn(body.steps),
    section_id:            body.section_id            || null,
    created_by_name:       author?.display_name || null,
    pricing_product_id:         body.pricing_product_id         || null,
    pricing_product_name:       body.pricing_product_name       || null,
    pricing_product_image_url:  body.pricing_product_image_url  || null,
    pricing_product_url:        body.pricing_product_url        || null,
  }]).select().single();

  if (error) return Response.json({ error: error.message }, { status: 500 });

  logAudit({
    entityId: quote.collective_id || user.id, userId: user.id,
    userName: author?.display_name || user.email,
    action: 'entry.added', targetType: 'quote', targetId: quoteId,
    details: { work_description: data.work_description, amount_huf: data.amount_huf, entry_type: data.entry_type },
  });

  return Response.json({ entry: data }, { status: 201 });
}
