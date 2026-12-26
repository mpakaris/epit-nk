// "View as user": the superadmin holds a real session of that user, view-only.
// Shared by the proxy, the API routes and the browser, so no server-only imports here.

export const MARKER_COOKIE = 'vu_mode';   // httpOnly: its presence makes the session view-only
export const LABEL_COOKIE  = 'vu_label';  // readable: what the banner shows
export const STASH_COOKIE  = 'vu_stash';  // httpOnly: the superadmin's refresh token
export const BASE_PATH     = '/api/superadmin/impersonation';
export const EXIT_PATH     = `${BASE_PATH}/exit`;
export const VIEW_MINUTES  = 60;

// Cookies outlive the view on purpose: the user's session does, and it must stay view-only.
const COOKIE_AGE = 400 * 24 * 60 * 60;
export const cookieOptions = ({ httpOnly = true, path = '/', sameSite = 'lax', maxAge = COOKIE_AGE } = {}) =>
  ({ httpOnly, path, sameSite, maxAge, secure: process.env.NODE_ENV === 'production' });

export function readMarker(value) {
  if (!value) return null;
  // An unreadable marker still means "viewing", and an expired one: fail closed.
  try { return JSON.parse(value); } catch { return { exp: 0 }; }
}

export const isViewOnly = (request) =>
  (request.headers.get('cookie') || '').split(';').some(c => c.trim().startsWith(`${MARKER_COOKIE}=`));

// Writes the app sends on its own while pages load: swallowed, so no error dialog appears.
const SILENT = [/^\/api\/audit$/, /^\/api\/threads\/[^/]+\/read$/, /^\/api\/notifications(\/|$)/];
// Reads that act on the user's behalf.
const BLOCKED_READS = [/^\/api\/billing\/portal$/];
// Switching workspace is how you see the team view; Exit restores the user's choice.
const ALLOWED_WRITES = [/^\/api\/auth\/context$/];

/** What the proxy does with an API call made while viewing: null lets it through. */
export function guardViewOnly({ pathname, method, marker, now = Date.now() }) {
  if (!marker) return null;
  if (pathname === EXIT_PATH) return null;
  const refuse = (error) => ({ status: 403, body: { error, code: 'VIEW_ONLY' } });
  if (!(readMarker(marker).exp > now)) return refuse('This view has expired. Press Exit.');
  if (BLOCKED_READS.some(r => r.test(pathname))) return refuse('Not available while viewing as a user.');
  if (['GET', 'HEAD', 'OPTIONS'].includes(method)) return null;
  if (SILENT.some(r => r.test(pathname))) return { status: 204 };
  if (ALLOWED_WRITES.some(r => r.test(pathname))) return null;
  return refuse('View only: nothing can be changed while viewing as a user.');
}
