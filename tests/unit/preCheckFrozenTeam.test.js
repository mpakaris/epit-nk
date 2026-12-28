import { describe, it, expect, vi, beforeEach } from 'vitest';

let writes;
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: 'boss' } } }) } }) }));
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: (table) => {
      const q = {
        select: () => q, eq: () => q, is: () => q, delete: () => q,
        update: (patch) => { writes.push([table, patch]); return q; },
        single: async () => ({ data: { id: 'p1', owner_id: 'boss', collective_id: 'c1', subscription_tier: 'premium', voice_notes: [] } }),
        then: ok => ok({ data: [], error: null }),
      };
      return q;
    },
  }),
}));
vi.mock('@/lib/email', () => ({ sendEmail: vi.fn() }));
vi.mock('@/lib/audit', () => ({ logAudit: vi.fn() }));
vi.mock('@/lib/checkGate', () => ({ checkGate: () => ({ allowed: true }) }));
vi.mock('@/lib/rateLimitGlobal', () => ({ globalRateLimit: async () => ({ allowed: true }) }));
vi.mock('@/lib/collectiveGuard', () => ({ checkCollectiveStatus: async () => Response.json({ error: 'collective_frozen' }, { status: 403 }) }));

const { PATCH } = await import('@/app/api/pre-checks/[id]/route');
const { POST } = await import('@/app/api/pre-checks/[id]/generate-questions/route');
const { POST: sendMail } = await import('@/app/api/pre-checks/send-email/route');
const params = { params: Promise.resolve({ id: 'p1' }) };
const patch = body => PATCH(new Request('http://x', { method: 'PATCH', body: JSON.stringify(body) }), params);

beforeEach(() => { writes = []; });

describe('pre-checks of a frozen team', () => {
  it('cannot be changed', async () => {
    expect((await patch({ title: 'new' })).status).toBe(403);
    expect((await POST(new Request('http://x', { method: 'POST' }), params)).status).toBe(403);
    expect((await sendMail(new Request('http://x', { method: 'POST', body: JSON.stringify({ id: 'p1', preCheckId: 'p1' }) }))).status).toBe(403);
    expect(writes).toEqual([]);
  });
  it('can still be closed', async () => {
    expect((await patch({ action: 'close' })).status).toBe(200);
  });
});
