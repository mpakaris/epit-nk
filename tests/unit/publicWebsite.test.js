import { describe, it, expect, vi } from 'vitest';

const filters = [];
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from: () => {
  const q = { select: () => q, eq: (k, v) => { filters.push([k, v]); return q; }, maybeSingle: async () => ({ data: null }) };
  return q;
} }) }));
const { loadPublishedWebsite } = await import('@/lib/publicWebsite');

describe('the server-rendered contractor page', () => {
  it('asks only for a published website, so a draft is never rendered', async () => {
    expect(await loadPublishedWebsite('x')).toBeNull();
    expect(filters).toContainEqual(['status', 'published']);
  });
});
