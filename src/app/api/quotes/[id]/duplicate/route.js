import { readOnlyResponse } from '@/lib/readOnlyGuard';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { documentCreateBlock } from '@/lib/checkGate';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';
import { ownerOnlyResponse, isDocOwner } from '@/lib/docAccess';
import { copyQuoteContent } from '@/lib/quoteCopy';

export async function POST(request, { params }) {
  const { id: sourceId } = await params;

  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const admin = createAdminClient();
  const { data: profile } = await admin
    .from('profiles')
    .select('id, role, display_name, active_collective_id, is_subscription_premium, subscription_tier, trial_ends_at, offer_validity_days, offer_terms_text, payment_deadline_days, payment_method, deposit_percent, warranty_months')
    .eq('id', user.id)
    .single();
  if (!profile) return Response.json({ error: 'Forbidden' }, { status: 403 });

  // Load source quote
  const { data: source } = await admin
    .from('quotes')
    .select('*')
    .eq('id', sourceId)
    .is('deleted_at', null)
    .single();
  if (!source) return Response.json({ error: 'Forrás ajánlat nem található' }, { status: 404 });

  // Permission check
  const isSuperAdmin = profile.role === 'superadmin';
  const isOwner = isDocOwner(source, user.id);
  if (!isSuperAdmin && !isOwner) {
    if (source.collective_id) {
      const { data: mem } = await admin
        .from('collective_members')
        .select('role')
        .eq('collective_id', source.collective_id)
        .eq('user_id', user.id)
        .eq('status', 'active')
        .maybeSingle();
      if (!mem) return Response.json({ error: 'Forbidden' }, { status: 403 });
    } else {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }
  }

  // A copy of a locked document would be an editable one
  const readOnly = readOnlyResponse(source, profile.role);
  if (readOnly) return readOnly;

  const body = await request.json();
  const title       = (body.title || `${source.title} – másolat`).trim();
  const copyClient  = body.copyClient  !== false;
  const copySections = body.copySections !== false;

  // The duplicate always lands in the same workspace as the source
  const collectiveId = source.collective_id || null;

  // Creating in a collective is owner/admin only, same as POST /api/quotes
  if (collectiveId && !isSuperAdmin) {
    const { data: mem } = await admin
      .from('collective_members')
      .select('role')
      .eq('collective_id', collectiveId)
      .eq('user_id', user.id)
      .eq('status', 'active')
      .maybeSingle();
    if (!mem || (mem.role !== 'owner'))
      return ownerOnlyResponse();
  }

  const createBlocked = documentCreateBlock(profile, 'quote', !!collectiveId);
  if (createBlocked) return createBlocked;

  // Collective status guard
  const statusBlocked = await checkCollectiveStatus(admin, collectiveId);
  if (statusBlocked) return statusBlocked;

  // Auto-generate offer number
  const year = new Date().getFullYear();
  const { count: quoteCount } = await admin
    .from('quotes')
    .select('*', { count: 'exact', head: true })
    .eq('owner_id', user.id)
    .gte('created_at', `${year}-01-01`)
    .lt('created_at', `${year + 1}-01-01`);
  const offerNumber = `${year}/${String((quoteCount || 0) + 1).padStart(3, '0')}`;

  const validityDays = profile.offer_validity_days ?? 30;
  const validUntil = new Date(Date.now() + validityDays * 86400000).toISOString().split('T')[0];

  // Create the new quote as draft
  const { data: newQuote, error: quoteErr } = await admin
    .from('quotes')
    .insert([{
      owner_id:              user.id,
      collective_id:         collectiveId,
      title,
      status:                'draft',
      client_id:             copyClient ? (source.client_id || null) : null,
      location:              source.location      || null,
      work_type:             source.work_type     || null,
      description:           source.description   || null,
      start_date:            source.start_date    || null,
      end_date:              source.end_date      || null,
      tax_percent:           source.tax_percent   ?? 0,
      created_by:            user.id,
      shared_with:           [],
      attach_profile_terms:  source.attach_profile_terms,
      offer_number:          offerNumber,
      valid_until:           validUntil,
      offer_terms_text:      source.offer_terms_text      || profile.offer_terms_text      || null,
      payment_deadline_days: source.payment_deadline_days ?? profile.payment_deadline_days ?? 8,
      payment_method:        source.payment_method        || profile.payment_method        || null,
      deposit_percent:       source.deposit_percent       ?? profile.deposit_percent       ?? 0,
      warranty_months:       source.warranty_months       ?? profile.warranty_months       ?? 0,
    }])
    .select()
    .single();

  if (quoteErr) return Response.json({ error: quoteErr.message }, { status: 500 });

  try {
    await copyQuoteContent(admin, { source, quote: newQuote, userId: user.id, withSections: copySections });
  } catch (err) {
    // No half copies: take the new quote out again and say so
    await admin.from('quotes').update({ deleted_at: new Date().toISOString(), deleted_by: user.id }).eq('id', newQuote.id);
    logAudit({ entityId: collectiveId || user.id, userId: user.id, userName: profile.display_name || user.email, action: 'Ajánlat duplikálása sikertelen', targetType: 'quote', targetId: sourceId, details: { error: err.message } });
    return Response.json({ error: 'A másolás nem sikerült. Kérjük, próbálja újra.' }, { status: 500 });
  }

  logAudit({
    entityId:   collectiveId || user.id,
    userId:     user.id,
    userName:   profile.display_name || user.email,
    action:     'Ajánlat duplikálva',
    targetType: 'quote',
    targetId:   newQuote.id,
    targetName: newQuote.title,
    details:    { source_quote_id: sourceId, source_title: source.title, copy_client: copyClient, copy_sections: copySections },
  });

  return Response.json({ id: newQuote.id, quote: newQuote }, { status: 201 });
}
