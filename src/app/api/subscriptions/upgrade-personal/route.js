import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { grantPlan } from '@/lib/billing';
import { familyForProduct, productIdOf, verifyActivation } from '@/lib/billingPlans';
import { fetchSubscription, liveSubscriptions, upgradeSubscription } from '@/lib/personalSubscription';
import { globalRateLimit } from '@/lib/rateLimitGlobal';

const fail = (status, error, code) => NextResponse.json({ error, code }, { status });

// POST: change the caller's Basic subscription to Premium. Takes no input: the
// subscription and the product are decided here, so nothing can be pointed elsewhere.
export async function POST() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail(401, 'Unauthorized');

  const { allowed } = await globalRateLimit(`upgrade-personal:${user.id}`, { limit: 5, windowSec: 3600 });
  if (!allowed) return fail(429, 'Túl sok kérés.', 'rate_limited');

  const productId = process.env.NEXT_PUBLIC_CREEM_PREMIUM_PRODUCT_ID;
  if (!productId) return fail(500, 'Fizetési rendszer nincs konfigurálva.');

  const audit = (action, subscriptionId, details) => logAudit({
    userId: user.id, userName: user.email, action, targetType: 'payment', targetId: subscriptionId,
    details: { product_id: productId, subscription_id: subscriptionId, ...details },
  });

  const admin = createAdminClient();
  let live;
  try {
    live = await liveSubscriptions(admin, user.id);
  } catch (err) {
    audit('Upgrade failed — lookup', null, { error: err.message });
    return fail(500, 'Az előfizetés most nem ellenőrizhető. Próbáld újra.', 'unverifiable');
  }

  if (live.some(s => s.family !== 'basic')) return fail(409, 'Már van Prémium előfizetésed.', 'already_subscribed');
  const basic = live[0];
  if (!basic) return fail(409, 'Nem találtuk az Alap előfizetésedet. Írj nekünk: info@okosszaki.hu', 'no_basic');

  // Refuses someone else's subscription and one that is not paid up (also one set to cancel)
  const check = verifyActivation({ subscription: basic.subscription, userId: user.id, userEmail: user.email });
  if (!check.ok) {
    audit('Upgrade blocked', basic.id, { reason: check.reason, creem_status: basic.subscription.status });
    return fail(check.status === 403 ? 403 : 409, 'Ez az előfizetés most nem módosítható. Írj nekünk: info@okosszaki.hu', 'not_changeable');
  }

  const res = await upgradeSubscription(basic.id, productId);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const message = Array.isArray(body.message) ? body.message.join(', ') : (body.message || '');
    audit('Upgrade failed', basic.id, { creem_status: res.status, error: message });
    return fail(502, 'A csomagváltás nem sikerült. Próbáld újra később.', 'upgrade_failed');
  }

  // Grant only what Creem now shows; otherwise the webhook does it once the payment is through
  try {
    const after = await fetchSubscription(basic.id);
    if (after?.status === 'active' && familyForProduct(productIdOf(after)) === 'premium') {
      await grantPlan(admin, { userId: user.id, subscriptionId: basic.id, family: 'premium' });
      audit('Upgraded Basic to Premium', basic.id, { creem_status: after.status });
      return NextResponse.json({ ok: true, tier: 'premium' });
    }
    audit('Upgrade sent — waiting for Creem', basic.id, { creem_status: after?.status });
  } catch (err) {
    audit('Upgrade sent — grant failed', basic.id, { error: err.message });
  }
  return NextResponse.json({ ok: true, pending: true }, { status: 202 });
}
