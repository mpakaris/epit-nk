import { describe, it, expect, vi } from 'vitest';
import hu from '../../messages/hu.json';
import de from '../../messages/de.json';
import en from '../../messages/en.json';
import { checkoutErrorKey, forgetCheckout, nextCheck, readConfirmation, recallCheckout, rememberCheckout } from '@/lib/checkoutPolling';

describe('checkout window', () => {
  it('counts only ok as paid', () => {
    expect(readConfirmation(200, { ok: true })).toBe('paid');
    expect(readConfirmation(202, { pending: true })).toBe('pending');
    expect(readConfirmation(429, null)).toBe('pending');
    expect(readConfirmation(403, {})).toBe('failed');
  });
  it('waits as long as the person pays, but not forever after completion', () => {
    expect(nextCheck({}, 1e12)).toBeGreaterThan(0);
    expect(nextCheck({ completedAt: 1000 }, 2000)).toBeGreaterThan(0);
    expect(nextCheck({ completedAt: 1000 }, 1000 + 3 * 60_000)).toBe(null);
  });
  it('keeps checking for a minute after the window is closed', () => {
    expect(nextCheck({ closedAt: 1000 }, 30_000)).toBeGreaterThan(0);
    expect(nextCheck({ closedAt: 1000 }, 62_000)).toBe(null);
  });
  it('remembers the last checkout for an hour', () => {
    const store = {};
    vi.stubGlobal('localStorage', { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: k => { delete store[k]; } });
    rememberCheckout('ch_1', { name: 'A' }, 1000);
    expect(recallCheckout(2000)).toMatchObject({ checkoutId: 'ch_1', meta: { name: 'A' } });
    expect(recallCheckout(1000 + 2 * 3_600_000)).toBe(null);
    forgetCheckout();
    expect(recallCheckout(2000)).toBe(null);
    vi.unstubAllGlobals();
  });
  it('has a sentence in all three languages for every error', () => {
    const codes = ['session', 'already_subscribed', 'team_already_subscribed', 'not_owner', 'unverifiable', 'offline', 'no_basic', 'not_changeable', 'upgrade_failed', 'rate_limited', 'unknown'];
    for (const messages of [hu, de, en]) {
      for (const code of codes) expect(messages.subscription[checkoutErrorKey(code)]).toBeTruthy();
    }
    expect(checkoutErrorKey(undefined, 401)).toBe('checkoutSession');
  });
});
