// fetch for our own API. Callers use it exactly like fetch: same Response, same throw on a
// dropped connection. In addition, a failure is never silent and always has a readable message.

import { AppError, kindOf, kindOfThrown, readableServerMessage, isRawServerError } from '@/lib/errors';
import { errorText, reportFailure } from '@/lib/feedbackBus';

const READ_TIMEOUT = 30_000;

// Background traffic, and calls whose "failures" are expected: never a dialog.
const QUIET = [
  '/api/audit', '/api/notifications',
  '/api/checkout/activate', '/api/checkout/confirm', '/api/ocr', '/api/invoice-ai', '/api/website/slug-check',
  // Startup (LoadingGate shows its own screen) and forms with inline errors.
  '/api/auth/profile?', '/api/auth/register', '/api/auth/request-password-reset', '/api/auth/confirm-password-reset',
];
// A failed read is worth a dialog only when it is the connection or the server.
const READ_REPORTS = ['offline', 'network', 'timeout', 'server'];

export async function apiFetch(url, { quiet = false, timeout = READ_TIMEOUT, ...options } = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const isRead = method === 'GET';
  const silent = quiet || QUIET.some(prefix => String(url).startsWith(prefix));
  const report = (error) => {
    if (silent) return;
    if (!isRead || READ_REPORTS.includes(error.kind)) reportFailure(error);
  };

  // Writes are never aborted: the server would carry on, and the person would save twice.
  const signal = options.signal || (isRead ? globalThis.AbortSignal?.timeout?.(timeout) : undefined);

  let res;
  try {
    res = await fetch(url, signal ? { ...options, signal } : options);
  } catch (err) {
    if (err?.name === 'AbortError') throw err; // the caller cancelled, or the page is leaving
    const kind = kindOfThrown(err, globalThis.navigator?.onLine !== false);
    const error = new AppError(kind, { message: errorText(isRead ? kind : `${kind}Write`) });
    report(error);
    throw error;
  }
  if (res.ok) return res;

  let body = null;
  try { body = await res.clone().json(); } catch { /* an HTML error page from a proxy or crash */ }
  const kind = kindOf(res.status, body);
  // "Only the owner" and "offer closed" are one sentence in the reader's language, also for screens that show body.error
  const ownSentence = kind === 'ownerOnly' || kind === 'offerClosed';
  report(new AppError(kind, { status: res.status, body, message: (!ownSentence && readableServerMessage(res.status, body)) || errorText(kind) }));

  if (body && !ownSentence && !isRawServerError(res.status, body)) return res;
  // Callers call res.json() next: give them a message instead of a parser error.
  return new Response(JSON.stringify({ ...body, error: errorText(kind) }), { status: res.status, headers: { 'Content-Type': 'application/json' } });
}
