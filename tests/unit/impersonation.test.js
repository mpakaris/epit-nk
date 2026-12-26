import { describe, it, expect, vi, beforeEach } from 'vitest';
import { guardViewOnly, isViewOnly, EXIT_PATH, MARKER_COOKIE, STASH_COOKIE } from '@/lib/impersonation';

const SA = 'sa-id';
const USER = 'user-id';
const state = {};

const admin = {
  from(table) {
    let id = null;
    let write = null;
    const query = {
      select: () => query,
      update: v => { write = v; return query; },
      eq: (_, value) => { id = value; if (write) state.writes.push({ table, id, ...write }); return query; },
      single: async () => ({ data: state.profiles[id] || null }),
      maybeSingle: async () => ({ data: state.profiles[id] || null }),
      then: (ok, fail) => Promise.resolve({ error: null }).then(ok, fail),
    };
    return query;
  },
  auth: { admin: {
    getUserById: async () => ({ data: { user: state.account } }),
    generateLink: async () => { state.links++; return { data: { properties: { hashed_token: 'h' } }, error: null }; },
  } },
};
const browser = { auth: {
  getUser: async () => ({ data: { user: state.current } }),
  getSession: async () => ({ data: { session: { refresh_token: 'sa-refresh' } } }),
  setSession: async (session) => { state.current = session.user; return { error: null }; },
  signOut: async (options) => { state.signOuts.push(options); state.current = null; return {}; },
} };
const jar = {
  get: name => (state.cookies[name] ? { value: state.cookies[name].value } : undefined),
  set: (name, value, options) => { state.cookies[name] = { value, ...options }; },
};

vi.mock('next/headers', () => ({ cookies: async () => jar }));
vi.mock('@/lib/audit', () => ({ logAudit: async entry => { state.audit.push(entry); } }));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => admin }));
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => browser }));
vi.mock('@/lib/impersonationSession', () => ({ detachedClient: () => ({ auth: {
  verifyOtp: async () => ({ data: { session: { user: { id: state.mintedId } } }, error: null }),
  refreshSession: async ({ refresh_token }) => (refresh_token === 'sa-refresh'
    ? { data: { session: { user: { id: state.stashOwner } } }, error: null }
    : { data: {}, error: { message: 'bad token' } }),
} }) }));

const { POST: start } = await import('../../src/app/api/superadmin/impersonation/route');
const { POST: exit } = await import('../../src/app/api/superadmin/impersonation/exit/route');

beforeEach(() => Object.assign(state, {
  current: { id: SA },
  profiles: {
    [SA]: { id: SA, role: 'superadmin', display_name: 'Admin' },
    [USER]: { id: USER, role: 'user', display_name: 'Kata', active_collective_id: null },
  },
  account: { email: 'kata@example.test', email_confirmed_at: '2026-01-01' },
  mintedId: USER, stashOwner: SA,
  cookies: {}, audit: [], writes: [], signOuts: [], links: 0,
}));

const startFor = (userId, headers = {}) =>
  start(new Request('http://test/x', { method: 'POST', headers, body: JSON.stringify({ userId }) }));

async function refused(status, userId = USER, headers) {
  const before = state.current?.id;
  const res = await startFor(userId, headers);
  expect(res.status).toBe(status);
  expect(state.links).toBe(0);
  expect(state.cookies).toEqual({});
  expect(state.current?.id).toBe(before);
}

describe('view as user: start', () => {
  it('refuses a signed-out caller', async () => { state.current = null; await refused(401); });
  it('refuses an ordinary user', async () => { state.current = { id: USER }; state.profiles[USER].role = 'user'; await refused(403, SA); });
  it('refuses while already viewing', async () => { await refused(409, USER, { cookie: `${MARKER_COOKIE}=x` }); });
  it('refuses a superadmin target', async () => { state.profiles[USER].role = 'superadmin'; await refused(403); });
  it('refuses a deleted account', async () => { state.profiles[USER].deleted_at = '2026-01-01'; await refused(403); });
  it('refuses an unconfirmed address', async () => { state.account.email_confirmed_at = null; await refused(409); });
  it('refuses a banned account', async () => { state.account.banned_until = '2999-01-01'; await refused(403); });

  it('never takes a session of someone else', async () => {
    state.mintedId = 'another';
    expect((await startFor(USER)).status).toBe(502);
    expect(state.current.id).toBe(SA);
    expect(state.cookies).toEqual({});
  });

  it('switches the session, keeps the way back out of reach of scripts, and records it', async () => {
    expect((await startFor(USER)).status).toBe(200);
    expect(state.current.id).toBe(USER);
    expect(state.cookies[STASH_COOKIE]).toMatchObject({ value: 'sa-refresh', httpOnly: true, sameSite: 'strict', path: '/api/superadmin/impersonation' });
    expect(state.cookies[MARKER_COOKIE].httpOnly).toBe(true);
    expect(state.audit[0]).toMatchObject({ action: 'View as user started', userId: SA, targetId: USER });
  });
});

