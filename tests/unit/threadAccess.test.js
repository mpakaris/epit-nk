import { describe, it, expect, vi, beforeEach } from 'vitest';

const ME = '11111111-1111-1111-1111-111111111111';
const MATE = '22222222-2222-2222-2222-222222222222';
const STRANGER = '33333333-3333-3333-3333-333333333333';

const { state } = vi.hoisted(() => ({ state: {} }));
vi.mock('@/lib/audit', () => ({ logAudit: () => {} }));
vi.mock('@/lib/notificationService', () => ({
  createNotification: async (_, n) => { state.notified.push(n.userId); },
  createNotifications: async () => {},
}));
vi.mock('@/lib/rateLimitGlobal', () => ({ globalRateLimit: async () => ({ allowed: state.allowed }) }));
vi.mock('@/lib/email', () => ({ sendEmail: async () => { state.mails += 1; } }));
vi.mock('@/lib/emailTemplates', () => ({ wrapEmail: h => h }));
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: state.user } } }) } }) }));
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({ from: table => {
    const filters = {};
    let inserted = null;
    const rows = () => {
      if (inserted) { state.writes.push(table); return { id: 'new' }; }
      if (table === 'threads') return state.thread;
      if (table === 'collective_members') return [ME, MATE].includes(filters.user_id) ? [{ collective_id: 'c' }] : [];
      if (table === 'clients') return { id: 'cl', name: 'n', email: 'a@b.c' };
      return { display_name: 'n' };
    };
    const q = {
      select: () => q, is: () => q, in: () => q, order: () => q, limit: () => q, or: () => q,
      eq: (k, v) => { filters[k] = v; return q; },
      insert: v => { inserted = v; return q; },
      single: async () => ({ data: rows() }), maybeSingle: async () => ({ data: rows() }),
      then: done => done({ data: rows() }),
    };
    return q;
  } }),
}));

const start = await import('../../src/app/api/threads/route');
const reply = await import('../../src/app/api/threads/[id]/messages/route');
const post = body => new Request('http://test', { method: 'POST', body: JSON.stringify(body) });
const answer = () => reply.POST(post({ message: 'hi' }), { params: Promise.resolve({ id: 't' }) });

describe('messages between users', () => {
  beforeEach(() => Object.assign(state, {
    user: ME, allowed: true, notified: [], writes: [], mails: 0,
    thread: { id: 't', type: 'direct', owner_id: MATE, recipient_user_id: ME },
  }));

  it.each([STRANGER, `${MATE}),id.eq.x`, undefined])('cannot be started with %s', async recipient => {
    const res = await start.POST(post({ type: 'direct', recipient_user_id: recipient, message: 'hi' }));
    expect(res.status).toBe(403);
    expect(state.writes).toEqual([]);
  });
  it('lets the recipient reply and tells the other side', async () => {
    expect((await answer()).status).toBe(200);
    expect(state.notified).toEqual([MATE]);
  });
  it('refuses a third person', async () => {
    state.user = STRANGER;
    expect((await answer()).status).toBe(403);
    expect(state.writes).toEqual([]);
  });
  it('stops too many messages to a client before anything is sent', async () => {
    state.thread = { id: 't', type: 'client', owner_id: ME, client_id: 'cl' };
    state.allowed = false;
    expect((await answer()).status).toBe(429);
    expect([state.writes, state.mails]).toEqual([[], 0]);
  });
});
