import { describe, it, expect, vi } from 'vitest';

vi.mock('@/lib/rateLimitGlobal', () => ({ globalRateLimit: async () => ({ allowed: false }) }));
vi.mock('@/lib/rateLimit', () => ({ getClientIp: () => '1.2.3.4' }));
vi.mock('@/lib/portalSession', () => ({ getPortalSession: async () => { throw new Error('reached'); } }));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({}) }));
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({}) }));
vi.mock('@/lib/generateOfferPdf', () => ({ generateOfferPdf: async () => null }));

const answer = await import('../../src/app/api/portal/quotes/[id]/respond/route');
const pdf = await import('../../src/app/api/portal/quotes/[id]/pdf/route');

describe('portal limits', () => {
  it.each([['answers', answer.POST], ['PDF downloads', pdf.GET]])('stops too many %s', async (_, handler) => {
    const res = await handler(new Request('http://test'), { params: Promise.resolve({ id: 'q' }) });
    expect(res.status).toBe(429);
  });
});
