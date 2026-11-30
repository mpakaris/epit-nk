/**
 * Shared utilities for the pricing scraper.
 * All adapters import from here.
 */

export const BOT_UA = 'Mozilla/5.0 (compatible; pricing-bot/1.0)';

export async function pricingFetch(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      'User-Agent': BOT_UA,
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'hu-HU,hu;q=0.9',
      ...options.headers,
    },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res;
}

export function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

/** Extract <meta property="X" content="..."> or <meta name="X" content="..."> */
export function getMeta(html, key) {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const r1 = new RegExp(`<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["']`, 'i');
  const r2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["']`, 'i');
  const m1 = html.match(r1);
  if (m1) return decodeHtmlEntities(m1[1]);
  const m2 = html.match(r2);
  return m2 ? decodeHtmlEntities(m2[1]) : null;
}

/** Parse "2 190" or "2.190" → 2190 (HUF uses space as thousands separator) */
export function parseHuf(raw) {
  if (!raw) return null;
  const cleaned = String(raw).replace(/\s/g, '').replace(/\./g, '').replace(/,/g, '').replace(/[^\d]/g, '');
  const n = parseInt(cleaned, 10);
  return isNaN(n) ? null : n;
}

export function decodeHtmlEntities(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}
