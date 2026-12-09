/**
 * ingest-uploaded-quotes — ingest extracted quote MD files into uploaded_quotes table
 *
 * Reads .md files from knowledgebasis/10_Quotes/, generates embeddings,
 * inserts into uploaded_quotes with owner_id + detected trade.
 *
 * Usage:
 *   node scripts/ingest-uploaded-quotes.mjs --owner <user-id>   ingest for a specific user
 *   node scripts/ingest-uploaded-quotes.mjs --owner <user-id> --dry-run
 *
 * Trade detection: inferred from filename keywords. Override per-file if needed.
 */

import { readFileSync, readdirSync, existsSync } from 'fs';
import { resolve, dirname, basename, extname } from 'path';
import { fileURLToPath } from 'url';
import { createClient } from '@supabase/supabase-js';

const __dir = dirname(fileURLToPath(import.meta.url));

function loadEnv() {
  try {
    const raw = readFileSync(resolve(__dir, '../.env.local'), 'utf8');
    for (const line of raw.split('\n')) {
      const eq = line.trim().indexOf('=');
      if (eq < 0 || line.trim().startsWith('#')) continue;
      const k = line.trim().slice(0, eq).trim();
      const v = line.trim().slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      process.env[k] ??= v;
    }
  } catch {}
}
loadEnv();

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const OPENAI_KEY   = process.env.OPEN_AI_OCR_KEY;

for (const [n, v] of [['SUPABASE_URL', SUPABASE_URL], ['SUPABASE_KEY', SUPABASE_KEY], ['OPEN_AI_OCR_KEY', OPENAI_KEY]]) {
  if (!v) { console.error(`Missing ${n}`); process.exit(1); }
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
const MD_DIR   = resolve(__dir, '../knowledgebasis/10_Quotes');
const EMBED_DIMS = 512;

// ── Trade detection from filename ─────────────────────────────────────────────
function detectTrade(filename) {
  const f = filename.toLowerCase()
    .replace(/[áà]/g, 'a').replace(/[éè]/g, 'e').replace(/[íì]/g, 'i')
    .replace(/[óòő]/g, 'o').replace(/[úùű]/g, 'u').replace(/[ü]/g, 'u');

  if (/futes|kazan|radiator|futotest|korszerusites/.test(f)) return 'futes';
  if (/gaz/.test(f) && !/garage/.test(f))                    return 'gaz';
  if (/parketta|csiszol|lakkoz|munkalap/.test(f))             return 'parketta';
  if (/kertes|kerítés|kerites/.test(f))                       return 'kerites';
  if (/gipszkarton/.test(f))                                  return 'gipszkarton';
  if (/szigetel/.test(f))                                     return 'szigeteles';
  if (/furd/.test(f))                                         return 'vizes_munka';
  if (/viz|vizes|csatorna|bojler|vizora|vizhalozat/.test(f))  return 'vizes_munka';
  if (/beton/.test(f))                                        return 'beton';
  if (/felujitas|general/.test(f))                            return 'altalanos';
  return 'altalanos';
}

// ── Embed one text ────────────────────────────────────────────────────────────
async function embed(text, retries = 2) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch('https://api.openai.com/v1/embeddings', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${OPENAI_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'text-embedding-3-small', input: text, dimensions: EMBED_DIMS }),
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}`);
      const data = await res.json();
      return data.data[0].embedding;
    } catch (err) {
      if (attempt === retries) throw err;
      await new Promise(r => setTimeout(r, 2000 * (attempt + 1)));
    }
  }
}

// ── Main ──────────────────────────────────────────────────────────────────────
const args    = process.argv.slice(2);
const dryRun  = args.includes('--dry-run');
const ownerIdx = args.indexOf('--owner');
const ownerId = ownerIdx !== -1 ? args[ownerIdx + 1] : null;

if (!ownerId) {
  console.error('Usage: node scripts/ingest-uploaded-quotes.mjs --owner <user-id> [--dry-run]');
  process.exit(1);
}

if (!existsSync(MD_DIR)) {
  console.error(`MD folder not found: ${MD_DIR}`);
  console.error('Run dc-extract-local.mjs quotes_seed first.');
  process.exit(1);
}

const files = readdirSync(MD_DIR)
  .filter(f => f.endsWith('.md') && !f.startsWith('._'))
  .sort();

console.log(`\n=== ingest-uploaded-quotes ===`);
console.log(`Owner:   ${ownerId}`);
console.log(`Files:   ${files.length} MD files`);
if (dryRun) console.log('[DRY RUN]\n');

// Check already ingested
const { data: existing } = await supabase
  .from('uploaded_quotes')
  .select('file_name')
  .eq('owner_id', ownerId);
const done = new Set((existing || []).map(r => r.file_name));
console.log(`Already in DB: ${done.size}\n`);

let inserted = 0, skipped = 0, errors = 0;

for (let i = 0; i < files.length; i++) {
  const file     = files[i];
  const name     = basename(file, extname(file));
  const trade    = detectTrade(name);
  const content  = readFileSync(resolve(MD_DIR, file), 'utf8');

  // Strip MD header block, keep body text only
  const body = content.replace(/^#.+\n[\s\S]*?---\n\n/, '').trim();

  process.stdout.write(`  [${i+1}/${files.length}] ${name.slice(0,50).padEnd(50)} [${trade.padEnd(14)}] `);

  if (done.has(name)) {
    console.log('skip (already in DB)');
    skipped++;
    continue;
  }

  if (dryRun) {
    console.log('would insert');
    continue;
  }

  try {
    const embedding = await embed(body);

    const { error } = await supabase.from('uploaded_quotes').insert({
      owner_id:          ownerId,
      file_name:         name,
      trade,
      content:           body,
      content_embedding: embedding,
    });

    if (error) throw error;
    console.log('✓');
    inserted++;
  } catch (err) {
    console.log(`✗ ${err.message.slice(0, 60)}`);
    errors++;
  }

  // Rate limit
  if (i < files.length - 1) await new Promise(r => setTimeout(r, 100));
}

console.log(`\nDone: ${inserted} inserted, ${skipped} skipped, ${errors} errors`);
