import { describe, it, expect, vi } from 'vitest';

const tables = [];
const row = { id: 'c1', owner_id: 'me', name: 'Kiss', role: 'user' };
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: 'me' } }, error: null }) } }) }));
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({ from: (table) => {
    tables.push(table);
    const q = { select: () => q, eq: () => q, is: () => q, update: () => q, insert: () => q, delete: () => q, single: async () => ({ data: row, error: null }) };
    return q;
  } }),
}));
vi.mock('@/lib/audit', () => ({ logAudit: vi.fn() }));

const { PATCH } = await import('@/app/api/clients/[id]/route');

describe('clients are personal (GDPR)', () => {
  it('a request asking to share a client with a team writes nothing about it', async () => {
    const body = { name: 'Kiss', collectiveShares: ['someone-elses-team'], sharesGdprConfirmed: true };
    const res = await PATCH(new Request('http://x', { method: 'PATCH', body: JSON.stringify(body) }), { params: Promise.resolve({ id: 'c1' }) });
    expect(res.status).toBe(200);
    expect(tables).not.toContain('client_collective_shares');
  });
});
