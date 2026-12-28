import { describe, it, expect, vi } from 'vitest';
import { purgeAuditLogs, anonymizeAuditTrail } from '@/lib/auditRetention';

vi.mock('@/lib/audit', () => ({ logAudit: vi.fn() }));

function fakeAdmin(result = { count: 2, error: null }) {
  const calls = [];
  const admin = { from: () => {
    const call = [];
    calls.push(call);
    const q = new Proxy({}, { get: (_, name) => name === 'then'
      ? resolve => resolve(result)
      : (...args) => { call.push([name, ...args]); return q; } });
    return q;
  } };
  return { admin, calls };
}

describe('audit log retention', () => {
  it('removes only rows older than 12 months', async () => {
    const { admin, calls } = fakeAdmin();
    expect(await purgeAuditLogs(admin, new Date('2028-01-15T00:00:00Z'))).toEqual({ removed: 2, error: null });
    expect(calls[0]).toContainEqual(['lt', 'created_at', '2027-01-15T00:00:00.000Z']);
  });

  it('reports a failed purge without throwing', async () => {
    const { admin } = fakeAdmin({ count: null, error: { message: 'down' } });
    expect(await purgeAuditLogs(admin)).toEqual({ removed: 0, error: 'down' });
  });

  it('strips a deleted account but keeps what team history shows', async () => {
    const { admin, calls } = fakeAdmin();
    await anonymizeAuditTrail(admin, 'u1', 'A@b.hu');
    expect(calls[1]).toContainEqual(['or', 'target_type.is.null,target_type.not.in.(quote,project),details->>workspace_id.eq.u1']);
    expect(calls[3]).toContainEqual(['in', 'target_name', ['A@b.hu', 'a@b.hu']]);
  });

  it('a failure stops the account deletion', async () => {
    const { admin } = fakeAdmin({ error: { message: 'down' } });
    await expect(anonymizeAuditTrail(admin, 'u1', null)).rejects.toThrow('down');
  });
});
