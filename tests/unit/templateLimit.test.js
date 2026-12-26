import { describe, it, expect } from 'vitest';
import { templateLimitBlock } from '@/lib/templateLimit';
import { pickableTemplates, BASIC_OWN_TEMPLATES } from '@/lib/templateAccess';
import { checkGate } from '@/lib/checkGate';

// Counts like the database: own, non-platform, pending suggestions excluded
const admin = (count, error = null) => {
  const q = { select: () => q, eq: () => q, neq: () => Promise.resolve({ count, error }) };
  return { from: () => q };
};
const free = { role: 'user' };
const basic = { role: 'user', subscription_tier: 'basic' };
const premium = { role: 'user', subscription_tier: 'premium' };

describe('template tiers', () => {
  it('lets Free apply default templates but not own ones', () => {
    expect(checkGate(free, 'templates_default').allowed).toBe(true);
    for (const f of ['templates_manual', 'templates_own', 'templates_duplicate']) {
      expect(checkGate(free, f).allowed).toBe(false);
    }
  });

  it('refuses Basic one template more than the limit', async () => {
    expect(await templateLimitBlock(admin(BASIC_OWN_TEMPLATES - 1), basic, 'u')).toBeNull();
    const res = await templateLimitBlock(admin(BASIC_OWN_TEMPLATES), basic, 'u');
    expect(res.status).toBe(403);
    expect((await res.json()).limit_reached).toBe(true);
  });

  it('catches parallel writes in the second check', async () => {
    expect(await templateLimitBlock(admin(BASIC_OWN_TEMPLATES), basic, 'u', { written: true })).toBeNull();
    expect((await templateLimitBlock(admin(BASIC_OWN_TEMPLATES + 1), basic, 'u', { written: true })).status).toBe(403);
  });

  it('has no limit for Premium or the superadmin, and fails closed on a count error', async () => {
    expect(await templateLimitBlock(admin(500), premium, 'u')).toBeNull();
    expect(await templateLimitBlock(admin(500), { role: 'superadmin', subscription_tier: 'basic' }, 'u')).toBeNull();
    await expect(templateLimitBlock(admin(null, { message: 'down' }), basic, 'u')).rejects.toThrow('down');
  });

  it('offers no own templates without the right, and never a pending suggestion', () => {
    const own = [{ id: 1, source: 'manual' }, { id: 2, source: 'ai_generated' }];
    expect(pickableTemplates(own, false)).toEqual([]);
    expect(pickableTemplates(own, true).map(t => t.id)).toEqual([1]);
  });
});
