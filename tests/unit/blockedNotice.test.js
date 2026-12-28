import { describe, it, expect, vi, beforeEach } from 'vitest';

const sent = []; const jobs = [];
let listed = null; let perAddress = true;
vi.mock('next/server', () => ({ after: fn => jobs.push(fn) }));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ rpc: async () => ({ data: listed, error: null }) }) }));
vi.mock('@/lib/email', () => ({ sendEmail: async m => sent.push(m) }));
vi.mock('@/lib/rateLimitGlobal', () => ({ globalRateLimit: async key => ({ allowed: key.startsWith('blocked-notice-to:') ? perAddress : true }) }));
vi.mock('@/lib/audit', () => ({ logAudit: async () => {} }));
const { POST } = await import('@/app/api/auth/blocked-notice/route');

const call = async (email) => {
  const res = await POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ email, locale: 'hu' }) }));
  await Promise.all(jobs.splice(0).map(f => f()));
  return res.json();
};

describe('a sign-up with a deleted account\'s address', () => {
  beforeEach(() => { sent.length = 0; listed = null; perAddress = true; });
  it('mails only a deleted address, and answers every address the same', async () => {
    expect(await call('free@x.hu')).toEqual({ ok: true });
    expect(sent).toHaveLength(0);
    listed = 'u1';
    expect(await call('Gone@x.hu')).toEqual({ ok: true });
    expect(sent.map(m => m.to)).toEqual(['gone@x.hu']);
  });
  it('mails one address once a day, silently', async () => {
    listed = 'u1'; perAddress = false;
    expect(await call('gone@x.hu')).toEqual({ ok: true });
    expect(sent).toHaveLength(0);
  });
});
