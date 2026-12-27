import { describe, it, expect, vi, beforeEach } from 'vitest';

const state = vi.hoisted(() => ({ profile: null, token: null, pattern: null, updates: [], mails: [] }));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: table => {
      const q = {
        select: () => q, eq: () => q, is: () => q,
        ilike: (_col, value) => { state.pattern = value; return q; },
        update: values => { state.updates.push({ table, values }); return q; },
        insert: async () => ({ error: null }),
        maybeSingle: async () => ({ data: table === 'profiles' ? state.profile : state.token, error: null }),
        single: async () => ({ data: state.profile }),
      };
      return q;
    },
    auth: { admin: { updateUserById: async () => ({ error: null }) } },
  }),
}));
vi.mock('@/lib/email', () => ({ sendEmail: vi.fn(async mail => { state.mails.push(mail); }) }));
vi.mock('@/lib/audit', () => ({ logAudit: () => {} }));
vi.mock('@/lib/rateLimitGlobal', () => ({ globalRateLimit: async () => ({ allowed: true }) }));
vi.mock('@/lib/rateLimit', () => ({ getClientIp: () => '1.1.1.1' }));

import { POST as request } from '@/app/api/auth/request-password-reset/route';
import { POST as confirm } from '@/app/api/auth/confirm-password-reset/route';
import { likeEscape } from '@/lib/likeEscape';

const call = (route, body) => route(new Request('https://evil.example/api', { method: 'POST', body: JSON.stringify(body) }));

beforeEach(() => {
  Object.assign(state, { profile: { id: 'u1', email: 'john.doe@x.hu', locale: 'en' }, token: null, pattern: null, updates: [], mails: [] });
  process.env.NEXT_PUBLIC_APP_URL = 'https://app.example';
  delete process.env.BREVO_SMTP_USER;
  delete process.env.BREVO_SMTP_PASS;
});

describe('password reset request', () => {
  it('sends through sendEmail without the old mail settings, in the user language, with no copy', async () => {
    expect((await call(request, { email: 'john.doe@x.hu' })).status).toBe(200);
    expect(state.mails[0]).toMatchObject({ noBcc: true, locale: 'en', subject: 'Password reset – OkosSzaki' });
    expect(state.mails[0].html).toContain('https://app.example/change-password?token=');
  });

  it('never matches or mails a look-alike address', async () => {
    await call(request, { email: 'john_doe@x.hu' });
    expect(state.pattern).toBe('john\\_doe@x.hu');
    expect(state.mails[0].to).toBe('john.doe@x.hu');
    expect(likeEscape('a%b\\c')).toBe('a\\%b\\\\c');
  });

  it('sends nothing for an unknown address', async () => {
    state.profile = null;
    expect((await call(request, { email: 'nobody@x.hu' })).status).toBe(200);
    expect(state.mails).toHaveLength(0);
  });
});

describe('password reset confirmation', () => {
  const body = { token: 'abc', password: 'long-enough-1' };
  const later = new Date(Date.now() + 60000).toISOString();

  it.each([
    ['unknown', null],
    ['used', { id: 't', user_id: 'u1', expires_at: later, used_at: later }],
    ['expired', { id: 't', user_id: 'u1', expires_at: '2020-01-01', used_at: null }],
  ])('refuses an %s token', async (_name, token) => {
    state.token = token;
    expect((await call(confirm, body)).status).toBe(400);
    expect(state.updates).toHaveLength(0);
  });

  it('refuses a token that is not text', async () => {
    expect((await call(confirm, { token: { a: 1 }, password: 'long-enough-1' })).status).toBe(400);
  });

  it('ends a forced password change', async () => {
    state.token = { id: 't', user_id: 'u1', expires_at: later, used_at: null };
    expect((await call(confirm, body)).status).toBe(200);
    expect(state.updates).toContainEqual({ table: 'profiles', values: { must_change_password: false } });
  });
});
