/**
 * True when the subscription belongs to the caller: a subscriptions row of theirs, or the
 * subscription recorded for the given collective. When collectiveId is passed, the route
 * must already have verified that the caller owns that collective.
 * Fails closed: a lookup error returns false.
 */
export async function ownsSubscription(admin, { userId, subscriptionId, collectiveId = null }) {
  if (!userId || typeof subscriptionId !== 'string' || !subscriptionId) return false;

  if (collectiveId) {
    const { data: col } = await admin.from('collectives')
      .select('creem_subscription_id').eq('id', collectiveId).maybeSingle();
    if (col?.creem_subscription_id === subscriptionId) return true;
  }

  const query = admin.from('subscriptions').select('id').eq('creem_subscription_id', subscriptionId);
  const { data: row } = await (collectiveId
    ? query.eq('collective_id', collectiveId)
    : query.eq('user_id', userId)
  ).maybeSingle();
  return !!row;
}
