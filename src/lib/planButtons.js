/**
 * The personal plan someone is paying for. Only one can run at a time: checkout does
 * not end an existing one, so no second Basic or Premium checkout is offered.
 * Collective subscriptions are separate and come on top of Premium.
 * Reads the stored tier on purpose: this is about billing, not about what is unlocked.
 */
export function paidPlan(user) {
  if (user?.is_subscription_premium) return 'premium';
  return user?.subscription_tier === 'basic' ? 'basic' : null;
}
