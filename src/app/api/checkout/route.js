import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { checkCollectiveBilling } from '@/lib/collectiveBilling';
import { familyForProduct, tierForFamily } from '@/lib/billingPlans';
import { creemBase, fetchSubscription, liveSubscriptions } from '@/lib/personalSubscription';

export async function POST(request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { productId, collectiveId } = await request.json();
  if (!productId) return NextResponse.json({ error: 'productId required' }, { status: 400 });

  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles').select('email').eq('id', user.id).single();

  if (collectiveId) {
    const access = await checkCollectiveBilling(admin, { userId: user.id, collectiveId });
    if (access === 'error') return NextResponse.json({ error: 'Checkout creation failed' }, { status: 500 });
    if (access === 'denied') {
      logAudit({ userId: user.id, userName: profile?.email || '', action: 'Checkout blocked — not collective owner', targetType: 'billing', targetId: String(collectiveId), details: { product_id: productId } });
      return NextResponse.json({ error: 'Csak a kollektíva tulajdonosa fizethet érte.', code: 'not_owner' }, { status: 403 });
    }
  }

  // A checkout always starts a new subscription, so a second personal plan would be billed twice.
  // Decided by the product, so that sending a collectiveId does not get around it.
  if (tierForFamily(familyForProduct(productId))) {
    let live;
    try {
      live = await liveSubscriptions(admin, user.id);
    } catch (err) {
      logAudit({ userId: user.id, userName: profile?.email || '', action: 'Checkout failed — subscription check', targetType: 'billing', details: { error: err.message, product_id: productId } });
      return NextResponse.json({ error: 'Az előfizetés most nem ellenőrizhető. Próbáld újra.', code: 'unverifiable' }, { status: 500 });
    }
    if (live.length) {
      logAudit({ userId: user.id, userName: profile?.email || '', action: 'Checkout blocked — already subscribed', targetType: 'billing', targetId: live[0].id, details: { product_id: productId, subscription_id: live[0].id, creem_status: live[0].subscription.status } });
      return NextResponse.json({ error: 'Már van futó előfizetésed.', code: 'already_subscribed' }, { status: 409 });
    }
  }

  // A second add-on for the same collective would replace the first one, which keeps billing unseen
  if (collectiveId && familyForProduct(productId) === 'addon') {
    const { data: col } = await admin.from('collectives').select('creem_subscription_id').eq('id', collectiveId).maybeSingle();
    const recorded = col?.creem_subscription_id;
    if (recorded?.startsWith('sub_')) {
      let other;
      try { other = await fetchSubscription(recorded); } catch {
        return NextResponse.json({ error: 'Az előfizetés most nem ellenőrizhető. Próbáld újra.', code: 'unverifiable' }, { status: 500 });
      }
      if (other && !['canceled', 'expired'].includes(other.status)) {
        return NextResponse.json({ error: 'Ennek a kollektívának már van futó előfizetése.', code: 'team_already_subscribed' }, { status: 409 });
      }
    }
  }

  // No success_url on purpose: with one, Creem tries to move the whole app window away from
  // the payment sheet, the browser blocks that and the window hangs. See useCreemCheckout.
  const body = {
    product_id: productId,
    customer: { email: profile?.email || user.email },
    metadata: { userId: user.id, ...(collectiveId ? { collectiveId } : {}) },
  };

  const res = await fetch(`${creemBase()}/v1/checkouts`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': process.env.CREEM_API_KEY,
    },
    body: JSON.stringify(body),
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const msg = Array.isArray(data.message) ? data.message.join(', ') : (data.message || 'Checkout creation failed');
    console.error('[checkout] Creem error', res.status, msg, body);
    logAudit({ userId: user.id, userName: profile?.email || '', action: 'Checkout failed', targetType: 'billing', details: { error: msg, product_id: productId } });
    return NextResponse.json({ error: msg }, { status: res.status });
  }

  logAudit({ userId: user.id, userName: profile?.email || '', action: 'Checkout initiated', targetType: 'billing', details: { product_id: productId } });
  return NextResponse.json({ checkoutUrl: data.checkout_url || data.checkoutUrl, checkoutId: data.id });
}
