import { deleteFileIfUnused } from '@/lib/mediaUsage';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { checkGate } from '@/lib/checkGate';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';
import { listLimitBlock } from '@/lib/listLimits';

async function resolvePreCheck(admin, id, userId) {
  const { data } = await admin
    .from('pre_checks')
    .select('*')
    .eq('id', id)
    .eq('owner_id', userId)
    .is('deleted_at', null)
    .single();
  return data;
}

export async function GET(request, { params }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const admin = createAdminClient();
  const preCheck = await resolvePreCheck(admin, id, user.id);
  if (!preCheck) return Response.json({ error: 'Not found' }, { status: 404 });

  const { data: media } = await admin
    .from('pre_check_media')
    .select('id, public_url, mime_type, file_name, file_size, created_at')
    .eq('pre_check_id', id)
    .order('created_at', { ascending: true });

  return Response.json({ pre_check: preCheck, media: media || [] });
}

export async function PATCH(request, { params }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const admin = createAdminClient();
  const { data: profile } = await admin
    .from('profiles')
    .select('id, display_name, role, subscription_tier, is_subscription_premium, trial_ends_at')
    .eq('id', user.id)
    .single();

  const preCheck = await resolvePreCheck(admin, id, user.id);
  if (!preCheck) return Response.json({ error: 'Not found' }, { status: 404 });

  const body = await request.json().catch(() => ({}));
  // A frozen team's pre-check may still be closed (which deletes it), not changed
  if (body.action !== 'close') {
    const frozen = await checkCollectiveStatus(admin, preCheck.collective_id);
    if (frozen) return frozen;
  }
  const { action, title, contact_email, contact_phone, contact_name, questions, voice_notes } = body;
  const tooMany = listLimitBlock(body);
  if (tooMany) return tooMany;

  // ── Close / decline ──────────────────────────────────────────────────────
  if (action === 'close') {
    // Hard-delete media from R2 + DB
    const { data: media } = await admin
      .from('pre_check_media')
      .select('id, r2_key')
      .eq('pre_check_id', id);

    if (media?.length) {
      await admin.from('pre_check_media').delete().eq('pre_check_id', id);
      await Promise.allSettled(media.map(m => deleteFileIfUnused(admin, m.r2_key)));
    }

    await admin
      .from('pre_checks')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id);

    logAudit({
      entityId:   preCheck.collective_id || user.id,
      userId:     user.id,
      userName:   profile?.display_name || '',
      action:     'Pre-check declined',
      targetType: 'pre_check',
      targetId:   id,
    });

    return Response.json({ ok: true });
  }

  // ── Field updates (questions, voice_notes, contact, title) ───────────────
  // Closing above stays open on every tier
  const gate = checkGate(profile, 'pre_check');
  if (!gate.allowed) return Response.json({ error: gate.error, upgrade_required: gate.upgradeTarget }, { status: 403 });
  const patch = {};
  if (title !== undefined)         patch.title         = title?.trim() || preCheck.title;
  if (contact_email !== undefined) patch.contact_email = contact_email?.trim() || null;
  if (contact_phone !== undefined) patch.contact_phone = contact_phone?.trim() || null;
  if (contact_name !== undefined)  patch.contact_name  = contact_name?.trim()  || null;
  if (questions !== undefined)     patch.questions     = questions;
  if (voice_notes !== undefined)   patch.voice_notes   = voice_notes;

  if (!Object.keys(patch).length)
    return Response.json({ error: 'Nincs frissítendő mező.' }, { status: 400 });

  const { data: updated, error: updateErr } = await admin
    .from('pre_checks')
    .update(patch)
    .eq('id', id)
    .select()
    .single();

  if (updateErr) return Response.json({ error: updateErr.message }, { status: 500 });
  return Response.json({ pre_check: updated });
}
