import { describe, it, expect, vi } from 'vitest';
import { fileType } from '@/lib/mediaUpload';

describe('files that can carry script are not uploads', () => {
  it.each([['a.svg', 'image/svg+xml'], ['a.html', 'text/html'], ['a.js', 'text/javascript'], ['a.svg', '']])('refuses %s (%s)', (name, type) => {
    expect(fileType({ name, type })).toBeNull();
  });
});

const { stored } = vi.hoisted(() => ({ stored: [] }));
vi.mock('@/lib/r2', () => ({ uploadToR2: async k => { stored.push(k); }, r2PublicUrl: k => k, diaryMediaKey: () => 'k', paymentFileKey: () => 'k' }));
vi.mock('@/lib/rateLimitGlobal', () => ({ globalRateLimit: async () => ({ allowed: true }) }));
vi.mock('@/lib/rateLimit', () => ({ getClientIp: () => 'ip' }));
vi.mock('@/lib/audit', () => ({ logAudit: () => {} }));
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: 'me' } } }) } }) }));
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({ from: () => {
    const row = { id: 'x', status: 'pending', contractor_id: 'me', owner_id: 'me', role: 'user', subscription_tier: 'premium', is_subscription_premium: true };
    const q = { select: () => q, eq: () => q, is: () => q, gt: () => q, single: async () => ({ data: row }), maybeSingle: async () => ({ data: row }), then: done => done({ data: [] }) };
    return q;
  } }),
}));

const form = (...files) => {
  const body = new FormData();
  files.forEach(f => body.append('files', f));
  return new Request('http://test', { method: 'POST', body });
};
const photo = new File(['x'], 'a.jpg', { type: 'image/jpeg' });
const script = new File(['<svg/>'], 'b.svg', { type: 'image/svg+xml' });

describe('upload routes refuse a batch with a script file', () => {
  it.each([
    ['pre-check form', '../../src/app/api/check/[token]/upload/route'],
    ['diary', '../../src/app/api/diary/upload/route'],
  ])('%s stores nothing', async (_, path) => {
    const { POST } = await import(path);
    const res = await POST(form(photo, script), { params: Promise.resolve({ token: 't' }) });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain('b.svg');
    expect(stored).toEqual([]);
  });
});

describe('invoice files', () => {
  it('refuses a type the old block list let through', async () => {
    const { POST } = await import('../../src/app/api/payment-plan/[id]/files/route');
    const body = new FormData();
    body.append('file', new File(['x'], 'a.swf', { type: 'application/x-shockwave-flash' }));
    const res = await POST(new Request('http://test', { method: 'POST', body }), { params: Promise.resolve({ id: 'x' }) });
    expect(res.status).toBe(400);
    expect(stored).toEqual([]);
  });
});
