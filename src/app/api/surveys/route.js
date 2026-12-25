import { cleanSharedWith } from '@/lib/sharedWith';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { clientBlock } from '@/lib/clientAccess';
import { logAudit, logError } from '@/lib/audit';
import { documentCreateBlock } from '@/lib/checkGate';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';
import { jobLink } from '@/lib/jobs';
import { preCheckLink } from '@/lib/preCheckPrefill';

async function getCallerProfile(supabase, admin) {
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { error: 'Unauthenticated', status: 401 };
  const { data: profile } = await admin
    .from('profiles')
    .select('id, role, active_collective_id, display_name, is_subscription_premium, subscription_tier, trial_ends_at')
    .eq('id', user.id)
    .single();
  if (!profile) return { error: 'Profile not found', status: 403 };
  return { user, profile };
}

export async function GET(request) {
  const supabase = await createClient();
  const admin = createAdminClient();
  const ctx = await getCallerProfile(supabase, admin);
  if (ctx.error) return Response.json({ error: ctx.error }, { status: ctx.status });

  const { profile, user } = ctx;
  let query = admin.from('surveys').select('*')
    .is('deleted_at', null)
    .order('date', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false });

  if (profile.role === 'superadmin') {
    const { searchParams } = new URL(request.url);
    const collectiveId = searchParams.get('collective_id');
    if (collectiveId) query = query.eq('collective_id', collectiveId);
  } else if (profile.active_collective_id) {
    query = query.eq('collective_id', profile.active_collective_id);
  } else {
    query = query.eq('owner_id', user.id).is('collective_id', null);
  }

  const { data: surveys, error } = await query;
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ surveys: surveys || [] });
}

export async function POST(request) {
  const supabase = await createClient();
  const admin = createAdminClient();
  const ctx = await getCallerProfile(supabase, admin);
  if (ctx.error) return Response.json({ error: ctx.error }, { status: ctx.status });

  const { title, notes, date, location, client_id, collective_id: bodyCollectiveId, shared_with = [], job_id, pre_check_id } = await request.json();
  if (!title?.trim()) return Response.json({ error: 'A cím kötelező' }, { status: 400 });

  const { profile, user } = ctx;
  // Body's collective_id wins when explicitly provided (including null = personal).
  // Fall back to profile's active context for backwards compatibility.
  const collectiveId = bodyCollectiveId !== undefined
    ? (bodyCollectiveId || null)
    : (profile.active_collective_id || null);

  const createBlocked = documentCreateBlock(profile, 'survey', !!collectiveId);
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
      return Response.json({ error: 'Csak a kollektíva tulajdonosa hozhat létre felmérést.' }, { status: 403 });
  }

  const statusBlocked = await checkCollectiveStatus(admin, collectiveId);
  if (statusBlocked) return statusBlocked;

  const sharing = await cleanSharedWith(admin, shared_with, collectiveId);
  if (sharing.blocked) return sharing.blocked;

  const badClient = await clientBlock(admin, { clientId: client_id, userId: user.id, jobId: job_id, collectiveId, role: profile.role });
  if (badClient) return badClient;

  const link = await jobLink(admin, { jobId: job_id, userId: user.id, collectiveId, table: 'surveys' });
  if (link.blocked) return link.blocked;

  const preCheck = await preCheckLink(admin, { preCheckId: pre_check_id, userId: user.id, collectiveId });

  const { data: survey, error: insertErr } = await admin.from('surveys').insert([{
    owner_id:      user.id,
    collective_id: collectiveId,
    client_id:     client_id || null,
    title:         title.trim(),
    notes:         notes?.trim() || preCheck.text || null,
    date:          date || null,
    location:      location?.trim() || null,
    created_by:    user.id,
    ...link.fields,
    ...preCheck.fields,
  }]).select().single();

  if (insertErr) {
    logError({ route: 'POST /api/surveys', userId: user.id, userName: profile.display_name || user.email, errorMessage: insertErr.message });
    return Response.json({ error: insertErr.message }, { status: 500 });
  }

  if (sharing.ids.length > 0) {
    await admin.from('surveys').update({ shared_with: sharing.ids }).eq('id', survey.id);
  }

  logAudit({
    entityId:   collectiveId || user.id,
    userId:     user.id,
    userName:   profile.display_name || user.email,
    action:     'Felmérés létrehozva',
    targetType: 'survey',
    targetId:   survey.id,
    targetName: survey.title,
  });

  return Response.json({ survey: { ...survey, shared_with: sharing.ids } }, { status: 201 });
}
