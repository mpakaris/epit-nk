/**
 * The client portal's 6-digit login codes. The caps live in portal_otps itself, so they
 * hold across server instances. A wrong or right attempt is a row with code 'FAILED',
 * which is already used and so can never log anyone in.
 */
import { randomInt } from 'node:crypto';

export const CODE_MINUTES = 15;
export const MAX_ATTEMPTS = 10; // per address in 15 minutes
export const MAX_CODES = 5;     // per address in an hour
const ATTEMPT = 'FAILED';

const ago = ms => new Date(Date.now() - ms).toISOString();
const ADDRESS = /^[^\s@<>,;:"()]+@[^\s@<>,;:"()]+\.[^\s@<>,;:"()]+$/;

/** The address in lower case, or null when it is not exactly one address. */
export function portalEmail(value) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return email.length <= 254 && ADDRESS.test(email) ? email : null;
}

function check({ error }) {
  if (error) throw new Error(error.message);
}

/** @returns {Promise<string|null>} a new code, or null when this address asked too often. */
export async function issueCode(admin, email) {
  check(await admin.from('portal_otps').delete().eq('email', email).lt('created_at', ago(24 * 60 * 60 * 1000)));
  const asked = await admin.from('portal_otps').select('id', { count: 'exact', head: true })
    .eq('email', email).neq('code', ATTEMPT).gt('created_at', ago(60 * 60 * 1000));
  check(asked);
  if (asked.count >= MAX_CODES) return null;

  // Only the newest code works. Used rows stay, so asking again does not reset the count.
  check(await admin.from('portal_otps').update({ used_at: new Date().toISOString() }).eq('email', email).is('used_at', null));
  const code = String(randomInt(100000, 1000000));
  check(await admin.from('portal_otps').insert({ email, code, expires_at: new Date(Date.now() + CODE_MINUTES * 60 * 1000).toISOString() }));
  return code;
}

/** @returns {Promise<'ok'|'wrong'|'locked'>} Throws on a database error: never logs in then. */
export async function redeemCode(admin, email, code) {
  const attempts = async () => {
    const result = await admin.from('portal_otps').select('id', { count: 'exact', head: true })
      .eq('email', email).eq('code', ATTEMPT).gt('created_at', ago(CODE_MINUTES * 60 * 1000));
    check(result);
    return result.count;
  };
  if (await attempts() >= MAX_ATTEMPTS) return 'locked';
  // Recorded before checking, so parallel guesses all count.
  const now = new Date().toISOString();
  check(await admin.from('portal_otps').insert({ email, code: ATTEMPT, used_at: now, expires_at: now }));
  if (await attempts() > MAX_ATTEMPTS) return 'locked';

  // Using the code and checking it is one statement, so it works once.
  const used = await admin.from('portal_otps').update({ used_at: now })
    .eq('email', email).eq('code', code).is('used_at', null).gt('expires_at', now).select('id');
  check(used);
  return used.data?.length ? 'ok' : 'wrong';
}
