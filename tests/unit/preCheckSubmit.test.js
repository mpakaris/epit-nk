import { describe, it, expect, vi } from 'vitest';

const update = vi.fn();
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({ from: () => {
    const q = { select: () => q, eq: () => q, is: () => q, update, single: async () => ({ data: { id: 'p1', status: 'pending', owner_id: 'o1' } }) };
    return q;
  } }),
}));
vi.mock('@/lib/rateLimitGlobal', () => ({ globalRateLimit: async () => ({ allowed: true }) }));
vi.mock('@/lib/email', () => ({ sendEmail: vi.fn() }));
vi.mock('@/lib/audit', () => ({ logAudit: vi.fn() }));

const { POST } = await import('@/app/api/check/[token]/submit/route');
const send = body => POST(new Request('http://x', { method: 'POST', body: JSON.stringify(body) }), { params: Promise.resolve({ token: 't' }) });

describe('pre-check submit', () => {
  it('refuses broken answers before anything is saved', async () => {
    for (const body of [{}, { answers: 'x' }, { answers: [null] }, { answers: [], client_note: 5 }]) {
      expect((await send(body)).status).toBe(400);
    }
    expect(update).not.toHaveBeenCalled();
  });
});
