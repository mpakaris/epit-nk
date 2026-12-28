import { describe, it, expect, vi } from 'vitest';

const writes = [];
const inv = { id: 'i1', email: 'gone@x.hu', status: 'pending', collective_id: 'c1' };
const chain = () => {
  const q = { select: () => q, eq: () => q, single: async () => ({ data: inv, error: null }),
    upsert: async () => writes.push('member'), update: () => { writes.push('update'); return q; } };
  return q;
};
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from: chain, rpc: async () => ({ data: 'u1', error: null }),
  auth: { admin: { createUser: async () => { writes.push('user'); return { data: {}, error: null }; } } } }) }));
vi.mock('@/lib/rateLimitGlobal', () => ({ globalRateLimit: async () => ({ allowed: true }) }));
vi.mock('@/lib/email', () => ({ sendEmail: async () => {} }));
vi.mock('@/lib/audit', () => ({ logAudit: async () => {} }));
const { POST } = await import('@/app/api/invitations/[token]/register/route');

describe('registering from an invitation', () => {
  it('refuses a deleted account\'s address and adds nobody', async () => {
    const req = new Request('http://x', { method: 'POST', body: JSON.stringify({ name: 'A', password: 'Abcdefg1!' }) });
    const res = await POST(req, { params: Promise.resolve({ token: 't' }) });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'ACCOUNT_DELETED' });
    expect(writes).toEqual([]);
  });
});
