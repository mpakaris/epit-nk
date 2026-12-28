/**
 * What AI calls cost. The list prices below were checked against the official
 * pricing pages on 2026-12-28 (developers.openai.com, elevenlabs.io); rows in
 * wa_ai_rates override them.
 */
import { createAdminClient } from '@/lib/supabase/admin';

// USD per 1M tokens
export const TOKEN_PRICES = {
  'gpt-6-luna':             { input: 0.10, cached: 0.01,  write: 0.125, output: 0.50 },
  'gpt-6.2-sol':            { input: 2.00, cached: 0.10,  write: 2.50,  output: 10 },
  'gpt-5.2':                { input: 1.75, cached: 0.175, write: 1.75,  output: 14 },
  'text-embedding-3-small': { input: 0.02, cached: 0.02,  write: 0.02,  output: 0 },
  // Retired by OpenAI; only the dormant WhatsApp assistant still names them
  'gpt-4o':                 { input: 2.50, cached: 1.25,  write: 2.50,  output: 10 },
  'gpt-4o-mini':            { input: 0.15, cached: 0.075, write: 0.15,  output: 0.60 },
};

export const SPEECH_PRICE_PER_HOUR = 0.20;
export const KEYTERM_SURCHARGE = 1.2;

const RATE_TTL_MS = 5 * 60 * 1000;
let cache = null;
let cacheAt = 0;

async function storedRates() {
  if (cache && Date.now() - cacheAt < RATE_TTL_MS) return cache;
  try {
    const { data } = await createAdminClient().from('wa_ai_rates').select('provider, model, metric, cost_usd');
    if (data?.length) {
      cache = Object.fromEntries(data.map(r => [`${r.provider}|${r.model}|${r.metric}`, Number(r.cost_usd)]));
      cacheAt = Date.now();
    }
  } catch { /* list prices apply */ }
  return cache || {};
}

/** USD per token, or null for a model nobody has priced: never borrow another model's rate. */
export async function tokenRates(model) {
  const stored = await storedRates();
  const list = TOKEN_PRICES[model];
  const rate = (metric, key) => stored[`openai|${model}|${metric}`] ?? (list ? list[key] / 1_000_000 : null);
  const rates = {
    input_tokens:        rate('input_tokens', 'input'),
    cached_input_tokens: rate('cached_input_tokens', 'cached'),
    cache_write_tokens:  rate('cache_write_tokens', 'write'),
    output_tokens:       rate('output_tokens', 'output'),
  };
  return rates.input_tokens == null || rates.output_tokens == null ? null : rates;
}

/** Cost in millionths of a dollar. `tokensIn` includes the cached and cache-write tokens. */
export async function tokenCost(model, { tokensIn = 0, tokensOut = 0, cached = 0, cacheWrite = 0 }) {
  const rates = await tokenRates(model);
  if (!rates) {
    console.error('[aiRates] no price for model', model);
    return { costMicro: null, snapshot: null };
  }
  const usd = (tokensIn - cached - cacheWrite) * rates.input_tokens
    + cached * (rates.cached_input_tokens ?? rates.input_tokens)
    + cacheWrite * (rates.cache_write_tokens ?? rates.input_tokens)
    + tokensOut * rates.output_tokens;
  return {
    costMicro: Math.round(usd * 1_000_000),
    snapshot: { model, ...rates, cached, cache_write: cacheWrite, fetched_at: new Date().toISOString() },
  };
}

export async function speechCost(seconds, { keyterms = false } = {}) {
  const stored = await storedRates();
  const base = stored['elevenlabs|scribe_v3|audio_seconds'] ?? SPEECH_PRICE_PER_HOUR / 3600;
  const perSecond = keyterms ? base * KEYTERM_SURCHARGE : base;
  return {
    costMicro: Math.round((seconds || 0) * perSecond * 1_000_000),
    snapshot: { model: 'scribe_v3', audio_seconds: perSecond, keyterms, fetched_at: new Date().toISOString() },
  };
}
