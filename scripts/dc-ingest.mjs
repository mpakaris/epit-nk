/**
 * dc-ingest — Phase 3: push downloaded documents to Supabase knowledge_base
 *
 * Reads manifests, upserts documents that have content but haven't been
 * ingested yet. Embeddings are generated separately (future step).
 *
 * Usage:
 *   node scripts/dc-ingest.mjs                  ingest all ready manifests
 *   node scripts/dc-ingest.mjs knauf            ingest one source
 *   node scripts/dc-ingest.mjs --dry-run        show what would be ingested
 */

import { createClient } from '@supabase/supabase-js';
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dir = dirname(fileURLToPath(import.meta.url));

function loadEnv() {
  try {
    const raw = readFileSync(resolve(__dir, '../.env.local'), 'utf8');
    for (const line of raw.split('\n')) {
      const [k, ...rest] = line.trim().split('=');
      if (k && !k.startsWith('#')) process.env[k] ??= rest.join('=');
    }
  } catch {}
}
loadEnv();

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!SUPABASE_URL || !SUPABASE_KEY) { console.error('Missing Supabase env vars'); process.exit(1); }

const supabase   = createClient(SUPABASE_URL, SUPABASE_KEY);
const MANIFESTS  = resolve(__dir, 'manifests');
const SOURCES    = JSON.parse(readFileSync(resolve(__dir, 'sources.json'), 'utf8'));

// ── ingest one source ─────────────────────────────────────────────────────────
async function ingestSource(sourceKey, dryRun) {
  const path = resolve(MANIFESTS, `${sourceKey}.json`);
  if (!existsSync(path)) {
    console.error(`Manifest not found: ${path}`);
    return;
  }

  const manifest = JSON.parse(readFileSync(path, 'utf8'));
  const cfg = SOURCES[sourceKey] || {};
  const ready = manifest.documents.filter(d => d.downloaded_at && d.content && !d.ingested_at);

  console.log(`\n${'─'.repeat(60)}`);
  console.log(`Source: ${sourceKey} (${cfg.name || sourceKey})`);
  console.log(`Ready to ingest: ${ready.length}/${manifest.documents.length}`);

  if (ready.length === 0) {
    console.log('Nothing to ingest (run dc-download first, or everything already ingested).');
    return;
  }

  if (dryRun) {
    console.log('\n[DRY RUN] Would ingest:');
    ready.slice(0, 5).forEach(d => console.log(`  - ${d.name} (${d.doc_type})`));
    if (ready.length > 5) console.log(`  ... and ${ready.length - 5} more`);
    return;
  }

  let done = 0, errors = 0;

  for (let i = 0; i < ready.length; i++) {
    const doc = ready[i];
    process.stdout.write(`  [${i + 1}/${ready.length}] ${doc.name.slice(0, 55).padEnd(55)} `);

    const { error } = await supabase.from('knowledge_base').upsert({
      source:          sourceKey,
      doc_type:        doc.doc_type,
      document_name:   doc.name,
      source_url:      doc.source_url,
      external_id:     doc.id,
      publication_date: doc.publication_date || null,
      file_size_kb:    doc.file_size_kb || null,
      page_count:      doc.page_count || null,
      downloaded_at:   doc.downloaded_at,
      content:         doc.content,
    }, { onConflict: 'source_url' });

    if (error) {
      console.log(`✗ ${error.message.slice(0, 60)}`);
      errors++;
    } else {
      doc.ingested_at = new Date().toISOString();
      console.log('✓');
      done++;
    }
  }

  writeFileSync(path, JSON.stringify(manifest, null, 2));
  console.log(`\n  Done: ${done} ingested, ${errors} errors`);
}

// ── main ──────────────────────────────────────────────────────────────────────
const args   = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const keys   = args.filter(a => !a.startsWith('--'));

console.log('=== dc-ingest ===');
if (dryRun) console.log('[DRY RUN mode]');

if (keys.length > 0) {
  for (const key of keys) await ingestSource(key, dryRun);
} else {
  const sources = readdirSync(MANIFESTS)
    .filter(f => f.endsWith('.json') && !f.includes('-full') && !f.includes('-raw'))
    .map(f => f.replace('.json', ''));
  for (const key of sources) await ingestSource(key, dryRun);
}
