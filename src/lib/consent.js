// Analytics consent. Nothing that tracks may load before the visitor says yes.
export const CONSENT_KEY = 'okosszaki_cookie_consent'; // 'granted' | 'denied'
const CHANGED = 'okosszaki:consent';
const OPEN = 'okosszaki:consent-open';

export const analyticsConfigured = () =>
  !!(process.env.NEXT_PUBLIC_GTM_ID || process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID);

export function readConsent() {
  try { return localStorage.getItem(CONSENT_KEY); } catch { return null; }
}

export function writeConsent(value) {
  const before = readConsent();
  try { localStorage.setItem(CONSENT_KEY, value); } catch {}
  window.dispatchEvent(new Event(CHANGED));
  // A script that is already running can only be stopped by loading the page again
  if (before === 'granted' && value !== 'granted') window.location.reload();
}

export function onConsentChange(handler) {
  window.addEventListener(CHANGED, handler);
  return () => window.removeEventListener(CHANGED, handler);
}

export const openConsentBanner = () => window.dispatchEvent(new Event(OPEN));

export function onConsentBannerRequest(handler) {
  window.addEventListener(OPEN, handler);
  return () => window.removeEventListener(OPEN, handler);
}
