import { LABEL_COOKIE, BASE_PATH, EXIT_PATH } from '@/lib/impersonation';
import { apiFetch } from '@/lib/apiFetch';

/** { name, exp } while viewing as a user, otherwise null. */
export function readView() {
  if (typeof document === 'undefined') return null;
  const raw = document.cookie.split('; ').find(c => c.startsWith(`${LABEL_COOKIE}=`));
  if (!raw) return null;
  try { return JSON.parse(decodeURIComponent(raw.slice(LABEL_COOKIE.length + 1))); } catch { return { name: '', exp: 0 }; }
}

export const isViewing = () => !!readView();

/** Signs in as the user and reloads, so nothing of the superadmin's state survives. */
export async function viewAsUser(userId) {
  const res = await apiFetch(BASE_PATH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId }),
  });
  if (!res.ok) throw new Error((await res.json()).error || 'Could not open the view.');
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full reload is the point
  window.location.assign('/dashboard');
}

// A plain form post: it works even when the app's own data or scripts have failed.
export function exitView() {
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = EXIT_PATH;
  document.body.appendChild(form);
  form.submit();
}
