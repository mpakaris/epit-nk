import { describe, it, expect, vi, beforeEach } from 'vitest';

let profile;
const usage = vi.fn();

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: profile }) }) }) }),
  }),
}));
vi.mock('@/lib/aiUsage', () => ({ checkAndIncrementAiUsage: (...a) => usage(...a) }));

const { aiPromptBlock } = await import('@/lib/aiGate');
const { checkGate } = await import('@/lib/checkGate');

const user = (over) => ({ role: 'user', subscription_tier: 'free', is_subscription_premium: false, trial_ends_at: null, ...over });

beforeEach(() => { usage.mockReset(); usage.mockResolvedValue({ allowed: true, limit: 20 }); });

describe('aiPromptBlock', () => {
  it('refuses Free, Basic and unknown profiles without using quota', async () => {
    for (const p of [user(), user({ subscription_tier: 'basic' }), null]) {
      profile = p;
      expect((await aiPromptBlock('u')).status).toBe(403);
    }
    expect(usage).not.toHaveBeenCalled();
  });

  it('counts a Premium call and returns 429 at the limit', async () => {
    profile = user({ subscription_tier: 'premium' });
    expect(await aiPromptBlock('u')).toBeNull();
    expect(usage).toHaveBeenCalledTimes(1);
    usage.mockResolvedValue({ allowed: false, limit: 20 });
    expect((await aiPromptBlock('u')).status).toBe(429);
  });

  it('does not count preparation steps or superadmin', async () => {
    profile = user({ subscription_tier: 'premium' });
    expect(await aiPromptBlock('u', { count: false })).toBeNull();
    profile = user({ role: 'superadmin' });
    expect(await aiPromptBlock('u')).toBeNull();
    expect(usage).not.toHaveBeenCalled();
  });
});

describe('gate tiers', () => {
  const allowed = (tier, feature) => checkGate(user({ subscription_tier: tier }), feature).allowed;
  it('pre-check is Premium only; uploads and templates start at Basic', () => {
    expect(allowed('basic', 'pre_check')).toBe(false);
    expect(allowed('premium', 'pre_check')).toBe(true);
    for (const f of ['upload_quotes', 'templates_ai', 'templates_own', 'templates_duplicate']) {
      expect(allowed('free', f)).toBe(false);
      expect(allowed('basic', f)).toBe(true);
    }
    expect(allowed('basic', 'collective_access')).toBe(false);
  });
});
