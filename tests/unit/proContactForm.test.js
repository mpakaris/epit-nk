import { describe, it, expect, vi } from 'vitest';

let rows = [];
const chain = (data) => {
  const q = { select: () => q, eq: () => q, is: () => q, order: () => q, limit: () => q, maybeSingle: async () => ({ data }), then: (ok) => ok({ data }) };
  return q;
};
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from: (t) => chain(
  t === 'user_websites' ? { id: 'w1', slug: 'x', status: 'published', user_id: 'u1', theme: {} }
    : t === 'profiles' ? { display_name: 'A', subscription_tier: 'free' }
      : t === 'website_sections' ? rows : []) }) }));
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }));

const { GET } = await import('@/app/api/pro/[slug]/route');
const sections = async () => (await (await GET(new Request('http://x/api/pro/x'), { params: Promise.resolve({ slug: 'x' }) })).json()).sections;

describe('public website contact form', () => {
  it('is there with the section off, and carries no details', async () => {
    rows = [];
    expect((await sections()).find(s => s.section_type === 'contact').content).toEqual({});
  });
});
