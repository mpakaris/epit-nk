import { describe, it, expect, vi } from 'vitest';

const inserts = [];
const rows = { profiles: { id: 'me', role: 'user' }, surveys: { id: 'd', owner_id: 'me', is_read_only: true }, quotes: { id: 'd', owner_id: 'me', is_read_only: true } };
const from = table => {
  const q = { select: () => q, eq: () => q, is: () => q, insert: v => { inserts.push(v); return q; }, single: async () => ({ data: rows[table] }) };
  return q;
};
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from }) }));
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: 'me' } } }) } }) }));
vi.mock('@/lib/surveyAccess', () => ({ checkSurveyAccess: async () => ({ allowed: true, isOwner: true }) }));
vi.mock('@/lib/audit', () => ({ logAudit: () => {} }));

const survey = await import('../../src/app/api/surveys/[id]/duplicate/route');
const quote = await import('../../src/app/api/quotes/[id]/duplicate/route');

describe('duplicating a locked document', () => {
  it.each([['survey', survey], ['quote', quote]])('is refused for a %s', async (_, route) => {
    const res = await route.POST(new Request('http://test', { method: 'POST', body: '{}' }), { params: Promise.resolve({ id: 'd' }) });
    expect(res.status).toBe(403);
    expect((await res.json()).read_only).toBe(true);
    expect(inserts).toEqual([]);
  });
});
