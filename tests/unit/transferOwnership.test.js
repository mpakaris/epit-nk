import { describe, it, expect, vi, beforeEach } from 'vitest';
import { isDocOwner } from '@/lib/docAccess';

let rows = {};
const writes = [];
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: 'me' } } }) } }) }));
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({ from: (table) => {
    const q = { select: () => q, eq: () => q, is: () => q, update: (v) => { writes.push(table); return q; },
      maybeSingle: async () => ({ data: rows[table] }), single: async () => ({ data: rows[table] }) };
    return q;
  } }),
}));
vi.mock('@/lib/audit', () => ({ logAudit: vi.fn() }));

const { POST } = await import('@/app/api/transfer-requests/route');
const { PATCH } = await import('@/app/api/transfer-requests/[id]/route');
const body = value => new Request('http://x', { method: 'POST', body: JSON.stringify(value) });

beforeEach(() => { rows = {}; writes.length = 0; });

describe('moving a document into a team', () => {
  it('the creator of a document that now belongs to somebody else is refused', async () => {
    rows.quotes = { id: 'q1', owner_id: 'boss', created_by: 'me', collective_id: null };
    const res = await POST(body({ document_type: 'quote', document_id: 'q1', collective_id: 'c1' }));
    expect(res.status).toBe(403);
    expect(writes).toEqual([]);
    expect(isDocOwner(rows.quotes, 'me')).toBe(false);
  });

  it('accepting is refused when the requester no longer owns it', async () => {
    rows.transfer_requests = { id: 'r1', document_type: 'quote', document_id: 'q1', collective_id: 'c1', from_user_id: 'worker' };
    rows.collective_members = { role: 'owner' };
    rows.quotes = { owner_id: 'someone', collective_id: null };
    const res = await PATCH(body({ action: 'accept' }), { params: Promise.resolve({ id: 'r1' }) });
    expect(res.status).toBe(409);
    expect(writes).toEqual([]);
  });
});
