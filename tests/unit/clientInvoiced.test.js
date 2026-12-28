import { describe, it, expect, vi } from 'vitest';

let user = { id: 'me' };
let db;
// A query that really applies its filters, so a missing one shows up
const query = table => {
  let rows = db[table] || [];
  const q = {
    select: () => q,
    eq: (c, v) => { rows = rows.filter(r => r[c] === v); return q; },
    neq: (c, v) => { rows = rows.filter(r => r[c] !== v); return q; },
    is: (c, v) => { rows = rows.filter(r => (r[c] ?? null) === v); return q; },
    in: (c, v) => { rows = rows.filter(r => v.includes(r[c])); return q; },
    maybeSingle: async () => ({ data: rows[0] ?? null }),
    single: async () => ({ data: rows[0] ?? null }),
    then: done => done({ data: rows }),
  };
  return q;
};
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user } }) } }) }));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from: query }) }));

const { GET } = await import('@/app/api/clients/[id]/invoiced/route');
const call = () => GET(new Request('http://x'), { params: Promise.resolve({ id: 'c1' }) });
const project = (id, extra) => ({ id, client_id: 'c1', owner_id: 'me', collective_id: null, ...extra });
const item = (project_id, amount_huf, status = 'pending') => ({ project_id, amount_huf, status });
const seed = extra => ({
  clients: [{ id: 'c1', owner_id: 'me' }],
  profiles: [{ id: 'me', active_collective_id: null }],
  collective_members: [], quotes: [], projects: [], payment_plan_items: [], ...extra,
});

describe('billed total of a client', () => {
  it("refuses another user's client", async () => {
    db = seed({ clients: [{ id: 'c1', owner_id: 'someone else' }] });
    expect((await call()).status).toBe(404);
  });
  it('leaves out cancelled items and counts a quote-linked project once', async () => {
    db = seed({
      projects: [project('p1'), project('p2', { client_id: null })],
      quotes: [{ project_id: 'p1', client_id: 'c1', owner_id: 'me' }, { project_id: 'p2', client_id: 'c1', owner_id: 'me' }],
      payment_plan_items: [item('p1', 100), item('p1', 999, 'cancelled'), item('p2', 20, 'paid')],
    });
    expect(await (await call()).json()).toEqual({ total: 120 });
  });
  it("does not give a contributor other people's collective projects", async () => {
    db = seed({
      profiles: [{ id: 'me', active_collective_id: 'k' }],
      collective_members: [{ collective_id: 'k', user_id: 'me', status: 'active', role: 'contributor' }],
      projects: [project('mine', { collective_id: 'k' }), project('theirs', { collective_id: 'k', owner_id: 'boss' })],
      payment_plan_items: [item('mine', 5), item('theirs', 1000)],
    });
    expect(await (await call()).json()).toEqual({ total: 5 });
  });
});
