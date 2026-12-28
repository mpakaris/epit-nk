import { describe, it, expect, vi, beforeEach } from 'vitest';

const { state } = vi.hoisted(() => ({ state: {} }));
vi.mock('@/lib/audit', () => ({ logAudit: async entry => { state.logged.push(entry); } }));
vi.mock('@/lib/rateLimitGlobal', () => ({ globalRateLimit: async () => ({ allowed: state.allowed }) }));
vi.mock('@/lib/rateLimit', () => ({ getClientIp: () => '1.2.3.4' }));
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: state.user } }) } }) }));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from: () => { const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { display_name: 'Real' } }), single: async () => ({ data: { display_name: 'Real' } }) }; return q; } }) }));

const { POST } = await import('../../src/app/api/audit/events/route');
const send = body => POST(new Request('http://test', { method: 'POST', body: JSON.stringify(body) }));

describe('audit entries from strangers', () => {
  beforeEach(() => Object.assign(state, { logged: [], allowed: true, user: null }));

  it('attaches no account or free-form details to a failed login', async () => {
    state.user = { id: 'me' };
    await send({ action: 'Login failed', entityId: 'someone', userName: 'x'.repeat(500), details: { plan: 'premium', reason: 'r' } });
    expect(state.logged[0]).toMatchObject({ entityId: null, userId: null, details: { reason: 'r' } });
    expect(state.logged[0].userName).toHaveLength(200);
  });
  it('refuses a login or logout without a session', async () => {
    expect((await send({ action: 'Login success', userName: 'boss' })).status).toBe(401);
    expect(state.logged).toEqual([]);
  });
  it('takes the name from the session, not the request', async () => {
    state.user = { id: 'me' };
    await send({ action: 'Logout', userName: 'boss', entityId: 'other' });
    expect(state.logged[0]).toMatchObject({ userId: 'me', entityId: 'me', userName: 'Real' });
  });
  it('stops a flood', async () => {
    state.allowed = false;
    expect((await send({ action: 'Login failed' })).status).toBe(429);
    expect(state.logged).toEqual([]);
  });
});

describe('audit entries from a signed-in browser', () => {
  beforeEach(() => Object.assign(state, { logged: [], allowed: true, user: { id: 'me' } }));
  const post = async body => (await import('../../src/app/api/audit/route')).POST(new Request('http://test', { method: 'POST', body: JSON.stringify(body) }));

  it('refuses any action outside the list', async () => {
    expect((await post({ action: 'Subscription payment failed', targetId: 'someone-elses-quote' })).status).toBe(400);
    expect(state.logged).toEqual([]);
  });
  it('ignores a target and workspace from the request', async () => {
    await post({ action: 'Jelszó megváltoztatva', entityId: 'other', targetId: 'quote' });
    expect(state.logged[0]).toEqual({ entityId: 'me', userId: 'me', userName: 'Real', action: 'Jelszó megváltoztatva' });
  });
});
