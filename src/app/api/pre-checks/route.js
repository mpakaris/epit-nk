import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isEffectivePremium } from '@/lib/subscriptionLimits';
import { logAudit } from '@/lib/audit';
import { globalRateLimit } from '@/lib/rateLimitGlobal';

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
    .select('id, title, contact_email, contact_phone, contact_name, collective_id, status, token, created_at, submitted_at, pre_check_media(public_url, mime_type)')
    .eq('owner_id', user.id)
    .is('deleted_at', null)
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

  if (profile.role !== 'superadmin' && !isEffectivePremium(profile))
    return Response.json({ error: 'Ez a funkció csak Prémium csomagban érhető el.' }, { status: 403 });

  const body = await request.json().catch(() => ({}));
  const { title, contact_email, contact_phone, contact_name, collective_id } = body;

  if (!title?.trim())
    return Response.json({ error: 'A cím megadása kötelező.' }, { status: 400 });
  if (!contact_email?.trim() && !contact_phone?.trim())
    return Response.json({ error: 'E-mail cím vagy telefonszám megadása kötelező.' }, { status: 400 });

  const { data: preCheck, error: insertErr } = await admin
    .from('pre_checks')
    .insert({
      owner_id:      user.id,
      collective_id: collective_id || null,
      title:         title.trim(),
      contact_email: contact_email?.trim() || null,
      contact_phone: contact_phone?.trim() || null,
      contact_name:  contact_name?.trim() || null,
    })
    .select()
    .single();

  if (insertErr) return Response.json({ error: insertErr.message }, { status: 500 });

  logAudit({
    entityId:   collective_id || user.id,
    userId:     user.id,
    userName:   profile.display_name || '',
    action:     'Pre-check created',
    targetType: 'pre_check',
    targetId:   preCheck.id,
    details:    { title: preCheck.title },
  });

  return Response.json({ pre_check: preCheck }, { status: 201 });
}
