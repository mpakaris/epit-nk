// "Is this checkout paid?" The app asks this while the payment window is open, so that it
// does not depend on Creem redirecting, on a browser message or on the webhook arriving.
// Everything is read from Creem; the caller only names the checkout.
import { grantPlan } from '@/lib/billing';
import { writeAddonActivation, collectiveSizeFor } from '@/lib/addonActivation';
import { checkCollectiveBilling } from '@/lib/collectiveBilling';
import {
  ACTIVATABLE_STATUSES, familyForProduct, productIdOf, tierForFamily,
  verifyActivation, verifyAddonActivation,
} from '@/lib/billingPlans';
import { creemBase, fetchSubscription } from '@/lib/personalSubscription';
import { logAudit } from '@/lib/audit';

const ENDED = ['canceled', 'expired', 'paused', 'scheduled_cancel'];
const answer = (status, body) => ({ status, body });
const paid = () => answer(200, { ok: true });
const pending = (status = 202) => answer(status, { pending: true });
const refused = status => answer(status, { error: 'Checkout cannot be applied' });

export async function confirmCheckout(admin, { checkoutId, user }) {
  const audit = (action, details) => logAudit({
    userId: user.id, userName: user.email, action, targetType: 'payment', targetId: checkoutId, details,
  });

  let checkout, subscription;
  try {
    const res = await fetch(`${creemBase()}/v1/checkouts?checkout_id=${encodeURIComponent(checkoutId)}`, {
      headers: { 'x-api-key': process.env.CREEM_API_KEY },
    });
    if (!res.ok) return pending(503);
    checkout = await res.json();

    if (checkout.metadata?.userId !== user.id) {
      audit('Checkout confirmation blocked — not own checkout', {});
      return refused(403);
    }
    if (checkout.status !== 'completed') return pending();

    const id = typeof checkout.subscription === 'string' ? checkout.subscription : checkout.subscription?.id;
    subscription = id ? await fetchSubscription(id) : null;
  } catch (err) {
    console.error('[checkout confirm] Creem lookup failed:', err.message);
    return pending(503);
  }
  if (!subscription?.id) return pending();
  // An old checkout replayed later must not bring an ended plan back
  if (ENDED.includes(subscription.status)) return refused(402);
  if (!ACTIVATABLE_STATUSES.includes(subscription.status)) return pending();

  const { data: row, error: rowError } = await admin.from('subscriptions')
    .select('id').eq('creem_subscription_id', subscription.id).maybeSingle();
  if (rowError) return pending(503);

  const family = familyForProduct(productIdOf(subscription));
  const details = { subscription_id: subscription.id, product_id: productIdOf(subscription), creem_status: subscription.status };
  const input = { checkoutId, checkout, subscription, user, row, details, audit };
  if (family === 'addon') return confirmAddon(admin, input);
  if (tierForFamily(family)) return confirmPersonal(admin, input);
  return refused(409);
}

async function confirmPersonal(admin, { checkout, subscription, user, row, details, audit }) {
  const result = verifyActivation({ subscription, checkout, userId: user.id, userEmail: user.email });
  if (!result.ok) {
    audit('Checkout confirmation blocked', { ...details, reason: result.reason });
    return refused(result.status);
  }
  if (row) {
    const { data: profile } = await admin.from('profiles').select('subscription_tier').eq('id', user.id).maybeSingle();
    if (profile?.subscription_tier === tierForFamily(result.family)) return paid();
  }
  try {
    await grantPlan(admin, { userId: user.id, subscriptionId: subscription.id, family: result.family });
  } catch (err) {
    audit('Checkout confirmation failed', { ...details, error: err.message });
    return pending(503);
  }
  if (result.customerId) {
    await admin.from('profiles').update({ creem_customer_id: result.customerId }).eq('id', user.id);
  }
  audit('Plan activated at checkout', details);
  return paid();
}

async function confirmAddon(admin, { checkout, subscription, user, row, details, audit }) {
  const verdict = verifyAddonActivation({ subscription, userId: user.id, userEmail: user.email });
  const collectiveId = checkout.metadata?.collectiveId;
  if (!verdict.ok || !collectiveId) {
    audit('Checkout confirmation blocked', { ...details, reason: verdict.reason || 'no_collective' });
    return refused(verdict.status || 409);
  }

  // No subscription ID here: owning the collective today is what counts
  const access = await checkCollectiveBilling(admin, { userId: user.id, collectiveId });
  if (access === 'error') return pending(503);
  if (access === 'denied') {
    audit('Checkout confirmation blocked — not collective owner', { ...details, collective_id: collectiveId });
    return refused(403);
  }
  const { data: collective, error } = await admin.from('collectives')
    .select('status, creem_subscription_id').eq('id', collectiveId).maybeSingle();
  if (error || !collective) return pending(503);

  // Already applied once. If the collective has been frozen since, a replay must not undo that.
  const recorded = collective.creem_subscription_id;
  if (row) return recorded === subscription.id && collective.status === 'active' ? paid() : refused(409);

  if (recorded?.startsWith('sub_') && recorded !== subscription.id) {
    let other;
    try { other = await fetchSubscription(recorded); } catch { return pending(503); }
    if (other && !['canceled', 'expired'].includes(other.status)) {
      audit('Checkout confirmation blocked — collective has another subscription', { ...details, collective_id: collectiveId, other: recorded });
      return refused(409);
    }
  }

  const failure = await writeAddonActivation(admin, {
    collectiveId, subscriptionId: subscription.id, userId: user.id,
    tier: collectiveSizeFor(verdict.productId),
    periodEnd: subscription.current_period_end_date || null,
  });
  if (failure) {
    audit('Collective activation failed', { ...details, collective_id: collectiveId, error: failure });
    return pending(503);
  }
  audit('Collective activated at checkout', { ...details, collective_id: collectiveId });
  return paid();
}
