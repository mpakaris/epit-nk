import { getEffectiveTier } from '@/lib/featureGates';

/** The plan to show a person: 'free' | 'basic' | 'premium' | 'trial'. Display only, never for gating. */
export function planLabel(profile, now = new Date()) {
  const tier = getEffectiveTier(profile);
  const paidPremium = profile?.role === 'superadmin' || profile?.subscription_tier === 'premium' || profile?.is_subscription_premium;
  const trialRunning = profile?.trial_ends_at && new Date(profile.trial_ends_at) > now;
  return tier === 'premium' && !paidPremium && trialRunning ? 'trial' : tier;
}
