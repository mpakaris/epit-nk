// A Google Maps link or business ID, turned into a lookup. Accepted: place ID (ChIJ…),
// business number (cid), data ID (0x…:0x…), a Maps link, or a maps.app.goo.gl share link.

const SHORT_HOSTS = ['maps.app.goo.gl', 'goo.gl'];
const GOOGLE_HOST = /(^|\.)google\.[a-z]{2,3}(\.[a-z]{2})?$/;

const fromDataId = (dataId) => ({ data_cid: BigInt(dataId.split(':')[1]).toString() });

export function parseRef(text) {
  let value = String(text || '').trim();
  if (/^ChIJ[\w-]{10,}$/.test(value)) return { place_id: value };
  if (/^\d{8,20}$/.test(value)) return { data_cid: value };
  if (/^0x[0-9a-f]+:0x[0-9a-f]+$/i.test(value)) return fromDataId(value);

  let url;
  try { url = new URL(value); } catch { return null; }
  if (!GOOGLE_HOST.test(url.hostname)) return null;
  const cid = url.searchParams.get('cid');
  if (/^\d{8,20}$/.test(cid || '')) return { data_cid: cid };
  try { value = decodeURIComponent(value); } catch { /* keep it as typed */ }
  const dataId = value.match(/!1s(0x[0-9a-f]+:0x[0-9a-f]+)/i);
  if (dataId) return fromDataId(dataId[1]);
  const placeId = value.match(/(?:place_id[=:]|!19s)(ChIJ[\w-]{10,})/);
  return placeId ? { place_id: placeId[1] } : null;
}

/** As parseRef, and follows a share link to the full one. Only Google's own short hosts are fetched. */
export async function resolveRef(text, request = fetch) {
  let url;
  try { url = new URL(String(text).trim()); } catch { return parseRef(text); }
  if (url.protocol !== 'https:' || !SHORT_HOSTS.includes(url.hostname)) return parseRef(text);
  try {
    const res = await request(url, { redirect: 'manual', signal: AbortSignal.timeout(10_000) });
    return parseRef(res.headers.get('location'));
  } catch {
    return null;
  }
}
