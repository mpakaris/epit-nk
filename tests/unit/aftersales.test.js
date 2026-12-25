import { describe, it, expect } from 'vitest';
import { aftersalesEmail, cleanFields, hashToken, isGoogleUrl, newToken } from '@/lib/aftersales';

describe('aftersales email', () => {
  it('accepts only Google review links', () => {
    for (const ok of ['https://g.page/r/abc/review', 'https://maps.app.goo.gl/x', 'https://search.google.com/local/writereview?placeid=1', 'https://www.google.hu/maps'])
      expect(isGoogleUrl(ok)).toBe(true);
    for (const bad of ['http://g.page/r/abc', 'https://google.com.evil.io/x', 'https://evilgoogle.com', 'javascript:alert(1)', 'abc'])
      expect(isGoogleUrl(bad)).toBe(false);
  });

  it('checks the fields of each kind', () => {
    expect(cleanFields({ kind: 'bonus', percent: 10, days: 7 })).toMatchObject({ percent: 10, days: 7, locale: 'hu' });
    expect(cleanFields({ kind: 'bonus', percent: 0, days: 7 })).toEqual({ error: 'percent' });
    expect(cleanFields({ kind: 'review', googleUrl: 'https://example.com' })).toEqual({ error: 'googleUrl' });
    expect(cleanFields({ kind: 'other' })).toEqual({ error: 'kind' });
  });

  it('escapes what people typed, shows the end date and how to stop', () => {
    const { subject, html } = aftersalesEmail({
      fields: { kind: 'bonus', locale: 'en', percent: 20, days: 7, message: '<script>x</script>' },
      from: 'Kovács Kft', clientName: 'A & B', now: new Date('2026-12-25T12:00:00Z'),
    });
    expect(subject).toBe('Kovács Kft: 20% off your next job');
    expect(html).toContain('1 January 2027');
    expect(html).toContain('A &amp; B');
    expect(html).not.toContain('<script>');
    expect(html).toContain('reply to this email');
  });

  it('stores only a hash of the link token', () => {
    const token = newToken();
    expect(hashToken(token)).not.toContain(token);
  });
});
