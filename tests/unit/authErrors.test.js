import { describe, it, expect } from 'vitest';
import { authErrorText } from '@/lib/authErrors';
import { AUTH_I18N } from '@/lib/landingI18n';

const T = AUTH_I18N.hu;

describe('sign-in error texts', () => {
  it('translates the errors Supabase sends', () => {
    expect(authErrorText(new Error('Invalid login credentials'), T, 'x')).toBe(T.errBadCreds);
    expect(authErrorText({ code: 'email_not_confirmed' }, T, 'x')).toBe(T.errNotConfirmed);
    expect(authErrorText(new Error('email rate limit exceeded'), T, 'x')).toBe(T.errRateLimit);
  });

  it('never passes an unknown message through', () => {
    expect(authErrorText(new TypeError('Failed to fetch'), T, T.errLogin)).toBe(T.errLogin);
  });

  it('has every text in all three languages', () => {
    for (const lang of ['hu', 'de', 'en']) for (const key of ['errBadCreds', 'errLogin', 'errNotConfirmed', 'errRateLimit']) expect(AUTH_I18N[lang][key]).toBeTruthy();
  });
});
