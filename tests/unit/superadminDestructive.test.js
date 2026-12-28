import { describe, it, expect, vi, beforeEach } from 'vitest';

const state = {};

// A tiny query builder over in-memory rows; writes are recorded, not applied
function from(table) {
  const filters = [];
  let op = 'select';
  const rows = () => (state.tables[table] || []).filter(r => filters.every(f => f(r)));
  const result = () => {
    if (op !== 'select') { state.writes.push(`${op} ${table}`); return { error: state.failing === table ? { message: 'nope' } : null }; }
    return { data: rows(), error: null };
  };
  const q = {
    select: () => q,
    eq: (k, v) => { filters.push(r => r[k] === v); return q; },
    neq: (k, v) => { filters.push(r => r[k] !== v); return q; },
    in: (k, v) => { filters.push(r => v.includes(r[k])); return q; },
    is: (k, v) => { filters.push(r => (r[k] ?? null) === v); return q; },
    lt: () => q,
    not: (k) => { filters.push(r => r[k] != null); return q; },
    order: () => q,
    update: () => { op = 'update'; return q; },
    delete: () => { op = 'delete'; return q; },
    insert: () => { op = 'insert'; return q; },
    single: async () => ({ data: rows()[0] || null }),
    maybeSingle: async () => ({ data: rows()[0] || null }),
    then: (resolve, reject) => Promise.resolve(result()).then(resolve, reject),
  };
  return q;
}
const admin = {
  from,
  auth: { admin: { deleteUser: async () => { state.writes.push('delete auth'); return {}; }, getUserById: async () => ({ data: {} }) } },
  storage: { from: () => ({ list: async () => ({ data: [] }), remove: async () => ({}) }) },
};
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => admin }));
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: 'sa' } } }) } }) }));
vi.mock('@/lib/audit', () => ({ logAudit: async () => {} }));
vi.mock('@/lib/r2', () => ({ deleteFromR2: async () => {}, r2PublicUrl: key => key }));
vi.mock('@/lib/softDeleteUser', () => ({ softDeleteUser: async id => { state.deleted.push(id); } }));
vi.mock('@/lib/downgradeLock', () => ({ applyDowngradeLock: async () => {}, clearDowngradeLock: async () => {}, freezeInclusiveCollective: async () => {}, unfreezeInclusiveCollective: async () => {} }));

const { POST: execute } = await import('../../src/app/api/superadmin/execute-deletions/route');
const { DELETE: erase } = await import('../../src/app/api/superadmin/total-recall/route');
const { POST: repairAuth } = await import('../../src/app/api/superadmin/repair-auth-user/route');
const { PATCH: plan } = await import('../../src/app/api/superadmin/subscriptions/route');
const { cancelPaidSubscriptions } = await import('@/lib/creemCancel');

const req = body => new Request('http://test/x', { method: 'POST', body: JSON.stringify(body) });
const creem = (ok, message = '') => vi.stubGlobal('fetch', vi.fn(async () => Response.json({ message }, { status: ok ? 200 : 400 })));

beforeEach(() => {
  Object.assign(state, {
    writes: [], deleted: [], failing: null,
    tables: {
      profiles: [
        { id: 'sa', role: 'superadmin', email: 'sa@x.test' },
        { id: 'u1', role: 'user', email: 'a_b@x.test', scheduled_deletion_at: '2026-01-01' },
        { id: 'u2', role: 'user', email: 'aXb@x.test', scheduled_deletion_at: null },
      ],
      subscriptions: [{ user_id: 'u1', creem_subscription_id: 'sub_1', status: 'active', product_family: 'premium' }],
    },
  });
  creem(true);
});

const actions = { execute, erase, repairAuth };

describe.each(Object.keys(actions))('%s hits only the account that was meant', (name) => {
  const send = body => actions[name](req(body));
  it('refuses a missing email or id', async () => {
    for (const body of [{}, { userId: 'u1' }, { userId: 'u1', email: null }, { email: 'a_b@x.test' }]) {
      expect((await send(body)).status).toBe(400);
    }
  });
  it('refuses an email that is not this account, wildcards included', async () => {
    expect((await send({ userId: 'u2', email: 'a_b@x.test' })).status).toBe(409);
  });
  it('refuses a superadmin', async () => {
    expect((await send({ userId: 'sa', email: 'sa@x.test' })).status).toBe(403);
  });
  it('writes nothing when refusing', async () => {
    await send({ userId: 'u2', email: 'other@x.test' });
    expect([state.writes, state.deleted]).toEqual([[], []]);
  });
});

describe('deletion', () => {
  it('deletes the one account asked for', async () => {
    expect((await execute(req({ userId: 'u2', email: 'aXb@x.test' }))).status).toBe(200);
    expect(state.deleted).toEqual(['u2']);
  });
  it('runs the waiting list only when asked for by name', async () => {
    await execute(req({ allDue: true }));
    expect(state.deleted).toEqual(['u1']);
  });
});

describe('paid subscriptions', () => {
  it('stops an erase when Creem refuses', async () => {
    creem(false, 'server error');
    expect((await erase(req({ userId: 'u1', email: 'a_b@x.test' }))).status).toBe(502);
    expect(state.writes).toEqual([]);
  });
  it('stops a plan change when Creem refuses', async () => {
    creem(false, 'server error');
    expect((await plan(req({ userId: 'u1', tier: 'free' }))).status).toBe(502);
    expect(state.writes).toEqual([]);
  });
  it('refuses a plan change on a superadmin', async () => {
    expect((await plan(req({ userId: 'sa', tier: 'free' }))).status).toBe(403);
  });
  it('accepts an already canceled subscription', async () => {
    creem(false, 'Subscription already canceled');
    await expect(cancelPaidSubscriptions(admin, 'u1')).resolves.toBeUndefined();
  });
  it('treats a lone checkout id as not canceled', async () => {
    state.tables.subscriptions[0].creem_subscription_id = 'ch_1';
    await expect(cancelPaidSubscriptions(admin, 'u1')).rejects.toThrow('ch_1');
  });
  it('cancels the teams an account owns', async () => {
    state.tables.collective_members = [{ user_id: 'u2', role: 'owner', collective_id: 't' }];
    state.tables.collectives = [{ id: 't', creem_subscription_id: 'sub_team', subscription_status: 'active' }];
    await cancelPaidSubscriptions(admin, 'u2');
    expect(fetch.mock.calls[0][0]).toContain('sub_team/cancel');
  });
});

describe('erase', () => {
  it('does not report success when the profile cannot be removed', async () => {
    state.failing = 'profiles';
    const res = await erase(req({ userId: 'u2', email: 'aXb@x.test' }));
    expect(res.status).toBe(500);
    expect(state.writes).not.toContain('delete auth');
  });
});
