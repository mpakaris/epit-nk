import { describe, it, expect, vi } from 'vitest';

let row = null; let failing = false;
const admin = { from: () => ({ upsert: async r => { row = r; return { error: failing ? { message: 'down' } : null }; } }) };
const { rememberDeletedEmail } = await import('@/lib/deletedEmail');

describe('the address of a deleted account', () => {
  it('is kept for twelve months', async () => {
    await rememberDeletedEmail(admin, 'u1', ' Gone@X.hu ');
    expect(row.email).toBe('gone@x.hu');
    const months = (new Date(row.expires_at) - Date.now()) / (30.4 * 86400000);
    expect(Math.round(months)).toBe(12);
  });
  it('is never replaced by the hash of a soft-deleted sign-in', async () => {
    row = null;
    await rememberDeletedEmail(admin, 'u1', '3f2a9c');
    expect(row).toBeNull();
  });
  it('stops the deletion if it cannot be kept', async () => {
    failing = true;
    await expect(rememberDeletedEmail(admin, 'u1', 'a@x.hu')).rejects.toThrow('down');
  });
});

vi.mock('@/lib/cronAuth', () => ({ isCronRequest: () => false }));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => { throw new Error('must not be reached'); } }));
vi.mock('@/lib/alertOwner', () => ({ withFailureAlert: (_, fn) => fn }));
vi.mock('@/lib/audit', () => ({ logAudit: async () => {} }));

describe('the daily purge', () => {
  it('refuses a caller without the cron secret', async () => {
    const { GET } = await import('@/app/api/cron/purge-expired-data/route');
    expect((await GET(new Request('http://x'))).status).toBe(401);
  });
});
