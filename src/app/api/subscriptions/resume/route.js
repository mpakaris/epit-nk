import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { checkGate } from '@/lib/checkGate';
import { ownsSubscription } from '@/lib/subscriptionOwnership';

const CREEM_BASE = process.env.CREEM_API_KEY?.startsWith('creem_test_')
  ? 'https://test-api.creem.io'
  : 'https://api.creem.io';

export async function POST(request) {
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });

  const { subscriptionId, collectiveId } = await request.json();
  if (!subscriptionId) {
    return NextResponse.json({ error: 'subscriptionId kötelező' }, { status: 400 });
  }

  const admin = createAdminClient();

  if (collectiveId) {
    const { data: member } = await admin
      .from('collective_members')
      .select('role')
      .eq('collective_id', collectiveId)
      .eq('user_id', user.id)
      .single();
    if (member?.role !== 'owner') {
      return NextResponse.json({ error: 'Csak a tulajdonos állíthatja vissza az előfizetést.' }, { status: 403 });
    }

    const { data: tierProfile } = await admin.from('profiles')
      .select('role, subscription_tier, is_subscription_premium, trial_ends_at')
      .eq('id', user.id).single();
    const gate = checkGate(tierProfile, 'collective_access');
    if (!gate.allowed) return NextResponse.json({ error: gate.error, upgrade_required: gate.upgradeTarget }, { status: 403 });

    // Collective addons require an active premium subscription
    const { data: activePremium } = await admin
      .from('subscriptions')
      .select('id')
      .eq('user_id', user.id)
      .in('product_family', ['premium', 'bundle'])
      .in('status', ['active', 'trialing'])
      .limit(1)
      .maybeSingle();

    if (!activePremium) {
      return NextResponse.json({
        error: 'A kollektíva visszaállításához aktív Prémium előfizetés szükséges. Először állítsd vissza a Prémium előfizetésedet.',
      }, { status: 403 });
    }
  }

  if (!(await ownsSubscription(admin, { userId: user.id, subscriptionId, collectiveId }))) {
    logAudit({ userId: user.id, userName: user.email, action: 'Subscription resume blocked — not owner', targetType: 'payment', targetId: subscriptionId });
    return NextResponse.json({ error: 'Ez az előfizetés nem a tiéd.' }, { status: 403 });
  }

  const res = await fetch(`${CREEM_BASE}/v1/subscriptions/${subscriptionId}/resume`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': process.env.CREEM_API_KEY,
    },
    body: JSON.stringify({}),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const msg = Array.isArray(err.message) ? err.message.join(', ') : (err.message || 'Visszaállítás sikertelen');
    console.error('[subscriptions/resume] Creem error', res.status, msg);
    logAudit({ userId: user.id, userName: user.email, action: 'Subscription resume failed', targetType: 'payment', targetId: subscriptionId, details: { error: msg, creem_status: res.status } });
    return NextResponse.json({ error: msg }, { status: res.status });
  }

  if (collectiveId) {
    await admin.from('collectives').update({ subscription_status: 'active', subscription_period_end: null }).eq('id', collectiveId);
    const { data: colInfo } = await admin.from('collectives').select('name').eq('id', collectiveId).single();
    logAudit({
      entityId: collectiveId,
      userId: user.id,
      userName: user.email,
      action: 'Collective subscription resumed',
      targetType: 'collective',
      targetId: collectiveId,
      targetName: colInfo?.name || collectiveId,
    });
  } else {
    const { data: row, error: dbErr } = await admin.from('subscriptions')
      .update({ status: 'active', period_end: null, updated_at: new Date().toISOString() })
      .eq('creem_subscription_id', subscriptionId)
      .select('product_family')
      .maybeSingle();
    if (dbErr) console.warn('[subscriptions/resume] subscriptions DB update skipped:', dbErr.message);
    logAudit({
      entityId: null,
      userId: user.id,
      userName: user.email,
      action: row?.product_family === 'basic' ? 'Basic subscription resumed' : 'Premium subscription resumed',
      targetType: 'subscription',
      targetId: subscriptionId,
      targetName: user.email,
    });
  }

  return NextResponse.json({ ok: true });
}
