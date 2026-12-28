// Pure billing rules: Creem product -> plan, and which tier a user keeps.
// No DB or network here so that it can be unit tested (tests/unit/billing.test.js).

/** Statuses of a `subscriptions` row that still give access. */
export const LIVE_STATUSES = ['active', 'trialing', 'scheduled_cancel', 'past_due'];
/** Creem subscription statuses that may activate a plan. */
export const ACTIVATABLE_STATUSES = ['active', 'trialing', 'paid'];
/** `subscriptions.product_family` values that belong to the user's own plan. */
export const PERSONAL_FAMILIES = ['premium', 'bundle', 'basic'];

const RANK = { free: 0, basic: 1, premium: 2 };

/** @returns {'premium'|'basic'|'addon'|'unknown'} */
export function familyForProduct(productId) {
  if (!productId) return 'unknown';
  if (productId === process.env.NEXT_PUBLIC_CREEM_PREMIUM_PRODUCT_ID) return 'premium';
  if (productId === process.env.NEXT_PUBLIC_CREEM_BASIC_PRODUCT_ID) return 'basic';
  if ([
    process.env.NEXT_PUBLIC_CREEM_COLLECTIVE_SMALL_PRODUCT_ID,
    process.env.NEXT_PUBLIC_CREEM_COLLECTIVE_MEDIUM_PRODUCT_ID,
    process.env.NEXT_PUBLIC_CREEM_COLLECTIVE_LARGE_PRODUCT_ID,
  ].includes(productId)) return 'addon';
  return 'unknown';
}

/** Product ID of a Creem object. `product` is an object or a bare ID depending on the payload. */
export function productIdOf(obj) {
  const product = obj?.product;
  return obj?.product_id
    || (typeof product === 'string' ? product : product?.id)
    || obj?.checkout?.product_id
    || null;
}

export function tierForFamily(family) {
  if (family === 'premium' || family === 'bundle') return 'premium';
  if (family === 'basic') return 'basic';
  return null;
}

/**
 * Highest tier given by the user's subscription rows.
 * @param {Array}  rows - { creem_subscription_id, product_family, status, period_end }
 * @param {object} opts
 * @param {string} [opts.excludeId]           - the subscription the current event is about
 * @param {boolean} [opts.countPlaceholders]  - count `ch_` (checkout ID) rows
 */
export function tierFromRows(rows, { excludeId, countPlaceholders = false, now = new Date() } = {}) {
  let tier = 'free';
  for (const row of rows || []) {
    const id = row.creem_subscription_id;
    if (excludeId && id === excludeId) continue;
    // `ch_` rows are never updated by later subscription events, so they can be stale.
    if (!countPlaceholders && id?.startsWith('ch_')) continue;
    if (!LIVE_STATUSES.includes(row.status)) continue;
    if (row.status === 'scheduled_cancel' && row.period_end && new Date(row.period_end) < now) continue;
    const rowTier = tierForFamily(row.product_family);
    if (rowTier && RANK[rowTier] > RANK[tier]) tier = rowTier;
  }
  return tier;
}

/** Tier to write when a payment for `family` is confirmed. */
export function tierAfterGrant({ family, subscriptionId, currentTier, rows }) {
  const granted = tierForFamily(family);
  if (!granted) return null;
  // Basic never pushes a Premium user down while another Premium subscription is live.
  if (granted === 'basic' && currentTier === 'premium'
      && tierFromRows(rows, { excludeId: subscriptionId }) === 'premium') return 'premium';
  return granted;
}

/**
 * What to do when a personal subscription ends.
 * @returns {{ action: 'ignore' } | { action: 'keep'|'basic'|'free', endedFamily: string }}
 *   ignore - we cannot tell what ended; change nothing
 *   keep   - another Premium subscription is live
 */
export function revokeDecision({ family, subscriptionId, rows, now }) {
  if (!subscriptionId) return { action: 'ignore' };
  let endedFamily = family;
  if (!tierForFamily(endedFamily)) {
    endedFamily = (rows || []).find(r => r.creem_subscription_id === subscriptionId)?.product_family;
  }
  if (!tierForFamily(endedFamily)) return { action: 'ignore' };
  const left = tierFromRows(rows, {
    excludeId: subscriptionId,
    // Ending a Basic plan must not strip Premium that is only recorded as a placeholder.
    countPlaceholders: tierForFamily(endedFamily) === 'basic',
    now,
  });
  return { action: left === 'premium' ? 'keep' : left, endedFamily };
}

/**
 * Whether cancelling a personal plan must also cancel the user's paid collectives.
 * Basic does only when nothing else is left; Premium (and an unknown plan) always does.
 */
export function cancelCascades({ family, subscriptionId, rows, now }) {
  if (family !== 'basic') return true;
  return revokeDecision({ family, subscriptionId, rows, now }).action === 'free';
}

/** @returns {null | { status: number, reason: string }} null when the subscription is the caller's. */
function verifyOwner({ subscription, checkout, userId, userEmail }) {
  const owners = [subscription.metadata?.userId, checkout?.metadata?.userId].filter(Boolean);
  if (owners.some(id => id !== userId)) return { status: 403, reason: 'owner_mismatch' };
  if (owners.length) return null;
  const email = subscription.customer?.email?.toLowerCase();
  if (!email || !userEmail) return { status: 503, reason: 'owner_unverifiable' };
  return email === userEmail.toLowerCase() ? null : { status: 403, reason: 'owner_mismatch' };
}

/**
 * Decides whether /api/collectives/activate may create a paid collective. Fails closed.
 * @returns {{ ok: true, productId } | { ok: false, status: number, reason: string }}
 */
export function verifyAddonActivation({ subscription, userId, userEmail }) {
  const fail = (status, reason) => ({ ok: false, status, reason });
  if (!subscription?.id) return fail(503, 'subscription_unresolved');
  const ownership = verifyOwner({ subscription, userId, userEmail });
  if (ownership) return fail(ownership.status, ownership.reason);
  if (!ACTIVATABLE_STATUSES.includes(subscription.status)) return fail(402, 'not_active');
  const productId = productIdOf(subscription);
  if (familyForProduct(productId) !== 'addon') return fail(409, 'not_an_addon');
  return { ok: true, productId };
}

/**
 * Decides whether /api/checkout/activate may grant a plan. Fails closed.
 * `subscription` and `checkout` must come from the Creem API, never from the client.
 *
 * @returns {{ ok: true, family, customerId } | { ok: false, status: number, reason: string }}
 *   status 503 = could not verify (the webhook will still grant), 403 = someone else's,
 *   402 = not paid, 409 = not a personal plan.
 */
export function verifyActivation({ subscription, checkout, userId, userEmail }) {
  const fail = (status, reason) => ({ ok: false, status, reason });
  if (!subscription?.id) return fail(503, 'subscription_unresolved');

  const ownership = verifyOwner({ subscription, checkout, userId, userEmail });
  if (ownership) return fail(ownership.status, ownership.reason);

  if (!ACTIVATABLE_STATUSES.includes(subscription.status)) return fail(402, 'not_active');

  const family = familyForProduct(productIdOf(subscription));
  if (!tierForFamily(family)) return fail(409, 'not_a_personal_plan');

  const customer = subscription.customer;
  return { ok: true, family, customerId: (typeof customer === 'string' ? customer : customer?.id) || null };
}
