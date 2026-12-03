import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';

export async function POST(request, { params }) {
  const { id: quoteId, sectionId } = await params;

  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles').select('role, display_name').eq('id', user.id).single();
  const isSuperAdmin = profile?.role === 'superadmin';

  const { data: quote } = await admin.from('quotes')
    .select('id, owner_id, created_by, collective_id, is_read_only')
    .eq('id', quoteId).is('deleted_at', null).single();
  if (!quote) return Response.json({ error: 'Not found' }, { status: 404 });

  const isOwner = quote.owner_id === user.id || quote.created_by === user.id;
  if (!isSuperAdmin && !isOwner) {
    if (!quote.collective_id) return Response.json({ error: 'Forbidden' }, { status: 403 });
    const { data: mem } = await admin.from('collective_members')
      .select('role').eq('collective_id', quote.collective_id).eq('user_id', user.id).eq('status', 'active').maybeSingle();
    if (!mem || (mem.role !== 'owner' && mem.role !== 'admin'))
      return Response.json({ error: 'Forbidden' }, { status: 403 });
  }

  if (!isSuperAdmin && quote.is_read_only)
    return Response.json({ error: 'Ez a dokumentum csak olvasható.', read_only: true }, { status: 403 });

  const statusBlocked = await checkCollectiveStatus(admin, quote.collective_id);
  if (statusBlocked) return statusBlocked;

  const body = await request.json();
  const { template_id, mode } = body;
  if (!template_id) return Response.json({ error: 'template_id kötelező' }, { status: 400 });
  if (mode !== 'replace' && mode !== 'append') return Response.json({ error: 'mode: replace|append' }, { status: 400 });

  // Fetch the template with entries
  const { data: template } = await admin.from('templates')
    .select('id, name, template_entries(id, sort_order, name, entry_type, unit, qty_rate, suggested_price_huf, pricing_product_id, pricing_product_name)')
    .eq('id', template_id).single();
  if (!template) return Response.json({ error: 'Sablon nem található' }, { status: 404 });

  if (mode === 'replace') {
    await admin.from('quote_entries').delete().eq('section_id', sectionId).eq('quote_id', quoteId);
  }

  const rows = (template.template_entries || [])
    .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
    .map(e => ({
      quote_id:              quoteId,
      section_id:            sectionId,
      user_id:               user.id,
      entry_type:            e.entry_type || 'other',
      work_description:      e.name,
      quantity:              e.qty_rate ?? 1,
      unit:                  e.unit || null,
      unit_price:            e.suggested_price_huf || null,
      amount_huf:            Math.round((e.qty_rate ?? 1) * (e.suggested_price_huf ?? 0)),
      pricing_product_id:    e.pricing_product_id   || null,
      pricing_product_name:  e.pricing_product_name || null,
    }));

  if (rows.length > 0) {
    const { error: insertErr } = await admin.from('quote_entries').insert(rows);
    if (insertErr) return Response.json({ error: insertErr.message }, { status: 500 });
  }

  logAudit({
    entityId: quote.collective_id || user.id, userId: user.id,
    userName: profile?.display_name || user.email,
    action: 'template.applied', targetType: 'quote', targetId: quoteId,
    details: { template_id, template_name: template.name, section_id: sectionId, mode, entries_inserted: rows.length },
  });

  return Response.json({ ok: true, inserted: rows.length });
}
