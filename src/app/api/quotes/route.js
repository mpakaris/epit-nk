import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { clientBlock } from '@/lib/clientAccess';
import { logAudit } from '@/lib/audit';
import { documentCreateBlock } from '@/lib/checkGate';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';
import { jobLink } from '@/lib/jobs';
import { preCheckLink } from '@/lib/preCheckPrefill';

// Returns the caller's personal quotes (collective_id IS NULL) regardless of active workspace.
// Used by the project/survey new-form pickers when the user is in collective context.
export async function GET(request) {
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const admin = createAdminClient();
  const { data: quotes } = await admin
    .from('quotes')
    .select('id, title, location, work_type, description, status, collective_id, client_id, created_at, start_date, end_date, deleted_at, is_seed, is_read_only')
    .eq('owner_id', user.id)
    .is('collective_id', null)
    .is('deleted_at', null)
    .order('created_at', { ascending: false });

  return Response.json({ quotes: quotes || [] });
}

export async function POST(request) {
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles').select('id, role, display_name, active_collective_id, is_subscription_premium, subscription_tier, trial_ends_at, offer_validity_days, offer_terms_text, payment_deadline_days, payment_method, deposit_percent, warranty_months, locale').eq('id', user.id).single();
  if (!profile) return Response.json({ error: 'Forbidden' }, { status: 403 });

  const body = await request.json();
  const {
    title, location, work_type, description,
    start_date, end_date,
    client_id, shared_with = [], tax_percent = 0,
    survey_id,
    job_id,
    pre_check_id,
    collective_id: bodyCollectiveId,
  } = body;

  if (!title?.trim()) return Response.json({ error: 'Az ajánlat neve kötelező' }, { status: 400 });

  // Body's collective_id wins when explicitly provided (including null = personal).
  const collectiveId = bodyCollectiveId !== undefined
    ? (bodyCollectiveId || null)
    : (profile.active_collective_id || null);

  const createBlocked = documentCreateBlock(profile, 'quote', !!collectiveId);
  if (createBlocked) return createBlocked;

  if (collectiveId && profile.role !== 'superadmin') {
    const { data: mem } = await admin
      .from('collective_members')
      .select('role')
      .eq('user_id', user.id)
      .eq('collective_id', collectiveId)
      .eq('status', 'active')
      .maybeSingle();
    if (!mem || (mem.role !== 'owner'))
      return Response.json({ error: 'Csak a kollektíva tulajdonosa hozhat létre ajánlatot.' }, { status: 403 });
  }

  const statusBlocked = await checkCollectiveStatus(admin, collectiveId);
  if (statusBlocked) return statusBlocked;

  // Validate shared_with — only include IDs that are real profile UUIDs
  let safeSharedWith = [];
  if (Array.isArray(shared_with) && shared_with.length > 0) {
    const { data: validProfiles } = await admin
      .from('profiles')
      .select('id')
      .in('id', shared_with.slice(0, 50));
    safeSharedWith = (validProfiles || []).map(p => p.id);
  }

  const validityDays = profile.offer_validity_days ?? 30;
  const validUntil = new Date(Date.now() + validityDays * 86400000).toISOString().split('T')[0];

  // Auto-generate offer number: YYYY/NNN — count includes deleted quotes so numbers never recycle
  const year = new Date().getFullYear();
  const { count: quoteCount } = await admin
    .from('quotes')
    .select('*', { count: 'exact', head: true })
    .eq('owner_id', user.id)
    .gte('created_at', `${year}-01-01`)
    .lt('created_at', `${year + 1}-01-01`);
  const offerNumber = `${year}/${String((quoteCount || 0) + 1).padStart(3, '0')}`;

  const badClient = await clientBlock(admin, { clientId: client_id, userId: user.id, jobId: job_id, collectiveId, role: profile.role });
  if (badClient) return badClient;

  const link = await jobLink(admin, { jobId: job_id, surveyId: survey_id, userId: user.id, collectiveId, table: 'quotes', isSuperAdmin: profile.role === 'superadmin' });
  if (link.blocked) return link.blocked;

  const preCheck = await preCheckLink(admin, { preCheckId: pre_check_id, userId: user.id, collectiveId });

  const { data, error } = await admin.from('quotes').insert([{
    owner_id:         user.id,
    collective_id:    collectiveId,
    title:            title.trim(),
    location:         location      || null,
    work_type:        work_type     || null,
    description:      description   || preCheck.text || null,
    start_date:       start_date    || null,
    end_date:         end_date      || null,
    status:           'draft',
    client_id:        client_id     || null,
    created_by:       user.id,
    shared_with:      safeSharedWith,
    tax_percent:      Number(tax_percent) || 0,
    survey_id:        survey_id     || null,
    offer_number:          offerNumber,
    valid_until:           validUntil,
    offer_terms_text:      profile.offer_terms_text      || null,
    payment_deadline_days: profile.payment_deadline_days ?? 8,
    payment_method:        profile.payment_method        || null,
    deposit_percent:       profile.deposit_percent       ?? 0,
    warranty_months:       profile.warranty_months       ?? 0,
    ...link.fields,
    ...preCheck.fields,
  }]).select().single();

  if (error) {
    logAudit({ entityId: collectiveId || user.id, userId: user.id, userName: profile.display_name || user.email, action: 'Quote creation failed', targetType: 'quote', details: { error: error.message } });
    return Response.json({ error: error.message }, { status: 400 });
  }

  logAudit({
    entityId:   collectiveId || user.id,
    userId:     user.id,
    userName:   profile.display_name || user.email,
    action:     'quote.created',
    targetType: 'quote',
    targetId:   data.id,
    targetName: data.title,
  });

  // Auto-create a default first section with placeholder items — skipped when importing from survey
  if (survey_id) {
    // import-survey will populate sections from the survey entries instead
    return Response.json({ quote: data, sections: [], entries: [] }, { status: 201 });
  }

  // Auto-create a default first section with placeholder items (in the user's app language)
  const DEFAULT_SECTION_I18N = {
    hu: { section: 'Általános tételek és költségek', items: [
      { work_description: 'Kiszállás',                          entry_type: 'transport' },
      { work_description: 'Felvonulás, terület-előkészítés',    entry_type: 'labour'    },
      { work_description: 'Anyagszállítás',                     entry_type: 'transport' },
    ]},
    en: { section: 'General Items & Costs', items: [
      { work_description: 'Travel / Site visit',                entry_type: 'transport' },
      { work_description: 'Site setup & preparation',           entry_type: 'labour'    },
      { work_description: 'Material delivery',                  entry_type: 'transport' },
    ]},
    de: { section: 'Allgemeine Posten & Kosten', items: [
      { work_description: 'Anfahrt',                            entry_type: 'transport' },
      { work_description: 'Baustelleneinrichtung, Vorbereitung',entry_type: 'labour'    },
      { work_description: 'Materiallieferung',                  entry_type: 'transport' },
    ]},
  };
  const userLocale = profile.locale || 'hu';
  const sectionI18n = DEFAULT_SECTION_I18N[userLocale] || DEFAULT_SECTION_I18N.hu;

  const { data: defaultSection } = await admin.from('quote_sections').insert([{
    quote_id:        data.id,
    name:            sectionI18n.section,
    sort_order:      0,
    created_by:      user.id,
    created_by_name: profile.display_name || null,
  }]).select('id').single();

  if (defaultSection) {
    const placeholders = sectionI18n.items;
    for (const item of placeholders) {
      await admin.from('quote_entries').insert([{
        quote_id:         data.id,
        section_id:       defaultSection.id,
        user_id:          user.id,
        entry_type:       item.entry_type,
        work_description: item.work_description,
        amount_huf:       0,
        notes:            '',
      }]);
    }
  }

  // Return the auto-created sections and entries so the client can hydrate state immediately
  const { data: createdSections } = await admin.from('quote_sections').select('*').eq('quote_id', data.id);
  const { data: createdEntries }  = await admin.from('quote_entries').select('*').eq('quote_id', data.id);

  return Response.json({
    quote:    data,
    sections: createdSections || [],
    entries:  createdEntries  || [],
  }, { status: 201 });
}
