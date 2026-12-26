import { describe, it, expect, vi, beforeEach } from 'vitest';
import { diagnoseUser } from '@/lib/userDiagnosis';
import { fetchAll } from '@/lib/superadminData';

const state = {};
const admin = {
  from: (table) => {
    let id;
    const query = {
      select: () => query,
      eq: (_, v) => { id = v; return query; },
      single: async () => ({ data: { role: state.role, display_name: 'X' } }),
      maybeSingle: async () => ({ data: table === 'profiles' ? state.profiles[id] || null : null }),
    };
    return query;
  },
};
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => admin }));
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: state.user } }) } }) }));
vi.mock('@/lib/audit', () => ({ logAudit: async e => { state.audit.push(e); } }));
vi.mock('@/lib/downgradeLock', () => ({ clearDowngradeLock: async () => { state.done.push('unlock'); }, unfreezeInclusiveCollective: async () => {} }));
vi.mock('@/lib/seedPersonalDocs', () => ({ seedPersonalDocs: async () => ({ failed: [] }) }));

const routes = {
  overview: await import('../../src/app/api/superadmin/overview/route'),
  money: await import('../../src/app/api/superadmin/money/route'),
  users: await import('../../src/app/api/superadmin/users/route'),
  user: await import('../../src/app/api/superadmin/users/[id]/route'),
  portals: await import('../../src/app/api/superadmin/portals/route'),
  aiCalls: await import('../../src/app/api/superadmin/ai-calls/route'),
};
const { POST: repair } = await import('../../src/app/api/superadmin/users/[id]/repair/route');

const context = { params: Promise.resolve({ id: 'u1' }) };
const run = (fix) => repair(new Request('http://test/x', { method: 'POST', body: JSON.stringify({ fix }) }), context);

beforeEach(() => Object.assign(state, {
  user: { id: 'sa' }, role: 'superadmin', audit: [], done: [],
  profiles: { u1: { id: 'u1', role: 'user', subscription_tier: 'premium' } },
}));

describe('console API access', () => {
  it.each(Object.keys(routes))('%s refuses the signed-out and everyone else', async (name) => {
    state.user = null;
    expect((await routes[name].GET(new Request('http://test/x'), context)).status).toBe(401);
    state.user = { id: 'me' }; state.role = 'user';
    expect((await routes[name].GET(new Request('http://test/x'), context)).status).toBe(403);
  });

  it('repair refuses an ordinary user', async () => {
    state.role = 'user';
    expect((await run('unlock')).status).toBe(403);
    expect(state.done).toEqual([]);
  });
});

describe('repair', () => {
  it('refuses unknown repairs, including inherited names', async () => {
    for (const fix of ['nope', 'constructor', '__proto__']) expect((await run(fix)).status).toBe(400);
  });
  it('does not unlock a Free account', async () => {
    state.profiles.u1.subscription_tier = 'free';
    expect((await run('unlock')).status).toBe(409);
    expect(state.done).toEqual([]);
  });
  it('leaves a superadmin alone', async () => {
    state.profiles.u1.role = 'superadmin';
    expect((await run('unlock')).status).toBe(403);
  });
  it('unlocks a paying account and records it', async () => {
    expect((await run('unlock')).status).toBe(200);
    expect(state.done).toEqual(['unlock']);
    expect(state.audit[0]).toMatchObject({ action: 'Account repaired', userId: 'sa', targetId: 'u1' });
  });
});

describe('account diagnosis', () => {
  const account = { email: 'a@x.test', email_confirmed_at: '2026-01-01' };
  const base = { role: 'user', email: 'a@x.test', subscription_tier: 'basic' };
  const ids = (input) => diagnoseUser({ profile: base, account, ...input }).map(d => d.id);

  it('finds nothing on a healthy account', () => expect(ids({})).toEqual([]));
  it('finds a missing or mismatched sign-in', () => {
    expect(ids({ account: null })).toContain('no-account');
    expect(ids({ account: { ...account, email: 'b@x.test' } })).toContain('email-mismatch');
  });
  it('flags locks only when the plan should open them', () => {
    expect(ids({ locked: 2 })).toContain('locked');
    expect(ids({ locked: 2, profile: { ...base, subscription_tier: 'free' } })).not.toContain('locked');
  });
  it('flags a workspace the user is not a member of', () =>
    expect(ids({ profile: { ...base, active_collective_id: 't' }, activeCollectiveIds: [] })).toContain('workspace'));
});

describe('fetchAll', () => {
  it('reads past the 1000-row limit', async () => {
    const rows = Array.from({ length: 2300 }, (_, i) => i);
    const all = await fetchAll(() => ({ range: async (from, to) => ({ data: rows.slice(from, to + 1) }) }));
    expect(all).toHaveLength(2300);
  });
});
