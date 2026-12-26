// What the plans cost. Creem charges in euros (it has no HUF), so the euro amount is the
// price and the forint amount is only a guide. These must match the Creem products;
// taken from the test-mode products on 2026-12-26.
export const PRICE_EUR = { basic: 10.99, premium: 17.5, s: 15, m: 30, l: 45 };

// ECB reference rate of 2026-12-24
export const HUF_PER_EUR = 365.58;

export function formatEur(amount, locale = 'hu') {
  return new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR', minimumFractionDigits: Number.isInteger(amount) ? 0 : 2 }).format(amount);
}

/** Rounded to 100 Ft, so that it does not read as an exact charge. */
export function approxHuf(amount) {
  const rounded = String(Math.round((amount * HUF_PER_EUR) / 100) * 100);
  return `≈ ${rounded.replace(/\B(?=(\d{3})+$)/g, ' ')} Ft`;
}

export const withHuf = (amount, locale) => `${formatEur(amount, locale)} (${approxHuf(amount)})`;

/** e.g. "10,99 € (≈ 4 000 Ft)" */
export const planPrice = (key, locale) => withHuf(PRICE_EUR[key], locale);
