const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * May a payment be applied to this collective?
 * Allowed for its active owner. When subscriptionId is passed (webhook), also allowed if the
 * collective already records that subscription, so that renewals keep working.
 * A deleted or unknown collective is always denied.
 * @returns {Promise<'allowed'|'denied'|'error'>} 'error': the lookup failed, retry later
 */
export async function checkCollectiveBilling(admin, { userId, collectiveId, subscriptionId = null }) {
  if (typeof collectiveId !== 'string' || !UUID.test(collectiveId)) return 'denied';

  const { data: col, error } = await admin.from('collectives')
    .select('deleted_at, creem_subscription_id').eq('id', collectiveId).maybeSingle();
  if (error) return 'error';
  if (!col || col.deleted_at) return 'denied';
  if (subscriptionId && col.creem_subscription_id === subscriptionId) return 'allowed';
  if (!userId) return 'denied';

  const { data: owner, error: memberError } = await admin.from('collective_members')
    .select('role')
    .eq('collective_id', collectiveId)
    .eq('user_id', userId)
    .eq('role', 'owner')
    .eq('status', 'active')
    .maybeSingle();
  if (memberError) return 'error';
  return owner ? 'allowed' : 'denied';
}
