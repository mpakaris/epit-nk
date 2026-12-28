import { describe, it, expect, vi, beforeEach } from 'vitest';

const { db } = vi.hoisted(() => ({ db: {} }));

function from(table) {
  let row = table === 'profiles' ? { role: 'user' }
    : table === 'surveys' ? { id: 's', owner_id: 'boss', collective_id: null }
    : db.item;
  const q = {
    select: () => q, eq: () => q, is: () => q,
    update: values => { db.writes.push(values); row = { ...db.item, ...values }; return q; },
    delete: () => { db.deleted = true; return q; },
    single: async () => ({ data: row }),
    maybeSingle: async () => ({ data: row }),
    then: done => done({}),
  };
  return q;
}

vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from }) }));
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: db.me } } }) } }) }));
vi.mock('@/lib/surveyAccess', () => ({ checkSurveyAccess: async () => ({ allowed: true, isOwner: db.me === 'boss', memberRole: db.me === 'boss' ? 'owner' : 'contributor' }) }));
vi.mock('@/lib/collectiveGuard', () => ({ checkCollectiveStatus: async () => null }));
vi.mock('@/lib/audit', () => ({ logAudit: () => {} }));

const { PUT } = await import('../../src/app/api/surveys/[id]/items/[itemId]/route');
const put = body => PUT(new Request('http://test', { method: 'PUT', body: JSON.stringify(body) }), { params: Promise.resolve({ id: 's', itemId: 'i' }) });
const remove = { action: 'remove' };

describe('answering an AI proposal', () => {
  beforeEach(() => Object.assign(db, { me: 'boss', writes: [], deleted: false, item: { id: 'i', created_by: 'boss', proposed_change: remove } }));

  it('deletes only when the removal is accepted', async () => {
    await put({ proposal: 'reject', expected: remove });
    expect(db.deleted).toBe(false);
    expect(db.writes).toEqual([{ proposed_change: null }]);
    await put({ proposal: 'accept', expected: remove });
    expect(db.deleted).toBe(true);
  });
  it('refuses a proposal that changed since the user saw it', async () => {
    const res = await put({ proposal: 'accept', expected: { action: 'update', patch: {} } });
    expect(res.status).toBe(409);
    expect(db.deleted).toBe(false);
    expect(db.writes).toEqual([]);
  });
  it('refuses a contributor on someone else\'s item', async () => {
    db.me = 'helper';
    expect((await put({ proposal: 'accept', expected: remove })).status).toBe(403);
    expect(db.deleted).toBe(false);
  });
  it('never takes a proposal from the request', async () => {
    await put({ proposed_change: remove, sort_order: 2 });
    expect(db.writes).toEqual([{ sort_order: 2 }]);
  });
});
