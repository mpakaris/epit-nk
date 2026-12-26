// The one place that switches a paid collective on after a payment. Used by the Creem
// webhook and by the checkout confirmation, so that both write the same things.

/**
 * The subscriptions row is written only when the collective update succeeded: the
 * confirmation reads it as "this payment has been applied".
 * @returns {Promise<string|null>} the error message, or null
 */
export async function writeAddonActivation(admin, { collectiveId, subscriptionId, userId, tier = null, periodEnd = null }) {
  const update = { creem_subscription_id: subscriptionId, status: 'active', subscription_status: 'active' };
  if (tier) update.collective_tier = tier;
  if (periodEnd) update.subscription_period_end = periodEnd;
  const { error } = await admin.from('collectives').update(update).eq('id', collectiveId);
  if (error) return error.message;

  if (!userId) return null;
  const row = {
    user_id: userId, creem_subscription_id: subscriptionId, product_family: 'addon',
    status: 'active', collective_id: collectiveId, updated_at: new Date().toISOString(),
  };
  if (periodEnd) row.period_end = periodEnd;
  const { error: rowError } = await admin.from('subscriptions').upsert(row, { onConflict: 'creem_subscription_id' });
  return rowError?.message || null;
}

export function collectiveSizeFor(productId) {
  return {
    [process.env.NEXT_PUBLIC_CREEM_COLLECTIVE_SMALL_PRODUCT_ID]:  's',
    [process.env.NEXT_PUBLIC_CREEM_COLLECTIVE_MEDIUM_PRODUCT_ID]: 'm',
    [process.env.NEXT_PUBLIC_CREEM_COLLECTIVE_LARGE_PRODUCT_ID]:  'l',
  }[productId] || null;
}
