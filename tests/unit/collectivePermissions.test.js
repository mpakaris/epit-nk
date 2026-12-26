import { describe, it, expect, vi, beforeEach } from 'vitest';

// A collective contributor, and a stranger, against the routes that leaked (audit 2026-12-26)
const { db } = vi.hoisted(() => ({ db: {} }));
const writes = [];

function from(table) {
  let rows = db[table] || [];
  let write = null;
  const done = () => (write ? { data: rows[0] || null, error: null } : { data: rows, error: null });
  const q = {
    select: () => q, order: () => q,
    eq: (k, v) => { rows = rows.filter(r => r[k] === v); return q; },
    in: (k, v) => { rows = rows.filter(r => v.includes(r[k])); return q; },
    is: (k, v) => { rows = rows.filter(r => (r[k] ?? null) === v); return q; },
    not: () => q,
    insert: () => { write = 'insert'; writes.push(table); return q; },
    update: () => { write = 'update'; writes.push(table); return q; },
    delete: () => { write = 'delete'; writes.push(table); return q; },
    single: async () => ({ data: rows[0] || null, error: null }),
    maybeSingle: async () => ({ data: rows[0] || null, error: null }),
    then: resolve => resolve(done()),
  };
  return q;
}

vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from }) }));
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: db.me } } }) } }) }));
vi.mock('@/lib/audit', () => ({ logAudit: () => {} }));
vi.mock('@/lib/email', () => ({ sendEmail: vi.fn() }));
vi.mock('@/lib/collectiveGuard', () => ({ checkCollectiveStatus: async () => null }));
vi.mock('@/lib/readOnlyGuard', () => ({ checkReadOnly: async () => null, readOnlyResponse: () => null }));
vi.mock('@/lib/r2', () => ({ deleteFromR2: vi.fn() }));

const invoice = await import('../../src/app/api/invoices/[id]/route');
const offerLine = await import('../../src/app/api/quotes/[id]/entries/[entryId]/route');
const offerLines = await import('../../src/app/api/quotes/[id]/entries/route');
const surveyRoom = await import('../../src/app/api/surveys/[id]/entries/[entryId]/route');
const survey = await import('../../src/app/api/surveys/[id]/route');

const request = body => new Request('http://test', { method: 'POST', body: JSON.stringify(body) });
const at = params => ({ params: Promise.resolve(params) });

beforeEach(() => {
  writes.length = 0;
  Object.assign(db, {
    me: 'helper',
    profiles: [{ id: 'helper', role: 'user' }, { id: 'stranger', role: 'user' }],
    collective_members: [{ collective_id: 'c1', user_id: 'helper', role: 'contributor', status: 'active' }],
    projects: [{ id: 'p1', owner_id: 'boss', created_by: 'boss', collective_id: 'c1' }],
    invoices: [{ id: 'i1', project_id: 'p1', uploaded_by: 'helper', value_huf: 5000, is_approved: false }],
    quotes: [{ id: 'q1', owner_id: 'boss', created_by: 'boss', collective_id: 'c1' }, { id: 'own', owner_id: 'stranger', created_by: 'stranger' }],
    quote_entries: [{ id: 'e1', quote_id: 'q1', user_id: 'boss' }],
    quote_sections: [{ id: 'private', quote_id: 'other' }],
    surveys: [{ id: 's1', owner_id: 'boss', created_by: 'boss', collective_id: 'c1' }],
    survey_entries: [{ id: 'r1', survey_id: 's1', created_by: 'helper' }],
    survey_entry_items: [{ entry_id: 'r1', created_by: 'boss' }],
  });
});

const refused = async res => {
  expect(res.status).toBe(403);
  expect((await res.json()).code).toBe('OWNER_ONLY');
  expect(writes).toEqual([]);
};

describe('a contributor', () => {
  it('cannot change an approved expense', async () => {
    db.invoices[0].is_approved = true;
    await refused(await invoice.PATCH(request({ value_huf: 900000 }), at({ id: 'i1' })));
    await refused(await invoice.DELETE(request({}), at({ id: 'i1' })));
  });
  it('cannot mark an expense paid or show it to the client', async () => {
    await refused(await invoice.PATCH(request({ invoice_status: 'paid' }), at({ id: 'i1' })));
    await refused(await invoice.PATCH(request({ portal_visible: true }), at({ id: 'i1' })));
  });
  it('cannot edit the owner\'s offer line', async () => {
    await refused(await offerLine.PATCH(request({ amount_huf: 1 }), at({ id: 'q1', entryId: 'e1' })));
  });
  it('cannot delete an own room that holds the owner\'s item', async () => {
    await refused(await surveyRoom.DELETE(request({}), at({ id: 's1', entryId: 'r1' })));
  });
  it('cannot change the property data', async () => {
    await refused(await survey.PATCH(request({ plot_size_m2: 1 }), at({ id: 's1' })));
  });
  it('cannot put a line into another offer\'s section', async () => {
    const res = await offerLines.POST(request({ amount_huf: 1, section_id: 'private' }), at({ id: 'q1' }));
    expect(res.status).toBe(404);
    expect(writes).toEqual([]);
  });
});

describe('a stranger', () => {
  it('cannot reach somebody\'s offer line through an own offer', async () => {
    db.me = 'stranger';
    for (const method of ['PATCH', 'DELETE']) {
      const res = await offerLine[method](request({ amount_huf: 1 }), at({ id: 'own', entryId: 'e1' }));
      expect(res.status).toBe(404);
    }
    expect(writes).toEqual([]);
  });
});
