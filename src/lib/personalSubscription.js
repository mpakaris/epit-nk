// The user's own running Basic or Premium subscription, as Creem sees it.
// Collective add-ons are not personal: any number of them can run beside Premium.
import { LIVE_STATUSES, PERSONAL_FAMILIES } from '@/lib/billingPlans';

export const creemBase = () => process.env.CREEM_API_KEY?.startsWith('creem_test_')
  ? 'https://test-api.creem.io'
  : 'https://api.creem.io';

/** Creem's copy of a subscription. null when Creem does not know it; throws when it cannot be asked. */
export async function fetchSubscription(id) {
  const res = await fetch(`${creemBase()}/v1/subscriptions?subscription_id=${encodeURIComponent(id)}`, {
    headers: { 'x-api-key': process.env.CREEM_API_KEY },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Creem subscription lookup failed: ${res.status}`);
  return res.json();
}

export function upgradeSubscription(id, productId) {
  return fetch(`${creemBase()}/v1/subscriptions/${encodeURIComponent(id)}/upgrade`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': process.env.CREEM_API_KEY },
    body: JSON.stringify({ product_id: productId, update_behavior: 'proration-charge-immediately' }),
  });
}

/**
 * Personal subscriptions that Creem still bills. Throws when that cannot be checked.
 * `ch_` rows are checkout IDs that are never updated, and granted plans have no ID: both are skipped.
 * @returns {Promise<Array<{ id, family, subscription }>>} newest first
 */
export async function liveSubscriptions(admin, userId) {
  const { data, error } = await admin.from('subscriptions')
    .select('creem_subscription_id, product_family, status')
    .eq('user_id', userId)
    .in('product_family', PERSONAL_FAMILIES)
    .in('status', LIVE_STATUSES)
    .order('updated_at', { ascending: false });
  if (error) throw new Error(`subscription lookup failed: ${error.message}`);

  const live = [];
  for (const row of data || []) {
    const id = row.creem_subscription_id;
    if (!id?.startsWith('sub_')) continue;
    const subscription = await fetchSubscription(id);
    // Also 'paid' and 'unpaid': anything Creem has not ended can still be charged
    if (!subscription || ['canceled', 'expired'].includes(subscription.status)) continue;
    live.push({ id, family: row.product_family, subscription });
  }
  return live;
}
