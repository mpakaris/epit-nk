import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { checkGate } from '@/lib/checkGate';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';
import { logAudit } from '@/lib/audit';
import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { listLimitBlock } from '@/lib/listLimits';

export async function GET(request) {
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const admin = createAdminClient();
  const { searchParams } = new URL(request.url);
  const collectiveId = searchParams.get('collective_id') || null;
  const all = searchParams.get('all') === '1';

  const query = admin
    .from('pre_checks')
    .select('*, pre_check_media(public_url, mime_type)')
    .eq('owner_id', user.id)
    .is('deleted_at', null)
    // Started on the public website and never finished: nothing to show the contractor yet
    .or('website_lead_id.is.null,status.neq.pending')
    .order('created_at', { ascending: false });

  if (!all) {
    if (collectiveId) query.eq('collective_id', collectiveId);
    else              query.is('collective_id', null);
  }

  const { data, error } = await query;
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ pre_checks: data || [] });
}

export async function POST(request) {
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const { allowed } = await globalRateLimit(`pre-check-create:${user.id}`, { limit: 20, windowSec: 3600 });
  if (!allowed) return Response.json({ error: 'Túl sok kérés. Kérjük, próbáld újra később.' }, { status: 429 });

  const admin = createAdminClient();
  const { data: profile } = await admin
    .from('profiles')
    .select('id, role, display_name, is_subscription_premium, subscription_tier, trial_ends_at')
    .eq('id', user.id)
    .single();
  if (!profile) return Response.json({ error: 'Forbidden' }, { status: 403 });

  const gate = checkGate(profile, 'pre_check');
  if (!gate.allowed)
    return Response.json({ error: gate.error, upgrade_required: gate.upgradeTarget }, { status: 403 });

  const body = await request.json().catch(() => ({}));
  const { title, contact_email, contact_phone, contact_name, collective_id, questions, voice_notes } = body;
  const tooMany = listLimitBlock(body);
  if (tooMany) return tooMany;

  if (!title?.trim())
    return Response.json({ error: 'A cím megadása kötelező.' }, { status: 400 });

  // In a collective only its owner or admin creates documents
  const collectiveId = collective_id || null;
  if (collectiveId && profile.role !== 'superadmin') {
    const { data: mem } = await admin
      .from('collective_members')
      .select('role')
      .eq('user_id', user.id)
      .eq('collective_id', collectiveId)
      .eq('status', 'active')
      .maybeSingle();
    if (mem?.role !== 'owner') {
      logAudit({ entityId: user.id, userId: user.id, userName: profile.display_name || '', action: 'Pre-check creation denied', targetType: 'pre_check', details: { collective_id: collectiveId } });
      return Response.json({ error: 'Csak a kollektíva tulajdonosa hozhat létre előzetest.' }, { status: 403 });
    }
  }
  const statusBlocked = await checkCollectiveStatus(admin, collectiveId);
  if (statusBlocked) return statusBlocked;

  const { data: preCheck, error: insertErr } = await admin
    .from('pre_checks')
    .insert({
      owner_id:      user.id,
      collective_id: collectiveId,
      title:         title.trim(),
      contact_email: contact_email?.trim() || null,
      contact_phone: contact_phone?.trim() || null,
      contact_name:  contact_name?.trim() || null,
      questions:     Array.isArray(questions)   ? questions   : [],
      voice_notes:   Array.isArray(voice_notes) ? voice_notes : [],
    })
    .select()
    .single();

  if (insertErr) return Response.json({ error: insertErr.message }, { status: 500 });

  logAudit({
    entityId:   collectiveId || user.id,
    userId:     user.id,
    userName:   profile.display_name || '',
    action:     'Pre-check created',
    targetType: 'pre_check',
    targetId:   preCheck.id,
    details:    { title: preCheck.title },
  });

  return Response.json({ pre_check: preCheck }, { status: 201 });
}
