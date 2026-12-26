// Server side of the billing rules: writes plan changes to the database.
// Shared by the Creem webhook and /api/checkout/activate.
import { logAudit } from '@/lib/audit';
import { alertOwner } from '@/lib/alertOwner';
import { applyDowngradeLock, clearDowngradeLock, freezeInclusiveCollective } from '@/lib/downgradeLock';
import { getEffectiveTier } from '@/lib/featureGates';
import { PERSONAL_FAMILIES, revokeDecision, tierAfterGrant } from '@/lib/billingPlans';

async function loadState(admin, userId) {
  const [profileRes, rowsRes] = await Promise.all([
    admin.from('profiles').select('role, subscription_tier, trial_ends_at').eq('id', userId).single(),
    admin.from('subscriptions')
      .select('creem_subscription_id, product_family, status, period_end')
      .eq('user_id', userId)
      .in('product_family', PERSONAL_FAMILIES),
  ]);
  const error = profileRes.error || rowsRes.error;
  if (error) throw new Error(`billing state lookup failed: ${error.message}`);
  return { profile: profileRes.data, rows: rowsRes.data || [] };
}

/**
 * Grants the plan of a verified payment. Throws when the profile could not be written.
 * @returns {Promise<'basic'|'premium'>} the tier that was written
 */
export async function grantPlan(admin, { userId, subscriptionId, family, periodEnd = null }) {
  const { profile, rows } = await loadState(admin, userId);
  const tier = tierAfterGrant({ family, subscriptionId, currentTier: profile.subscription_tier, rows });
  if (!tier) throw new Error(`not a personal plan: ${family}`);

  // A failed row write must not cost a paying customer the plan (e.g. migration 213 missing).
  if (subscriptionId) {
    const row = {
      user_id: userId, creem_subscription_id: subscriptionId, product_family: family,
      status: 'active', updated_at: new Date().toISOString(),
    };
    if (periodEnd) row.period_end = periodEnd;
    const { error } = await admin.from('subscriptions').upsert(row, { onConflict: 'creem_subscription_id' });
    if (error) {
      console.error('[billing] subscription row write failed:', error.message);
      logAudit({ userId, action: 'Subscription row write failed', targetType: 'subscription', targetId: subscriptionId, details: { family, error: error.message } });
      // Without the row the plan cannot be changed or cancelled, and could be bought twice
      await alertOwner('Payment taken but the subscription was not recorded', { error });
    }
  }

  const update = tier === 'basic'
    ? { subscription_tier: 'basic', is_subscription_premium: false }
    : { subscription_tier: 'premium' };
  const { error } = await admin.from('profiles').update(update).eq('id', userId);
  if (error) throw new Error(error.message);

  await clearDowngradeLock(userId, admin, `${tier}_granted`);
  // The inclusive collective is Premium only. An unexpired trial keeps it.
  if (tier === 'basic' && getEffectiveTier({ ...profile, ...update }) !== 'premium') {
    await freezeInclusiveCollective(userId, admin);
  }
  return tier;
}

/**
 * A personal subscription ended. Downgrades only as far as the remaining subscriptions require.
 * Paid collectives are handled by the caller, and only for the 'free' result.
 * @returns {Promise<'ignore'|'keep'|'basic'|'free'|'trial'>} 'trial': the trial still gives Premium
 */
export async function endPlan(admin, { userId, subscriptionId, family }) {
  const { profile, rows } = await loadState(admin, userId);
  const { action, endedFamily } = revokeDecision({ family, subscriptionId, rows });

  if (action === 'ignore') {
    logAudit({ userId, action: 'Subscription end ignored — plan unknown', targetType: 'subscription', targetId: subscriptionId, details: { family } });
    return 'ignore';
  }

  const { error: rowError } = await admin.from('subscriptions')
    .update({ status: 'canceled', updated_at: new Date().toISOString() })
    .eq('user_id', userId)
    .eq('creem_subscription_id', subscriptionId);
  if (rowError) console.error('[billing] subscription cancel write failed:', rowError.message);

  if (action === 'keep') {
    logAudit({ userId, action: 'Subscription ended — another Premium subscription is active', targetType: 'subscription', targetId: subscriptionId, details: { ended: endedFamily } });
    return 'keep';
  }

  const update = { subscription_tier: action, is_subscription_premium: false };
  // Ending Premium ends any leftover trial too. Ending Basic leaves a running trial alone.
  if (endedFamily !== 'basic') update.trial_ends_at = null;

  const { error } = await admin.from('profiles').update(update).eq('id', userId);
  logAudit({ userId, action: error ? 'Plan revoke failed' : (action === 'basic' ? 'Premium revoked — Basic remains' : (endedFamily === 'basic' ? 'Basic revoked' : 'Premium revoked')), targetType: 'subscription', targetId: subscriptionId, details: { new_tier: action, ...(error ? { error: error.message } : {}) } });
  if (error) throw new Error(error.message);

  if (getEffectiveTier({ ...profile, ...update }) === 'premium') return 'trial';

  if (action === 'free') await applyDowngradeLock(userId, admin);
  else await freezeInclusiveCollective(userId, admin);
  return action;
}
