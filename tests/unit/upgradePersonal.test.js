import { describe, it, expect, vi, beforeEach } from 'vitest';

const { state, grantPlan } = vi.hoisted(() => {
  process.env.NEXT_PUBLIC_CREEM_PREMIUM_PRODUCT_ID = 'prod_premium';
  process.env.NEXT_PUBLIC_CREEM_BASIC_PRODUCT_ID = 'prod_basic';
  return { state: {}, grantPlan: vi.fn() };
});

const admin = {
  from(table) {
    const query = {
      select: () => query, eq: () => query, in: () => query, order: () => query,
      single: async () => ({ data: { email: 'me@a.test' } }),
      then: (ok, bad) => Promise.resolve(state.dbDown
        ? { data: null, error: { message: 'down' } }
        : { data: table === 'subscriptions' ? state.rows : [], error: null }).then(ok, bad),
    };
    return query;
  },
};
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => admin }));
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: state.user } }) } }) }));
vi.mock('@/lib/audit', () => ({ logAudit: () => {} }));
vi.mock('@/lib/billing', () => ({ grantPlan }));
vi.mock('@/lib/rateLimitGlobal', () => ({ globalRateLimit: async () => ({ allowed: true }) }));

const upgrade = await import('../../src/app/api/subscriptions/upgrade-personal/route');
const checkout = await import('../../src/app/api/checkout/route');

const sub = (product, owner = 'me', status = 'active') => ({ id: 'sub_1', status, product, metadata: { userId: owner } });
let upgraded;
beforeEach(() => {
  grantPlan.mockReset();
  upgraded = [];
  Object.assign(state, {
    user: { id: 'me', email: 'me@a.test' }, dbDown: false, creem: sub('prod_basic'),
    rows: [{ creem_subscription_id: 'sub_1', product_family: 'basic', status: 'active' }],
  });
  vi.stubGlobal('fetch', vi.fn(async (url, options = {}) => {
    if (url.endsWith('/upgrade')) {
      upgraded.push(JSON.parse(options.body));
      state.creem = sub('prod_premium');
      return Response.json({});
    }
    if (url.includes('/v1/checkouts')) return Response.json({ checkout_url: 'https://pay.test' });
    return Response.json(state.creem);
  }));
});

describe('upgrade Basic to Premium', () => {
  it('changes the running subscription and grants Premium', async () => {
    const res = await upgrade.POST();
    expect(res.status).toBe(200);
    expect(upgraded).toEqual([{ product_id: 'prod_premium', update_behavior: 'proration-charge-immediately' }]);
    expect(grantPlan).toHaveBeenCalledWith(admin, { userId: 'me', subscriptionId: 'sub_1', family: 'premium' });
  });
  it.each([
    ['not signed in', () => { state.user = null; }, 401],
    ['no Basic subscription', () => { state.rows = []; }, 409],
    ['someone else\'s subscription', () => { state.creem = sub('prod_basic', 'other'); }, 403],
    ['one set to cancel', () => { state.creem = sub('prod_basic', 'me', 'scheduled_cancel'); }, 409],
    ['lookup failure', () => { state.dbDown = true; }, 500],
  ])('refuses: %s', async (_, arrange, status) => {
    arrange();
    expect((await upgrade.POST()).status).toBe(status);
    expect(upgraded).toEqual([]);
    expect(grantPlan).not.toHaveBeenCalled();
  });
});

describe('checkout with a running subscription', () => {
  const buy = body => checkout.POST(new Request('https://app.test/api/checkout', { method: 'POST', body: JSON.stringify(body) }));
  it('refuses a second personal plan', async () => {
    expect((await buy({ productId: 'prod_premium' })).status).toBe(409);
  });
  it('fails closed when it cannot check', async () => {
    state.dbDown = true;
    expect((await buy({ productId: 'prod_basic' })).status).toBe(500);
  });
  it('allows it once the old one has ended', async () => {
    state.creem = sub('prod_basic', 'me', 'canceled');
    expect((await buy({ productId: 'prod_premium' })).status).toBe(200);
  });
  it('does not stop other products, such as collective add-ons', async () => {
    expect((await buy({ productId: 'prod_small' })).status).toBe(200);
  });
});
