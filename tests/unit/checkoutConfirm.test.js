import { describe, it, expect, vi, beforeEach } from 'vitest';

const { state } = vi.hoisted(() => {
  process.env.NEXT_PUBLIC_CREEM_PREMIUM_PRODUCT_ID = 'prod_premium';
  process.env.NEXT_PUBLIC_CREEM_COLLECTIVE_SMALL_PRODUCT_ID = 'prod_small';
  return { state: {} };
});

const admin = {
  from(table) {
    const filters = [];
    let write = null;
    const result = () => {
      if (write) {
        const error = state.failWrite === table ? { message: 'down' } : null;
        if (!error) state.writes.push([table, write]);
        return { data: null, error };
      }
      return { data: (state.rows[table] || []).find(r => filters.every(([c, v]) => r[c] === v)) ?? null, error: null };
    };
    const query = {
      select: () => query,
      eq: (c, v) => { filters.push([c, v]); return query; },
      update: v => { write = v; return query; },
      upsert: v => { write = v; return query; },
      single: async () => result(),
      maybeSingle: async () => result(),
      then: (ok, fail) => Promise.resolve(result()).then(ok, fail),
    };
    return query;
  },
};

vi.mock('@/lib/audit', () => ({ logAudit: e => state.audit.push(e.action) }));
vi.mock('@/lib/billing', () => ({ grantPlan: vi.fn(async () => 'premium') }));

const { confirmCheckout } = await import('../../src/lib/checkoutConfirm');
const { grantPlan } = await import('../../src/lib/billing');

const COL = '11111111-1111-1111-1111-111111111111';
const confirm = () => confirmCheckout(admin, { checkoutId: 'ch_1', user: { id: 'me', email: 'me@example.test' } });

function creem({ checkout = {}, subscription = {}, others = {} } = {}) {
  const subs = {
    sub_1: { id: 'sub_1', status: 'active', product: { id: 'prod_premium' }, metadata: { userId: 'me' }, ...subscription },
    ...others,
  };
  const ch = { id: 'ch_1', status: 'completed', subscription: 'sub_1', metadata: { userId: 'me', collectiveId: COL }, ...checkout };
  vi.stubGlobal('fetch', vi.fn(async url => {
    const q = new URL(url).searchParams;
    const body = q.has('checkout_id') ? ch : subs[q.get('subscription_id')];
    return { ok: !!body, status: body ? 200 : 404, json: async () => body };
  }));
}

const addon = { product: { id: 'prod_small' } };
const myCollective = over => ({ id: COL, deleted_at: null, status: 'not_activated', creem_subscription_id: null, ...over });

beforeEach(() => {
  Object.assign(state, {
    rows: { collectives: [myCollective()], collective_members: [{ collective_id: COL, user_id: 'me', role: 'owner', status: 'active' }] },
    writes: [], audit: [], failWrite: null,
  });
  vi.clearAllMocks();
});

const nothingChanged = () => { expect(grantPlan).not.toHaveBeenCalled(); expect(state.writes).toEqual([]); };

describe('confirmCheckout, personal plan', () => {
  it('grants a paid checkout', async () => {
    creem();
    expect(await confirm()).toEqual({ status: 200, body: { ok: true } });
    expect(grantPlan).toHaveBeenCalledWith(admin, { userId: 'me', subscriptionId: 'sub_1', family: 'premium' });
  });
  it('refuses someone else\'s checkout', async () => {
    creem({ checkout: { metadata: { userId: 'other' } } });
    expect((await confirm()).status).toBe(403);
    nothingChanged();
  });
  it('refuses a checkout without an owner, whatever the email says', async () => {
    creem({ checkout: { metadata: {} }, subscription: { metadata: {}, customer: { email: 'me@example.test' } } });
    expect((await confirm()).status).toBe(403);
    nothingChanged();
  });
  it('waits while unpaid', async () => {
    creem({ checkout: { status: 'pending' } });
    expect(await confirm()).toEqual({ status: 202, body: { pending: true } });
    nothingChanged();
  });
  it('does not bring a cancelled plan back', async () => {
    creem({ subscription: { status: 'canceled' } });
    expect((await confirm()).status).toBe(402);
    nothingChanged();
  });
  it('writes nothing when already applied', async () => {
    creem();
    state.rows.subscriptions = [{ id: 1, creem_subscription_id: 'sub_1' }];
    state.rows.profiles = [{ id: 'me', subscription_tier: 'premium' }];
    expect((await confirm()).status).toBe(200);
    nothingChanged();
  });
});

describe('confirmCheckout, collective add-on', () => {
  it('activates the collective of the owner', async () => {
    creem({ subscription: addon });
    expect((await confirm()).status).toBe(200);
    expect(state.writes.map(([t]) => t)).toEqual(['collectives', 'subscriptions']);
    expect(state.writes[0][1]).toMatchObject({ status: 'active', creem_subscription_id: 'sub_1', collective_tier: 's' });
  });
  it('refuses a former owner', async () => {
    creem({ subscription: addon });
    state.rows.collective_members = [];
    state.rows.collectives = [myCollective({ creem_subscription_id: 'sub_1' })];
    expect((await confirm()).status).toBe(403);
    nothingChanged();
  });
  it('does not unfreeze a collective by replaying its old checkout', async () => {
    creem({ subscription: addon });
    state.rows.collectives = [myCollective({ status: 'frozen', creem_subscription_id: 'sub_1' })];
    state.rows.subscriptions = [{ id: 1, creem_subscription_id: 'sub_1' }];
    expect((await confirm()).status).toBe(409);
    nothingChanged();
  });
  it('does not replace a newer running subscription', async () => {
    creem({ subscription: addon, others: { sub_2: { id: 'sub_2', status: 'active' } } });
    state.rows.collectives = [myCollective({ status: 'active', creem_subscription_id: 'sub_2' })];
    expect((await confirm()).status).toBe(409);
    nothingChanged();
  });
  it('is not recorded as applied when the collective update fails', async () => {
    creem({ subscription: addon });
    state.failWrite = 'collectives';
    expect((await confirm()).status).toBe(503);
    expect(state.writes).toEqual([]);
  });
});
