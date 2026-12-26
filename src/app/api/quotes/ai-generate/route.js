import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { clientBlock } from '@/lib/clientAccess';
import { logAudit } from '@/lib/audit';
import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { checkGate, documentCreateBlock } from '@/lib/checkGate';
import { generateWorkProgram } from '@/lib/generateWorkProgram';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';
import { aiPromptBlock } from '@/lib/aiGate';
import { jobLink } from '@/lib/jobs';
import { promptBlockedResponse } from '@/lib/promptGuard';

export async function POST(request) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const { allowed } = await globalRateLimit(`ai-quote-generate:${user.id}`, { limit: 20, windowSec: 3600 });
  if (!allowed) return Response.json({ error: 'Túl sok kérés. Kérjük, próbáld újra később.' }, { status: 429 });

  const admin = createAdminClient();
  const { data: profile } = await admin
    .from('profiles')
    .select('id, role, display_name, locale, is_subscription_premium, subscription_tier, trial_ends_at, offer_validity_days, offer_terms_text, payment_deadline_days, payment_method, deposit_percent, warranty_months')
    .eq('id', user.id)
    .single();
  if (!profile) return Response.json({ error: 'Forbidden' }, { status: 403 });

  const aiGate = checkGate(profile, 'ai_prompts');
  if (!aiGate.allowed)
    return Response.json({ error: aiGate.error, upgrade_required: aiGate.upgradeTarget }, { status: 403 });

  let body;
  try { body = await request.json(); }
  catch { return Response.json({ error: 'Érvénytelen kérés' }, { status: 400 }); }

  const { description, title, client_id, collective_id, tax_percent, labourOnly = false, job_id } = body;

  if (!description?.trim()) return Response.json({ error: 'Leírás kötelező' }, { status: 400 });
  if (!title?.trim())       return Response.json({ error: 'Cím kötelező' },    { status: 400 });

  if (collective_id) {
    const { data: mem } = await admin.from('collective_members')
      .select('role, status')
      .eq('collective_id', collective_id)
      .eq('user_id', user.id)
      .maybeSingle();
    if (!mem || mem.status !== 'active') return Response.json({ error: 'Forbidden' }, { status: 403 });
    if (profile.role !== 'superadmin' && mem.role !== 'owner')
      return Response.json({ error: 'Csak a kollektíva tulajdonosa hozhat létre ajánlatot.' }, { status: 403 });
    const statusBlocked = await checkCollectiveStatus(admin, collective_id);
    if (statusBlocked) return statusBlocked;
  }

  const createBlocked = documentCreateBlock(profile, 'quote', !!collective_id);
  if (createBlocked) return createBlocked;

  const badClient = await clientBlock(admin, { clientId: client_id, userId: user.id, jobId: job_id, collectiveId: collective_id, role: profile.role });
  if (badClient) return badClient;

  // Checked before the paid model call
  const link = await jobLink(admin, { jobId: job_id, userId: user.id, collectiveId: collective_id, table: 'quotes' });
  if (link.blocked) return link.blocked;

  const aiBlocked = await aiPromptBlock(user.id);
  if (aiBlocked) return aiBlocked;

  const openaiKey = process.env.OPEN_AI_OCR_KEY;

  // Run the shared o3 work-program pipeline
  let workProgram;
  try {
    workProgram = await generateWorkProgram(admin, {
      text: description.trim(),
      userId: user.id,
      labourOnly: !!labourOnly,
      openaiKey,
      callType: 'ai_quote_generate',
      entityType: 'quote',
      entityId: null, // quote is created after the LLM call completes
    });
  } catch (err) {
    const blocked = promptBlockedResponse(err);
    if (blocked) return blocked;
    logAudit({ entityId: collective_id || user.id, userId: user.id, userName: profile.display_name || user.email, action: 'quote.ai_generate_failed', targetType: 'quote', details: { error: err.message } });
    return Response.json({ error: 'Az AI generálás sikertelen. Kérjük, próbáld újra.' }, { status: 500 });
  }

  if (!workProgram.entries.length)
    return Response.json({ error: 'Az AI nem tudott munkaprogramot generálni a leírásból.' }, { status: 422 });

  // Auto-generate offer number
  const year = new Date().getFullYear();
  const { count: quoteCount } = await admin.from('quotes')
    .select('*', { count: 'exact', head: true })
    .eq('owner_id', user.id)
    .gte('created_at', `${year}-01-01`)
    .lt('created_at', `${year + 1}-01-01`);
  const offerNumber = `${year}/${String((quoteCount || 0) + 1).padStart(3, '0')}`;

  const validityDays = profile.offer_validity_days ?? 30;
  const validUntil = new Date(Date.now() + validityDays * 86400000).toISOString().split('T')[0];

  // Create the quote (no default section — entries come from AI)
  const { data: quote, error: quoteError } = await admin.from('quotes').insert([{
    owner_id:              user.id,
    collective_id:         collective_id || null,
    ...link.fields,
    title:                 title.trim(),
    status:                'draft',
    client_id:             client_id || null,
    created_by:            user.id,
    tax_percent:           Number(tax_percent) || 27,
    offer_number:          offerNumber,
    valid_until:           validUntil,
    offer_terms_text:      profile.offer_terms_text || null,
    payment_deadline_days: profile.payment_deadline_days ?? 8,
    payment_method:        profile.payment_method || null,
    deposit_percent:       profile.deposit_percent ?? 0,
    warranty_months:       profile.warranty_months ?? 0,
  }]).select('id').single();

  if (quoteError) return Response.json({ error: quoteError.message }, { status: 500 });

  // Insert sections + entries from work program
  let totalEntries = 0;
  for (let i = 0; i < workProgram.entries.length; i++) {
    const e = workProgram.entries[i];

    const { data: section, error: secErr } = await admin.from('quote_sections').insert([{
      quote_id:        quote.id,
      name:            e.name,
      description:     e.description,
      size_m2:         e.size_m2,
      sort_order:      i,
      created_by:      user.id,
      created_by_name: profile.display_name || null,
    }]).select('id').single();
    if (secErr) continue;

    for (const item of e.items) {
      const qty       = item.quantity;
      const unitPrice = item.suggested_unit_price_huf;
      const amount    = item.suggested_price_huf ?? (unitPrice && qty ? Math.round(unitPrice * qty) : 0);

      await admin.from('quote_entries').insert([{
        quote_id:                   quote.id,
        section_id:                 section.id,
        user_id:                    user.id,
        entry_type:                 item.entry_type,
        work_description:           item.short_name,
        notes:                      item.description || '',
        quantity:                   qty,
        unit:                       item.unit,
        unit_price:                 unitPrice,
        amount_huf:                 amount,
        pricing_product_id:         item.pricing_product_id,
        pricing_product_name:       item.pricing_product_name,
        pricing_product_image_url:  item.pricing_product_image_url,
        pricing_product_url:        item.pricing_product_url,
        created_by_name:            profile.display_name || null,
      }]);
      totalEntries++;
    }
  }

  logAudit({
    entityId: collective_id || user.id, userId: user.id, userName: profile.display_name || user.email,
    action: 'quote.ai_created', targetType: 'quote', targetId: quote.id, targetName: title.trim(),
    details: { section_count: workProgram.entries.length, entry_count: totalEntries, labourOnly },
  });

  return Response.json({ quoteId: quote.id }, { status: 201 });
}
