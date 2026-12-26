// Emails the owner when something on the server fails. This is the app's only error monitoring.
// No audit log here: it needs the same database that may be what just failed.
import { sendEmail } from '@/lib/email';
import { escapeHtml } from '@/lib/escapeHtml';

const HOUR = 60 * 60 * 1000;
const MAX_PER_HOUR = 10; // all alerts together; per server instance, so approximate
const TIMEOUT = 3000;

let sentAt = new Map(); // key -> time of the last alert

export const resetAlerts = () => { sentAt = new Map(); };

/** Error texts can carry names, emails, ids or row values. */
export function redact(text) {
  return String(text ?? '')
    .replace(/[^\s@"'()=]+@[^\s@"'()=]+/g, '[email]')
    .replace(/=\([^)]*\)/g, '=([value])')
    .replace(/"[^"]*"|'[^']*'/g, '[value]')
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '[id]')
    .replace(/[A-Za-z0-9_\-.]{25,}/g, '[token]')
    .replace(/\d{6,}/g, '[number]')
    .slice(0, 200);
}

function claim(key, now) {
  for (const [k, at] of sentAt) if (now - at >= HOUR) sentAt.delete(k);
  if (sentAt.has(key) || sentAt.size >= MAX_PER_HOUR) return false;
  sentAt.set(key, now);
  return true;
}

/**
 * At most one email per label an hour. Never throws, waits at most 3 seconds.
 * `label` is a fixed text or a route template, never a real path or request data.
 */
export async function alertOwner(label, { status, method, error } = {}) {
  if (process.env.VERCEL_ENV !== 'production') return false;
  const to = process.env.ADMIN_EMAIL || process.env.SMTP_FROM_EMAIL;
  if (!to || !process.env.RESEND_API_KEY) {
    console.warn('[alert] not sent: ADMIN_EMAIL or RESEND_API_KEY is missing');
    return false;
  }
  if (!claim([label, method, status].join(' '), Date.now())) return false;

  const rows = Object.entries({
    Where: label, Method: method, Status: status,
    Error: error && redact(`${error.name || 'Error'}: ${error.message ?? error}`),
    Code: error?.code, Digest: error?.digest,
    Time: new Date().toISOString(),
  }).filter(([, value]) => value);

  let timer;
  try {
    await Promise.race([
      sendEmail({
        to,
        subject: `OkosSzaki alert: ${label}`,
        html: rows.map(([k, v]) => `<p><b>${k}:</b> ${escapeHtml(v)}</p>`).join(''),
        noBcc: true,
        skipLog: true,
      }),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), TIMEOUT); }),
    ]);
    return true;
  } catch (err) {
    console.error('[alert] could not send:', err.message);
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** Alerts on a 5xx answer. Thrown errors are reported by instrumentation.js. */
export function withFailureAlert(label, handler) {
  return async (request, context) => {
    const response = await handler(request, context);
    if (response.status >= 500) await alertOwner(label, { status: response.status, method: request.method });
    return response;
  };
}
