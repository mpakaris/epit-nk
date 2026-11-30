/**
 * Firecrawl REST API client with API key rotation.
 *
 * Add keys to .env.local:
 *   FIRECRAWL_API_KEY=fc-key1
 *   FIRECRAWL_API_KEY_2=fc-key2
 *   FIRECRAWL_API_KEY_3=fc-key3
 *   ...up to FIRECRAWL_API_KEY_6
 *
 * Rotates to the next key when a key has used KEY_LIMIT calls within this run.
 * Since the weekly scrape is one long synchronous API call, module state persists
 * for the full run duration.
 */

const KEY_LIMIT = 950; // rotate before hitting 1000/month per key

// Collect all configured keys in order
function loadKeys() {
  const keys = [
    process.env.FIRECRAWL_API_KEY,
    process.env.FIRECRAWL_API_KEY_2,
    process.env.FIRECRAWL_API_KEY_3,
    process.env.FIRECRAWL_API_KEY_4,
    process.env.FIRECRAWL_API_KEY_5,
    process.env.FIRECRAWL_API_KEY_6,
  ].filter(Boolean);
  return keys;
}

let _keyIndex = 0;
let _callsOnKey = 0;

function getCurrentKey(keys) {
  return keys[_keyIndex % keys.length];
}

function onCallMade(keys, creditsUsed = 1) {
  _callsOnKey += creditsUsed;
  if (_callsOnKey >= KEY_LIMIT && _keyIndex < keys.length - 1) {
    _keyIndex++;
    _callsOnKey = 0;
    console.log(`[firecrawl] key ${_keyIndex} exhausted → switched to key ${_keyIndex + 1}/${keys.length}`);
  }
}

/** Parse the wait time from a Firecrawl 429 error message, in ms. */
function parse429Wait(msg) {
  const resetM = msg?.match(/resets at (.+?)(?:,|$)/);
  if (resetM) {
    const ms = new Date(resetM[1].trim()).getTime() - Date.now() + 2000;
    if (ms > 0 && ms < 120_000) return ms;
  }
  const secM = msg?.match(/retry after (\d+)s/);
  if (secM) return (parseInt(secM[1], 10) + 2) * 1000;
  return 65_000;
}

export async function fcScrape(url, options = {}, retries = 2) {
  const keys = loadKeys();
  if (!keys.length) throw new Error('No FIRECRAWL_API_KEY configured');

  const apiKey = getCurrentKey(keys);

  const res = await fetch('https://api.firecrawl.dev/v1/scrape', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      url,
      formats: options.formats ?? ['markdown', 'links', 'metadata'],
      ...(options.waitFor ? { waitFor: options.waitFor } : {}),
    }),
  });

  if (res.status === 429 && retries > 0) {
    const err = await res.json().catch(() => ({}));
    const waitMs = parse429Wait(err.error || '');
    console.log(`[firecrawl] 429 on key ${_keyIndex + 1} — waiting ${Math.round(waitMs / 1000)}s`);
    await new Promise(r => setTimeout(r, waitMs));
    return fcScrape(url, options, retries - 1);
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(`Firecrawl ${res.status}: ${err.error || JSON.stringify(err)}`);
  }

  const json = await res.json();
  if (!json.success) throw new Error(json.error || 'Firecrawl returned success:false');

  const creditsUsed = json.data?.metadata?.creditsUsed ?? 1;
  onCallMade(keys, creditsUsed);
  return json.data;
}

/** Credits used on the current key this run (from Firecrawl's own creditsUsed field) */
export function fcCallsUsed() {
  return { keyIndex: _keyIndex + 1, creditsOnKey: _callsOnKey, totalKeys: loadKeys().length };
}
