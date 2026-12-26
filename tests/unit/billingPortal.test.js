import { describe, it, expect, vi, beforeEach } from 'vitest';

const ME = '11111111-1111-1111-1111-111111111111';
const OTHER = '22222222-2222-2222-2222-222222222222';
const state = {};

const admin = {
  from(table) {
    const filters = [];
    let write = null;
    const result = () => {
      if (state.dbDown === table) return { data: null, error: { message: 'down' } };
      if (write) { state.writes.push(write); return { data: null, error: null }; }
      return { data: (state.rows[table] || []).filter(r => filters.every(f => f(r))), error: null };
    };
    const query = {
      select: () => query,
      order: () => query,
      eq: (c, v) => { filters.push(r => r[c] === v); return query; },
      in: (c, v) => { filters.push(r => v.includes(r[c])); return query; },
      update: v => { write = v; return query; },
      then: (ok, fail) => Promise.resolve(result()).then(ok, fail),
    };
    return query;
  },
};

vi.mock('@/lib/audit', () => ({ logAudit: () => {} }));
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: state.user } }) } }) }));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => admin }));

const { GET } = await import('../../src/app/api/billing/portal/route');

function creem({ customer, subscription, status = 200 } = {}) {
  vi.stubGlobal('fetch', vi.fn(async url => {
    const u = new URL(url);
    let body = null;
    if (u.pathname === '/v1/customers/billing') body = { customer_portal_link: 'https://portal.test' };
    else if (u.pathname === '/v1/customers') body = customer;
    else if (u.pathname === '/v1/subscriptions') body = subscription;
    const code = body ? status : 404;
    return { ok: code === 200, status: code, json: async () => body };
  }));
}

const customer = over => ({ id: 'cust_1', object: 'customer', email: 'me@example.test', metadata: { userId: ME }, ...over });
const calls = path => fetch.mock.calls.filter(([url]) => new URL(url).pathname === path);
const profile = (id, over) => ({ id, creem_customer_id: null, deleted_at: null, ...over });
const subRow = { user_id: ME, creem_subscription_id: 'sub_1', product_family: 'basic', status: 'active' };

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  Object.assign(state, {
    user: { id: ME, email: 'me@example.test', email_confirmed_at: '2026-01-01' },
    rows: { profiles: [profile(ME, { email: 'someone-else@example.test' })], subscriptions: [] },
    writes: [],
    dbDown: null,
  });
});

async function refused(status = 404) {
  const res = await GET();
  expect(res.status).toBe(status);
  expect(calls('/v1/customers/billing')).toHaveLength(0);
  expect(state.writes).toHaveLength(0);
}

describe('billing portal', () => {
  it('needs a signed-in user', async () => {
    creem({ customer: customer() });
    state.user = null;
    await refused(401);
  });

  it('does not look up an unconfirmed address', async () => {
    creem({ customer: customer() });
    state.user.email_confirmed_at = null;
    await refused();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('asks Creem for the sign-in address, not the one on the profile', async () => {
    creem({ customer: customer() });
    await GET();
    expect(new URL(calls('/v1/customers')[0][0]).searchParams.get('email')).toBe('me@example.test');
  });

  it.each([
    ['metadata names another account', { metadata: { userId: OTHER } }, profile(OTHER)],
    ['external_id names another account', { metadata: {}, external_id: OTHER }, profile(OTHER)],
    ['another account has the customer stored', { metadata: {} }, profile(OTHER, { creem_customer_id: 'cust_1' })],
  ])('refuses when %s', async (_, over, other) => {
    creem({ customer: customer(over) });
    state.rows.profiles.push(other);
    await refused();
  });

  it('refuses a customer with a different address, or a list', async () => {
    creem({ customer: customer({ email: 'other@example.test' }) });
    await refused();
    creem({ customer: { data: [customer(), customer({ id: 'cust_2' })] } });
    await refused();
  });

  it('refuses, not allows, when the owner cannot be checked', async () => {
    creem({ customer: customer() });
    state.dbDown = 'profiles';
    await refused(502);
  });

  it('reports a Creem failure as a failure', async () => {
    creem({ customer: customer(), status: 500 });
    await refused(502);
  });

  it('ignores a subscription that names another user', async () => {
    creem({ subscription: { id: 'sub_1', customer: 'cust_9', metadata: { userId: OTHER } } });
    state.rows.subscriptions = [subRow];
    await refused();
  });

  it.each([
    ['its own metadata', {}, []],
    ['no metadata', { metadata: undefined }, []],
    ['a deleted former account', { metadata: { userId: OTHER } }, [profile(OTHER, { deleted_at: '2026-01-01' })]],
    ['a former account that is gone', { metadata: { userId: OTHER } }, []],
  ])('opens on an email match with %s, without storing it', async (_, over, others) => {
    creem({ customer: customer(over) });
    state.rows.profiles.push(...others);
    const res = await GET();
    expect(await res.json()).toEqual({ portalUrl: 'https://portal.test' });
    expect(state.writes).toHaveLength(0);
  });

  it('stores the customer found through the own subscription', async () => {
    creem({ subscription: { id: 'sub_1', customer: 'cust_1', metadata: { userId: ME } } });
    state.rows.subscriptions = [subRow];
    expect((await GET()).status).toBe(200);
    expect(state.writes).toEqual([{ creem_customer_id: 'cust_1' }]);
  });
});
