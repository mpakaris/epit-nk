/** Supabase sign-in errors are English: pick our own text, never show theirs. */
export function authErrorText(err, T, fallback) {
  const raw = `${err?.code || ''} ${err?.message || ''}`;
  if (/invalid_credentials|invalid login credentials/i.test(raw)) return T.errBadCreds;
  if (/email_not_confirmed|email not confirmed/i.test(raw)) return T.errNotConfirmed;
  if (/rate.?limit/i.test(raw)) return T.errRateLimit;
  return fallback;
}