describe('view as user: exit', () => {
  const press = (headers = {}) => exit(new Request('http://test/x', { method: 'POST', headers }));
  const viewing = () => {
    state.current = { id: USER };
    state.cookies = {
      [MARKER_COOKIE]: { value: JSON.stringify({ t: USER, c: null, exp: Date.now() + 1000 }) },
      [STASH_COOKIE]: { value: 'sa-refresh' },
    };
  };

  it('returns to the superadmin and ends only this session of the user', async () => {
    viewing();
    const res = await press();
    expect(res.headers.get('location')).toBe('/superadmin');
    expect(state.current.id).toBe(SA);
    expect(state.signOuts).toEqual([{ scope: 'local' }]);
    expect(state.cookies[MARKER_COOKIE].maxAge).toBe(0);
    expect(state.writes).toEqual([{ table: 'profiles', id: USER, active_collective_id: null }]);
  });

  it.each([
    ['the token is bad', () => { state.cookies[STASH_COOKIE].value = 'forged'; }],
    ['the token belongs to a non-superadmin', () => { state.stashOwner = USER; }],
    ['there is no token', () => { delete state.cookies[STASH_COOKIE]; }],
  ])('goes to the login page, signed out, when %s', async (_, break_) => {
    viewing(); break_();
    const res = await press();
    expect(res.headers.get('location')).toBe('/login');
    expect(state.current).toBeNull();
    expect(state.writes).toEqual([]);
  });

  it('cannot be triggered from another site', async () => {
    viewing();
    expect((await press({ 'sec-fetch-site': 'cross-site' })).status).toBe(403);
    expect(state.current.id).toBe(USER);
  });
});

describe('view only', () => {
  const marker = JSON.stringify({ t: USER, exp: 2000 });
  const ask = (method, pathname, over = {}) => guardViewOnly({ method, pathname, marker, now: 1000, ...over });

  it('lets reads, the workspace switch and exit through', () => {
    expect(ask('GET', '/api/quotes/1')).toBeNull();
    expect(ask('PATCH', '/api/auth/context')).toBeNull();
    expect(ask('POST', EXIT_PATH)).toBeNull();
  });

  it.each([
    ['POST', '/api/quotes'], ['PATCH', '/api/auth/profile'], ['DELETE', '/api/auth/account'],
    ['POST', '/api/checkout'], ['PUT', '/api/website'], ['GET', '/api/billing/portal'],
    ['POST', '/api/superadmin/impersonation'],
  ])('refuses %s %s', (method, path) => expect(ask(method, path).status).toBe(403));

  it('swallows the writes pages send by themselves', () => {
    expect(ask('POST', '/api/audit')).toEqual({ status: 204 });
    expect(ask('PATCH', '/api/threads/7/read')).toEqual({ status: 204 });
  });

  it('refuses even reads once expired or unreadable, but never exit', () => {
    expect(ask('GET', '/api/quotes', { now: 3000 }).status).toBe(403);
    expect(ask('GET', '/api/quotes', { marker: 'garbage' }).status).toBe(403);
    expect(ask('POST', EXIT_PATH, { now: 3000 })).toBeNull();
  });

  it('recognises the marker among other cookies', () => {
    expect(isViewOnly(new Request('http://t', { headers: { cookie: `a=1; ${MARKER_COOKIE}=x` } }))).toBe(true);
    expect(isViewOnly(new Request('http://t', { headers: { cookie: `not_${MARKER_COOKIE}=x` } }))).toBe(false);
  });
});
