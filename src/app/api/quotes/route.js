import { offerDefaults, addStarterSection } from '@/lib/newQuote';
import { cleanSharedWith } from '@/lib/sharedWith';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { clientBlock } from '@/lib/clientAccess';
import { logAudit } from '@/lib/audit';
import { documentCreateBlock } from '@/lib/checkGate';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';
import { jobLink } from '@/lib/jobs';
import { preCheckLink } from '@/lib/preCheckPrefill';
import { ownerOnlyResponse } from '@/lib/docAccess';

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
    skip_starter,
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
      return ownerOnlyResponse();
  }

  const statusBlocked = await checkCollectiveStatus(admin, collectiveId);
  if (statusBlocked) return statusBlocked;

  const sharing = await cleanSharedWith(admin, shared_with, collectiveId);
  if (sharing.blocked) return sharing.blocked;

  const defaults = await offerDefaults(admin, user.id, profile);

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
    shared_with:      sharing.ids,
    tax_percent:      Number(tax_percent) || 0,
    survey_id:        survey_id     || null,
    ...defaults,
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

  // Auto-create a default first section with placeholder items — skipped when the content comes from elsewhere
  if (survey_id || skip_starter === true) {
    // import-survey, or the copy of another quote, fills the sections instead
    return Response.json({ quote: data, sections: [], entries: [] }, { status: 201 });
  }

  await addStarterSection(admin, data.id, user.id, profile);

  // Return the auto-created sections and entries so the client can hydrate state immediately
  const { data: createdSections } = await admin.from('quote_sections').select('*').eq('quote_id', data.id);
  const { data: createdEntries }  = await admin.from('quote_entries').select('*').eq('quote_id', data.id);

  return Response.json({
    quote:    data,
    sections: createdSections || [],
    entries:  createdEntries  || [],
  }, { status: 201 });
}
