// Reads public Google Maps data through SerpApi. Server only. It cannot change anything on Google.

export class LookupError extends Error {
  constructor(message, status = 502) { super(message); this.status = status; }
}

function apiKey() {
  const key = process.env.NODE_ENV === 'production' ? process.env.SERP_API_KEY_PROD : process.env.SERP_API_KEY_DEV;
  if (!key) throw new LookupError('The SerpApi key is not set on this server.', 503);
  return key;
}

/** One search, on Google Maps unless `engine` says otherwise. Each call uses one search of the SerpApi quota. */
export async function serpLookup(params) {
  const url = new URL('https://serpapi.com/search.json');
  url.search = new URLSearchParams({ engine: 'google_maps', hl: 'en', ...params, api_key: apiKey() }).toString();

  let res;
  let body;
  try {
    res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(30_000) });
    body = await res.json();
  } catch {
    // Never pass the original error on: it can contain the address with the key.
    throw new LookupError('SerpApi did not answer. Try again.');
  }
  if (res.status === 429) throw new LookupError('The SerpApi search limit is used up.', 429);
  // "No results" arrives as an error text but is a normal answer
  if (body.error && /hasn't returned any results/i.test(body.error)) return {};
  if (!res.ok || body.error) {
    if (/invalid `?(place_id|data_cid|data_id)/i.test(body.error || '')) {
      throw new LookupError('Google Maps does not recognise this ID. Paste the business’s full Maps link instead.', 400);
    }
    // SerpApi's own reason, with the key removed in case it is quoted
    const reason = String(body.error || `HTTP ${res.status}`).replaceAll(url.searchParams.get('api_key'), '…').slice(0, 200);
    throw new LookupError(`SerpApi refused the search: ${reason}`);
  }
  return body;
}
