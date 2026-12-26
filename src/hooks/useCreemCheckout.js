'use client';

// One payment in Creem's embedded window (their @creem_io/embed), on phone and desktop. The
// window stays inside our sheet or dialog; it closes when our server confirms with Creem that the checkout is paid. Creem's
// "completed" message only makes us ask sooner, it is never proof of payment.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocale } from 'next-intl';
import { mount } from '@creem_io/embed';
import { apiFetch } from '@/lib/apiFetch';
import {
  checkoutErrorKey, forgetCheckout, nextCheck, readConfirmation, recallCheckout, rememberCheckout,
} from '@/lib/checkoutPolling';

// Apple Pay is hidden inside an embedded form (the outer page's domain is not Creem's), so
// Apple devices also get a link to the same checkout on Creem's own page.
function applePayUrl(checkoutUrl, locale) {
  try {
    if (!window.ApplePaySession?.canMakePayments()) return null;
    const url = new URL(checkoutUrl);
    url.searchParams.set('locale', locale);
    return url.toString();
  } catch {
    return null;
  }
}

async function askServer(checkoutId) {
  try {
    const res = await apiFetch('/api/checkout/confirm', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ checkoutId }),
    });
    return readConfirmation(res.status, await res.json().catch(() => null));
  } catch {
    return 'pending'; // offline for a moment: ask again
  }
}

/**
 * onDone(outcome, meta): outcome is 'paid', 'pending', 'failed' or 'cancelled'.
 * 'cancelled' can be followed by 'paid' when the window was closed during processing.
 */
export function useCreemCheckout({ onDone }) {
  const locale = useLocale();
  const [session, setSession] = useState(null); // { url }
  const [container, setContainer] = useState(null);
  const live = useRef({});
  const done = useRef(onDone);
  const starting = useRef(false);
  useEffect(() => { done.current = onDone; });

  // Takes the window away. What is being checked stays in `live`.
  const hide = useCallback(() => {
    clearTimeout(live.current.timer);
    setSession(null);
  }, []);

  /** A window that was closed only speaks up when the money did arrive. */
  const check = useCallback(async function poll() {
    const run = live.current;
    if (!run.checkoutId || run.busy) return;
    clearTimeout(run.timer);
    run.busy = true;
    const outcome = await askServer(run.checkoutId);
    run.busy = false;
    if (live.current !== run) return; // replaced by a newer checkout

    const wait = outcome === 'pending' ? nextCheck(run, Date.now()) : null;
    if (wait !== null) { run.timer = setTimeout(poll, wait); return; }
    if (outcome !== 'pending') forgetCheckout();
    hide();
    live.current = {};
    if (outcome === 'paid' || !run.closedAt || run.completedAt) done.current(outcome, run.meta);
  }, [hide]);

  /** Creates the checkout and opens the window. When that fails: { errorKey } in `subscription`. */
  const start = useCallback(async ({ productId, collectiveId }, meta) => {
    if (starting.current || (live.current.checkoutId && !live.current.closedAt)) return {};
    starting.current = true;
    try {
      // The last window may have been closed while its payment was still going through
      const last = recallCheckout();
      if (last && await askServer(last.checkoutId) === 'paid') {
        forgetCheckout();
        clearTimeout(live.current.timer);
        live.current = {};
        done.current('paid', last.meta);
        return {};
      }
      const res = await apiFetch('/api/checkout', {
        quiet: true, method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId, collectiveId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!data.checkoutUrl || !data.checkoutId) return { errorKey: checkoutErrorKey(data.code, res.status) };
      clearTimeout(live.current.timer);
      live.current = { checkoutId: data.checkoutId, meta };
      live.current.timer = setTimeout(check, nextCheck(live.current, Date.now()));
      rememberCheckout(data.checkoutId, meta);
      setSession({ url: data.checkoutUrl, applePayUrl: applePayUrl(data.checkoutUrl, locale) });
      return {};
    } catch (err) {
      return { errorKey: checkoutErrorKey(['offline', 'network'].includes(err?.kind) ? 'offline' : null) };
    } finally {
      starting.current = false;
    }
  }, [check, locale]);

  /** The person closed the window. The screen is usable at once; we go on checking. */
  const close = useCallback(() => {
    const run = live.current;
    hide();
    if (!run.checkoutId) return;
    run.closedAt = Date.now();
    done.current('cancelled', run.meta);
    check();
  }, [check, hide]);

  // A checkout that was open when the page was left or reloaded
  useEffect(() => {
    const last = recallCheckout();
    if (!last || live.current.checkoutId) return;
    live.current = { checkoutId: last.checkoutId, meta: last.meta || {}, closedAt: Date.now() };
    check();
  }, [check]);

  useEffect(() => {
    if (!container || !session) return;
    const frame = mount({
      checkoutUrl: session.url,
      container,
      locale, // Creem's own messages (declined, expired) in the app's language
      onComplete: ({ checkoutId, redirectUrl }) => {
        if (checkoutId && checkoutId !== live.current.checkoutId) return;
        // A return URL set on the product in Creem would move the whole app away after 3 s
        if (redirectUrl) frame.destroy();
        live.current.completedAt = Date.now();
        check();
      },
    });
    return () => frame.destroy();
  }, [container, session, check, locale]);

  // Phones freeze timers in the background (card apps, 3-D Secure)
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      clearTimeout(live.current.timer);
    };
  }, [check]);

  return { session, isOpen: !!session, setContainer, start, close };
}
