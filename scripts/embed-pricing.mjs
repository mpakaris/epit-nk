/**
 * embed-pricing — generate embeddings for all unembedded pricing products
 *
 * Runs in a loop until every product with embedding=NULL has been processed.
 * Uses text-embedding-3-small (512-dim) via OpenAI API.
 *
 * Usage:
 *   node scripts/embed-pricing.mjs            # embed all unembedded products
 *   node scripts/embed-pricing.mjs --dry-run  # count how many need embedding
 */

import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dir = dirname(fileURLToPath(import.meta.url));

function loadEnv() {
  try {
    const raw = readFileSync(resolve(__dir, '../.env.local'), 'utf8');
    for (const line of raw.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq < 0) continue;
      const k = trimmed.slice(0, eq).trim();
      const v = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      process.env[k] ??= v;
    }
  } catch {}
}
loadEnv();

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_KEY  = process.env.SUPABASE_SERVICE_ROLE_KEY;
const OPENAI_KEY   = process.env.OPEN_AI_OCR_KEY || process.env.OPENAI_API_KEY;

if (!SUPABASE_URL || !SERVICE_KEY) { console.error('Missing Supabase env vars'); process.exit(1); }
if (!OPENAI_KEY) { console.error('Missing OPEN_AI_OCR_KEY or OPENAI_API_KEY'); process.exit(1); }

const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');
const BATCH = 100;    // products per OpenAI request (API limit)
const CHUNK = 500;    // products fetched from DB per loop iteration
const SKIP_CATS = new Set(); // embed everything — all data is construction-specific

const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

// Count total needing embedding
const { count: total } = await db
  .from('pricing_products')
  .select('id', { count: 'exact', head: true })
  .is('embedding', null);

console.log(`\n🔧 embed-pricing`);
console.log(`   pending  : ${total ?? '?'} products need embedding`);
console.log(`   dry-run  : ${DRY_RUN}`);
console.log('');

if (DRY_RUN || !total) process.exit(0);

let totalEmbedded = 0;
let totalErrors = 0;
const startMs = Date.now();

while (true) {
  // Fetch next chunk of unembedded products
  const { data: products, error: fetchErr } = await db
    .from('pricing_products')
    .select('id, name, brand, category, description')
    .is('embedding', null)
    .limit(CHUNK);

  if (fetchErr) { console.error('Fetch error:', fetchErr.message); break; }
  if (!products?.length) break;

  // Process in OpenAI batches of 100
  for (let i = 0; i < products.length; i += BATCH) {
    const batch = products.slice(i, i + BATCH);
    const inputs = batch.map(p =>
      `${p.name} ${p.brand ?? ''} ${p.category} ${(p.description ?? '').slice(0, 200)}`.trim()
    );

    let embeddings;
    try {
      const res = await fetch('https://api.openai.com/v1/embeddings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${OPENAI_KEY}` },
        body: JSON.stringify({ model: 'text-embedding-3-small', input: inputs, dimensions: 512 }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error?.message || `HTTP ${res.status}`);
      }
      const json = await res.json();
      embeddings = json.data;
    } catch (err) {
      console.error(`OpenAI error (batch ${i}–${i + BATCH}):`, err.message);
      totalErrors += batch.length;
      continue;
    }

    // Write embeddings back to DB
    await Promise.all(batch.map(async (product, idx) => {
      const embedding = embeddings[idx]?.embedding;
      if (!embedding) return;
      const { error: upErr } = await db.from('pricing_products').update({
        embedding,
        embedding_input: inputs[idx],
      }).eq('id', product.id);
      if (upErr) totalErrors++;
    }));

    totalEmbedded += batch.length;
  }

  const elapsed = ((Date.now() - startMs) / 1000).toFixed(0);
  const rate = (totalEmbedded / ((Date.now() - startMs) / 1000)).toFixed(1);
  console.log(`   [${elapsed}s] ${totalEmbedded} embedded (${rate}/s) — ${totalErrors} errors`);
}

const elapsed = ((Date.now() - startMs) / 1000).toFixed(1);
console.log('');
console.log(`✅ Done in ${elapsed}s`);
console.log(`   embedded : ${totalEmbedded}`);
console.log(`   errors   : ${totalErrors}`);
console.log('');
