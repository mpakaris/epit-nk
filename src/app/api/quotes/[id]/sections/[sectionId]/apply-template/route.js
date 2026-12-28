import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';
import { isPendingSuggestion } from '@/lib/templateAccess';
import { workOnly } from '@/lib/labourPrompt';
import { checkGate } from '@/lib/checkGate';
import { isActiveMember, closedOfferResponse, isDocOwner } from '@/lib/docAccess';

function calcQty(entry, sec) {
  const w = parseFloat(sec.width_m)  || 0;
  const l = parseFloat(sec.length_m) || 0;
  const h = parseFloat(sec.height_m) || 0;
  const wins  = (sec.window_count || 0) * 1.5;
  const doors = (sec.door_count   || 0) * 2.0;
  const hasDims = w > 0 && l > 0;

  switch (entry.qty_formula) {
    case 'area':
      return hasDims ? Math.round(w * l * 100) / 100 : (entry.qty_rate ?? 1);
    case 'perimeter':
      return hasDims ? Math.round(2 * (w + l) * 100) / 100 : (entry.qty_rate ?? 1);
    case 'wall_area':
      return (hasDims && h > 0)
        ? Math.max(0, Math.round((2 * (w + l) * h - wins - doors) * 100) / 100)
        : (entry.qty_rate ?? 1);
    default: // 'fixed' or null
      return entry.qty_rate ?? 1;
  }
}

export async function POST(request, { params }) {
  const { id: quoteId, sectionId } = await params;

  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles').select('role, display_name, is_subscription_premium, subscription_tier, trial_ends_at').eq('id', user.id).single();
  const isSuperAdmin = profile?.role === 'superadmin';

  const { data: quote } = await admin.from('quotes')
    .select('id, owner_id, created_by, collective_id, is_read_only')
    .eq('id', quoteId).is('deleted_at', null).single();
  if (!quote) return Response.json({ error: 'Not found' }, { status: 404 });

  const isOwner = isDocOwner(quote, user.id);
  if (!isSuperAdmin && !isOwner) {
    if (!quote.collective_id) return Response.json({ error: 'Forbidden' }, { status: 403 });
    const { data: mem } = await admin.from('collective_members')
      .select('role').eq('collective_id', quote.collective_id).eq('user_id', user.id).eq('status', 'active').maybeSingle();
    if (!mem || (mem.role !== 'owner'))
      return Response.json({ error: 'Forbidden' }, { status: 403 });
  }

  if (!isSuperAdmin && quote.is_read_only)
    return Response.json({ error: 'Ez a dokumentum csak olvasható.', read_only: true }, { status: 403 });

  const statusBlocked = await checkCollectiveStatus(admin, quote.collective_id);
  if (statusBlocked) return statusBlocked;

  const closed = await closedOfferResponse(admin, quoteId, profile?.role);
  if (closed) return closed;

  const body = await request.json();
  const { template_id, mode } = body;
  if (!template_id) return Response.json({ error: 'template_id kötelező' }, { status: 400 });
  if (mode !== 'replace' && mode !== 'append') return Response.json({ error: 'mode: replace|append' }, { status: 400 });

  // Fetch template entries (include qty_formula for dimension cross-reference)
  const { data: template } = await admin.from('templates')
    .select('id, name, owner_id, collective_id, is_platform, source, trade, template_entries(id, sort_order, name, entry_type, unit, qty_formula, qty_rate, suggested_price_huf, pricing_product_id, pricing_product_name)')
    .eq('id', template_id).single();
  const usable = !!template && (isSuperAdmin || template.is_platform || template.owner_id === user.id
    || (!!template.collective_id && await isActiveMember(admin, template.collective_id, user.id)));
  if (!usable) return Response.json({ error: 'Sablon nem található' }, { status: 404 });

  // Default templates are open to every tier; own ones need Basic. Before anything is replaced.
  const templateGate = checkGate(profile, template.is_platform ? 'templates_default' : 'templates_manual');
  if (!templateGate.allowed)
    return Response.json({ error: templateGate.error, upgrade_required: templateGate.upgradeTarget }, { status: 403 });
  if (!template.is_platform && isPendingSuggestion(template))
    return Response.json({ error: 'Előbb hagyd jóvá ezt a sablonjavaslatot.' }, { status: 403 });

  // Fetch section dimensions for quantity cross-reference
  const { data: section } = await admin.from('quote_sections')
    .select('width_m, length_m, height_m, window_count, door_count')
    .eq('id', sectionId).eq('quote_id', quoteId).maybeSingle();
  if (!section) return Response.json({ error: 'Not found' }, { status: 404 });

  const hasDimensions = !!(section && parseFloat(section.width_m) > 0 && parseFloat(section.length_m) > 0);

  // Replacing: the old lines go only after the new ones are in, so a failed insert loses nothing
  let oldIds = [];
  if (mode === 'replace') {
    const { data: old, error: oldErr } = await admin.from('quote_entries').select('id').eq('section_id', sectionId).eq('quote_id', quoteId);
    if (oldErr) return Response.json({ error: 'A tételek mentése nem sikerült.' }, { status: 500 });
    oldIds = old.map(row => row.id);
  }

  // The default templates still list materials; offers carry labour only
  const lines = template.is_platform ? workOnly(template.template_entries) : (template.template_entries || []);
  const rows = lines
    .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
    .map(e => {
      const qty = calcQty(e, section || {});
      return {
        quote_id:              quoteId,
        section_id:            sectionId,
        user_id:               user.id,
        entry_type:            e.entry_type || 'other',
        work_description:      e.name,
        quantity:              qty,
        unit:                  e.unit || null,
        unit_price:            e.suggested_price_huf || null,
        amount_huf:            Math.round(qty * (e.suggested_price_huf ?? 0)),
        pricing_product_id:    e.pricing_product_id   || null,
        pricing_product_name:  e.pricing_product_name || null,
      };
    });

  if (rows.length > 0) {
    const { error: insertErr } = await admin.from('quote_entries').insert(rows);
    if (insertErr) return Response.json({ error: 'A tételek mentése nem sikerült.' }, { status: 500 });
  }
  if (oldIds.length) {
    const { error: delErr } = await admin.from('quote_entries').delete().in('id', oldIds);
    if (delErr) return Response.json({ error: 'A régi tételek törlése nem sikerült.' }, { status: 500 });
  }

  logAudit({
    entityId: quote.collective_id || user.id, userId: user.id,
    userName: profile?.display_name || user.email,
    action: 'template.applied', targetType: 'quote', targetId: quoteId,
    details: { template_id, template_name: template.name, section_id: sectionId, mode, entries_inserted: rows.length, has_dimensions: hasDimensions },
  });

  // Track template usage for contractor analytics (best-effort, non-fatal)
  admin.from('template_usage_events').insert([{
    owner_id:    user.id,
    template_id,
    quote_id:    quoteId,
    trade:       template.trade || null,
    event_type:  'applied',
    details:     { mode, entries_inserted: rows.length, section_id: sectionId },
  }]).then(({ error }) => {
    if (error) console.error('[apply-template] usage tracking failed:', error.message);
  });

  return Response.json({ ok: true, inserted: rows.length, hasDimensions });
}
