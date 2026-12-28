import { describe, it, expect, vi } from 'vitest';

const entries = [
  { id: 'e1', title: 'open', is_public: true, deleted_at: null },
  { id: 'e2', title: 'private', is_public: false, deleted_at: null },
];
const rows = {
  diary_share_tokens: { project_id: 'p1', label: 'x', expires_at: null },
  projects: { id: 'p1', name: 'P', description: '' },
};
// A query that really applies .eq(), so a missing filter shows up
const query = table => {
  let list = table === 'diary_entries' ? entries : [];
  const q = {
    select: () => q, is: () => q, order: () => q, in: () => q,
    eq: (col, val) => { list = list.filter(r => !(col in r) || r[col] === val); return q; },
    single: async () => ({ data: rows[table] }),
    then: resolve => resolve({ data: list }),
  };
  return q;
};
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from: query }) }));
vi.mock('@/lib/rateLimitGlobal', () => ({ globalRateLimit: async () => ({ allowed: true }) }));
vi.mock('@/lib/rateLimit', () => ({ getClientIp: () => '1.1.1.1' }));

const { resolveDiaryShare } = await import('@/lib/diaryShare');

describe('diary share link', () => {
  it('never returns a private entry', async () => {
    const { data } = await resolveDiaryShare('token', { headers: new Headers() });
    expect(data.entries.map(e => e.title)).toEqual(['open']);
  });
  it('does not hand out the project id', async () => {
    const { data } = await resolveDiaryShare('token', { headers: new Headers() });
    expect(data.project.id).toBeUndefined();
  });
});
