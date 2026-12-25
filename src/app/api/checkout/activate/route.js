import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { grantPlan } from '@/lib/billing';
import { verifyActivation, productIdOf } from '@/lib/billingPlans';

const CREEM_BASE = process.env.CREEM_API_KEY?.startsWith('creem_test_')
  ? 'https://test-api.creem.io'
  : 'https://api.creem.io';

/** GET from Creem. Returns null on any failure. */
async function creemGet(path) {
  try {
    const res = await fetch(`${CREEM_BASE}${path}`, { headers: { 'x-api-key': process.env.CREEM_API_KEY } });
    return res.ok ? await res.json() : null;
  } catch (err) {
    console.error('[activate] Creem lookup error:', err.message);
    return null;
  }
}

const getSubscription = id => creemGet(`/v1/subscriptions?subscription_id=${encodeURIComponent(id)}`);

const MESSAGES = {
  402: 'Az előfizetés nem aktív.',
  403: 'Ez az előfizetés nem ehhez a fiókhoz tartozik.',
  409: 'Ez a termék nem személyes előfizetés.',
  503: 'A fizetés még nem ellenőrizhető. Az előfizetés hamarosan automatikusan aktiválódik.',
};

// Fast path after checkout. It grants only what Creem confirms for this user;
// anything it cannot verify is left to the signed webhook.
export async function POST(request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { subscriptionId } = await request.json().catch(() => ({}));
  if (!subscriptionId || typeof subscriptionId !== 'string') {
    return NextResponse.json({ error: 'subscriptionId required' }, { status: 400 });
  }

  // Creem's success URL may pass a checkout session ID (ch_...) instead of sub_...
  let checkout = null;
  let subscription = null;
  if (subscriptionId.startsWith('sub_')) {
    subscription = await getSubscription(subscriptionId);
  } else {
    checkout = await creemGet(`/v1/checkouts?checkout_id=${encodeURIComponent(subscriptionId)}`);
    const sub = checkout?.status === 'completed' ? checkout.subscription : null;
    const id = typeof sub === 'string' ? sub : sub?.id;
    if (id) subscription = await getSubscription(id);
  }

  const result = verifyActivation({ subscription, checkout, userId: user.id, userEmail: user.email });
  const details = {
    subscription_id: subscription?.id || null,
    product_id: productIdOf(subscription),
    creem_status: subscription?.status || null,
  };

  if (!result.ok) {
    logAudit({ userId: user.id, userName: user.email, action: 'Activation blocked', targetType: 'payment', targetId: subscriptionId, details: { ...details, reason: result.reason } });
    return NextResponse.json({ error: MESSAGES[result.status], pending: result.status === 503 }, { status: result.status });
  }

  const admin = createAdminClient();
  let tier;
  try {
    tier = await grantPlan(admin, { userId: user.id, subscriptionId: subscription.id, family: result.family });
  } catch (err) {
    console.error('[activate] DB update failed:', err.message);
    logAudit({ userId: user.id, userName: user.email, action: 'Activation failed', targetType: 'payment', targetId: subscription.id, details: { ...details, error: err.message } });
    return NextResponse.json({ error: MESSAGES[503], pending: true }, { status: 503 });
  }

  // Customer ID comes from the verified subscription, never from the request body.
  if (result.customerId) {
    await admin.from('profiles').update({ creem_customer_id: result.customerId }).eq('id', user.id);
    // Write our user.id as external_id on the Creem customer — enables bidirectional lookup
    fetch(`${CREEM_BASE}/v1/customers`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-api-key': process.env.CREEM_API_KEY },
      body: JSON.stringify({ customer_id: result.customerId, external_id: user.id }),
    }).catch(err => console.error('[activate] failed to set Creem external_id:', err.message));
  }

  logAudit({
    entityId: null,
    userId: user.id,
    userName: user.email,
    action: tier === 'basic' ? 'Basic subscription activated' : 'Premium subscription activated',
    targetType: 'subscription',
    targetId: subscription.id,
    targetName: user.email,
    details,
  });

  return NextResponse.json({ ok: true, tier });
}
