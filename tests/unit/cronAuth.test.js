import { describe, it, expect, afterEach } from 'vitest';
import { isCronRequest } from '../../src/lib/cronAuth';

const req = headers => new Request('http://x', { headers });
const original = process.env.CRON_SECRET;
afterEach(() => { if (original === undefined) delete process.env.CRON_SECRET; else process.env.CRON_SECRET = original; });

describe('isCronRequest', () => {
  it('accepts the Vercel header and the manual one', () => {
    process.env.CRON_SECRET = 's';
    expect(isCronRequest(req({ authorization: 'Bearer s' }))).toBe(true);
    expect(isCronRequest(req({ 'x-cron-secret': 's' }))).toBe(true);
  });
  it('rejects wrong or missing values', () => {
    process.env.CRON_SECRET = 's';
    expect(isCronRequest(req({ authorization: 'Bearer t' }))).toBe(false);
    expect(isCronRequest(req({}))).toBe(false);
  });
  it('fails closed without a secret', () => {
    delete process.env.CRON_SECRET;
    expect(isCronRequest(req({ authorization: 'Bearer undefined' }))).toBe(false);
  });
});
