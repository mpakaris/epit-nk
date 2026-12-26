import { describe, it, expect, vi, beforeEach } from 'vitest';

const { log, state } = vi.hoisted(() => ({ log: { queries: [], running: 0, peak: 0 }, state: {} }));

// Records each query's filters, and how many were waiting for the database at once
const admin = {
  from(table) {
    const q = { table, eq: [], isNull: [] };
    const answer = (data) => {
      log.queries.push(q);
      log.peak = Math.max(log.peak, ++log.running);
      return new Promise(resolve => setTimeout(() => { log.running--; resolve({ data, error: null }); }, 5));
    };
    const query = {
      select: () => query, order: () => query, in: () => query, not: () => query,
      eq: (col, value) => { q.eq.push([col, value]); return query; },
      is: (col) => { q.isNull.push(col); return query; },
      single: () => answer(table === 'profiles' ? state.profile : null),
      then: (ok, fail) => answer(state.rows[table] || []).then(ok, fail),
    };
    return query;
  },
};
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => admin }));
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: 'me' } } }) } }) }));
vi.mock('@/lib/seedPersonalDocs', () => ({ seedPersonalDocs: async () => ({ created: false }) }));

const { GET } = await import('../../src/app/api/entity/data/route');

const load = () => GET(new Request('http://test/api/entity/data'));
const filters = table => log.queries.find(q => q.table === table);

beforeEach(() => {
  Object.assign(log, { queries: [], running: 0, peak: 0 });
  state.rows = { projects: [{ id: 'p' }], quotes: [{ id: 'q' }], surveys: [{ id: 's' }] };
  state.profile = { role: 'user', active_collective_id: null };
});

describe('workspace data', () => {
  it('asks only for the own personal documents', async () => {
    expect((await load()).status).toBe(200);
    for (const table of ['projects', 'quotes', 'surveys']) {
      expect(filters(table).eq).toContainEqual(['owner_id', 'me']);
      expect(filters(table).isNull).toEqual(expect.arrayContaining(['collective_id', 'deleted_at']));
    }
  });

  it('keeps clients personal inside a collective', async () => {
    state.profile = { role: 'user', active_collective_id: 'team' };
    await load();
    expect(filters('projects').eq).toContainEqual(['collective_id', 'team']);
    expect(filters('clients').eq).toEqual([['owner_id', 'me']]);
  });

  it('runs independent queries side by side', async () => {
    await load();
    expect(log.peak).toBeGreaterThanOrEqual(8);
  });
});
