// The rules of useCreemCheckout, without React.

const WHILE_PAYING = 5000;
const AFTER_COMPLETED = 3000;
const GIVE_UP_AFTER = 2 * 60 * 1000; // counted from Creem's "completed"
const AFTER_CLOSE = 60 * 1000;

/** @returns {'paid'|'failed'|'pending'} what /api/checkout/confirm said */
export function readConfirmation(status, body) {
  if (status === 200 && body?.ok) return 'paid';
  if ([402, 403, 409].includes(status)) return 'failed';
  return 'pending';
}

/**
 * Milliseconds until the next check, or null to stop. There is no limit while the window is open.
 * After it is closed the payment may still be processing, so keep asking for a while.
 */
export function nextCheck({ completedAt, closedAt }, now) {
  if (closedAt) return now - closedAt > AFTER_CLOSE ? null : AFTER_COMPLETED;
  if (!completedAt) return WHILE_PAYING;
  return now - completedAt > GIVE_UP_AFTER ? null : AFTER_COMPLETED;
}

// The last checkout, kept on the device: a phone may reload the app while the person is in
// their banking app, and the payment still has to be picked up.
const KEY = 'okos_checkout';
const KEEP_FOR = 60 * 60 * 1000;

export function rememberCheckout(checkoutId, meta, now = Date.now()) {
  try { localStorage.setItem(KEY, JSON.stringify({ checkoutId, meta, at: now })); } catch {}
}

export function recallCheckout(now = Date.now()) {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    return saved?.checkoutId && now - saved.at < KEEP_FOR ? saved : null;
  } catch { return null; }
}

export function forgetCheckout() {
  try { localStorage.removeItem(KEY); } catch {}
}

// Our API answers in Hungarian; the app shows its own sentence for the code instead.
const ERROR_KEYS = {
  session: 'checkoutSession', already_subscribed: 'checkoutAlready', team_already_subscribed: 'checkoutTeamAlready',
  not_owner: 'checkoutNotOwner', unverifiable: 'checkoutUnverifiable', offline: 'checkoutOffline',
  no_basic: 'checkoutNoBasic', not_changeable: 'checkoutNotChangeable', upgrade_failed: 'checkoutUpgradeFailed',
  rate_limited: 'checkoutTooMany',
};

/** Key in the `subscription` namespace for an error code of the checkout and upgrade routes. */
export function checkoutErrorKey(code, status) {
  if (status === 401) return ERROR_KEYS.session;
  return ERROR_KEYS[code] || 'checkoutError';
}
