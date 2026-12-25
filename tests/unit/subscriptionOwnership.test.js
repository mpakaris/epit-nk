import { describe, it, expect } from 'vitest';
import { ownsSubscription } from '../../src/lib/subscriptionOwnership';

const rows = {
  collectives: [{ id: 'c1', creem_subscription_id: 'sub_col' }],
  subscriptions: [{ id: 1, creem_subscription_id: 'sub_mine', user_id: 'u1', collective_id: null }],
};

const admin = {
  from(table) {
    const filters = [];
    const query = {
      select: () => query,
      eq: (col, val) => { filters.push([col, val]); return query; },
      maybeSingle: async () => ({ data: rows[table].find(r => filters.every(([c, v]) => r[c] === v)) ?? null }),
    };
    return query;
  },
};

describe('ownsSubscription', () => {
  it('accepts the caller\'s own personal subscription', async () => {
    expect(await ownsSubscription(admin, { userId: 'u1', subscriptionId: 'sub_mine' })).toBe(true);
  });
  it('rejects someone else\'s subscription', async () => {
    expect(await ownsSubscription(admin, { userId: 'u2', subscriptionId: 'sub_mine' })).toBe(false);
  });
  it('accepts the collective\'s recorded subscription', async () => {
    expect(await ownsSubscription(admin, { userId: 'u1', subscriptionId: 'sub_col', collectiveId: 'c1' })).toBe(true);
  });
  it('rejects a foreign ID sent with an owned collective', async () => {
    expect(await ownsSubscription(admin, { userId: 'u2', subscriptionId: 'sub_mine', collectiveId: 'c1' })).toBe(false);
  });
});
