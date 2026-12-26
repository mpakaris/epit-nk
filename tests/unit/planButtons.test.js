import { describe, it, expect } from 'vitest';
import { paidPlan } from '../../src/lib/planButtons';

describe('paidPlan', () => {
  it('blocks a second checkout for paying users, also while a trial still runs', () => {
    expect(paidPlan({ is_subscription_premium: true, subscription_tier: 'premium' })).toBe('premium');
    expect(paidPlan({ subscription_tier: 'basic', trial_ends_at: '2099-01-01' })).toBe('basic');
  });
  it('lets free, trial and expired users buy', () => {
    for (const tier of ['free', 'trial', undefined]) expect(paidPlan({ subscription_tier: tier })).toBe(null);
    expect(paidPlan(null)).toBe(null);
  });
});
