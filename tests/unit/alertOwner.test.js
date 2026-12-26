import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const sendEmail = vi.fn();
vi.mock('@/lib/email', () => ({ sendEmail: (...a) => sendEmail(...a) }));
const { alertOwner, withFailureAlert, redact, resetAlerts } = await import('../../src/lib/alertOwner');

beforeEach(() => {
  resetAlerts();
  sendEmail.mockReset().mockResolvedValue({});
  vi.stubEnv('VERCEL_ENV', 'production');
  vi.stubEnv('ADMIN_EMAIL', 'owner@example.com');
  vi.stubEnv('RESEND_API_KEY', 'key');
});
afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });

const request = () => new Request('http://x', { method: 'POST', body: 'raw' });

describe('alertOwner', () => {
  it('sends one email per label an hour, however often it fails', async () => {
    vi.useFakeTimers();
    for (let i = 0; i < 50; i++) await alertOwner('bad signature');
    expect(sendEmail).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(60 * 60 * 1000);
    await alertOwner('bad signature');
    expect(sendEmail).toHaveBeenCalledTimes(2);
  });
  it('caps all alerts together', async () => {
    for (let i = 0; i < 40; i++) await alertOwner(`route ${i}`);
    expect(sendEmail).toHaveBeenCalledTimes(10);
  });
  it('stays quiet outside production', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview');
    await alertOwner('x');
    expect(sendEmail).not.toHaveBeenCalled();
  });
  it('removes personal data from error texts', () => {
    const out = redact('Key (email)=(anna@example.com) "Kis Anna" +36301234567 3f2b8c1a-1111-2222-3333-444455556666');
    for (const secret of ['anna', 'Kis', '36301234567', '3f2b8c1a']) expect(out).not.toContain(secret);
  });
});

describe('withFailureAlert', () => {
  it('returns the same response, leaves the body unread and alerts only on 5xx', async () => {
    for (const status of [200, 401, 500]) {
      resetAlerts(); sendEmail.mockClear();
      const response = new Response('x', { status });
      const req = request();
      expect(await withFailureAlert('hook', async () => response)(req)).toBe(response);
      expect(req.bodyUsed).toBe(false);
      expect(sendEmail).toHaveBeenCalledTimes(status >= 500 ? 1 : 0);
    }
  });
  it('still answers when the mail service hangs', async () => {
    vi.useFakeTimers();
    sendEmail.mockReturnValue(new Promise(() => {}));
    const done = withFailureAlert('hook', async () => new Response('x', { status: 500 }))(request());
    await vi.advanceTimersByTimeAsync(3000);
    expect((await done).status).toBe(500);
  });
});
