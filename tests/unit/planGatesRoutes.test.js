import { describe, it, expect, vi, beforeEach } from 'vitest';
import { editableWebsiteFields, freeWebsiteView } from '../../src/lib/websiteTier';

const { state } = vi.hoisted(() => ({ state: {} }));

const writes = [];
const admin = {
  from(table) {
    const query = {
      select: () => query, eq: () => query, is: () => query,
      insert: (row) => { writes.push(table); return query; },
      update: () => { writes.push(table); return query; },
      single: async () => ({ data: table === 'profiles' ? state.profile : state.row }),
      maybeSingle: async () => ({ data: state.row }),
    };
    return query;
  },
};
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => admin }));
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: 'me' } } }) } }) }));
vi.mock('@/lib/audit', () => ({ logAudit: () => {} }));
vi.mock('@/lib/email', () => ({ sendEmail: vi.fn() }));
vi.mock('@/lib/rateLimitGlobal', () => ({ globalRateLimit: async () => ({ allowed: true }) }));

const appointments = await import('../../src/app/api/appointments/route');
const appointment = await import('../../src/app/api/appointments/[id]/route');
const sendPortal = await import('../../src/app/api/clients/[id]/send-portal/route');

const request = body => new Request('http://test', { method: 'POST', body: JSON.stringify(body) });
const params = { params: Promise.resolve({ id: 'x' }) };

beforeEach(() => {
  writes.length = 0;
  Object.assign(state, { profile: { role: 'user', subscription_tier: 'free' }, row: { owner_id: 'me', created_by: 'me' } });
});

describe('Free plan', () => {
  it('cannot create an appointment', async () => {
    const res = await appointments.POST(request({ title: 'a', date: '2027-01-01' }));
    expect(res.status).toBe(403);
    expect(writes).toEqual([]);
  });
  it('cannot edit an appointment', async () => {
    const res = await appointment.PATCH(request({ title: 'b' }), params);
    expect(res.status).toBe(403);
    expect(writes).toEqual([]);
  });
  it('cannot send a portal link', async () => {
    const res = await sendPortal.POST(request({ email: 'a@b.test' }), params);
    expect(res.status).toBe(403);
  });
});

describe('appointment links', () => {
  it('refuses a document from another workspace', async () => {
    state.profile = { role: 'user', subscription_tier: 'basic' };
    state.row = { owner_id: 'me', created_by: 'me', collective_id: null };
    let calls = 0;
    const original = admin.from;
    admin.from = table => {
      const q = original(table);
      if (table === 'surveys') q.maybeSingle = async () => ({ data: { owner_id: 'stranger', collective_id: null } });
      return q;
    };
    const res = await appointment.PATCH(request({ linked_survey_id: 'foreign' }), params);
    admin.from = original;
    expect(res.status).toBe(404);
    expect(writes).toEqual([]);
  });
});

describe('website', () => {
  it('takes no ownership or premium fields from the request', () => {
    expect(editableWebsiteFields({ theme: {}, user_id: 'x', is_premium: true, status: 'published', slug: 's' }))
      .toEqual({ theme: {} });
  });
  it('shows only the free parts of a site without Premium', () => {
    const { theme, sections } = freeWebsiteView({ banners: [1, 2] }, [
      { section_type: 'gallery', content: {} },
      { section_type: 'services', content: { items: [1, 2, 3, 4] } },
      { section_type: 'contact', content: { phone: '1', note: 'x' } },
      { section_type: 'about', content: { photo_url: 'u', text: 't' } },
    ]);
    expect(theme.banners).toEqual([1]);
    expect(sections.map(s => s.content)).toEqual([{ items: [1, 2, 3] }, { note: 'x' }, { text: 't' }]);
  });
});
