/**
 * dc-embed — Phase 3: embed MD files into Supabase knowledge_base
 *
 * Reads .md files from knowledgebasis/{source}/, chunks large documents,
 * generates embeddings via OpenAI text-embedding-3-small, and upserts
 * into the knowledge_base table.
 *
 * Usage:
 *   node scripts/dc-embed.mjs knauf          embed one source
 *   node scripts/dc-embed.mjs --all          embed all sources
 *   node scripts/dc-embed.mjs knauf --dry-run  show what would be embedded
 *
 * Cost: ~$0.00002 per 1K tokens (text-embedding-3-small)
 * ~399 Knauf docs ≈ $0.01 total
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
      const [k, ...rest] = line.trim().split('=');
      if (k && !k.startsWith('#')) process.env[k] ??= rest.join('=');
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

const supabase   = createClient(SUPABASE_URL, SUPABASE_KEY);
const KB_ROOT    = resolve(__dir, '../knowledgebasis');
const KB_FOLDERS = { knauf: '1_Knauf', mapei: '2_Mapei', 'mapei-solutions': '2_Mapei/solutions', rigips: '3_Rigips', baumit: '4_Baumit', weber: '4_Weber', teka: '5_TEKA', gep: '6_Gep', festes: '7_Festes', vakolat: '8_Vakolat', parketta: '9_Parketta', quotes_seed: '10_Quotes' };

const CHUNK_SIZE    = 6000;  // chars (~1500 tokens)
const CHUNK_OVERLAP = 400;   // chars overlap between chunks
const EMBED_BATCH   = 50;    // OpenAI inputs per request
const EMBED_DIMS    = 512;

// ── chunking ──────────────────────────────────────────────────────────────────
function chunkText(text) {
  if (text.length <= CHUNK_SIZE) return [text];
  const chunks = [];
  let start = 0;
  while (start < text.length) {
    let end = start + CHUNK_SIZE;
    // try to break at a paragraph boundary
    if (end < text.length) {
      const boundary = text.lastIndexOf('\n\n', end);
      if (boundary > start + CHUNK_SIZE * 0.5) end = boundary;
    }
    chunks.push(text.slice(start, end).trim());
    start = end - CHUNK_OVERLAP;
  }
  return chunks.filter(c => c.length > 100);
}

// ── OpenAI embeddings (batch) ─────────────────────────────────────────────────
async function embedBatch(texts, retries = 2) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch('https://api.openai.com/v1/embeddings', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${OPENAI_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'text-embedding-3-small', input: texts, dimensions: EMBED_DIMS }),
        signal: AbortSignal.timeout(60000),
      });
      if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}: ${await res.text()}`);
      const data = await res.json();
      return data.data.map(d => d.embedding);
    } catch (err) {
      if (attempt === retries) throw err;
      await new Promise(r => setTimeout(r, 3000 * (attempt + 1)));
    }
  }
}

// ── parse MD file header ──────────────────────────────────────────────────────
function parseMdMeta(content) {
  const docType = content.match(/\*\*Type:\*\*\s*(.+)/)?.[1]?.trim() || null;
  const pages   = parseInt(content.match(/\*\*Pages:\*\*\s*(\d+)/)?.[1]) || null;
  const sizeKb  = parseInt(content.match(/\*\*Size:\*\*\s*(\d+)/)?.[1]) || null;
  const url     = content.match(/\*\*URL:\*\*\s*(https?:\/\/\S+)/)?.[1] || null;
  // strip header block, keep body
  const body = content.replace(/^#.+\n[\s\S]*?---\n\n/, '').trim();
  return { docType, pages, sizeKb, url, body };
}

// ── embed one source ──────────────────────────────────────────────────────────
async function embedSource(sourceKey, dryRun) {
  const folder = KB_FOLDERS[sourceKey];
  if (!folder) { console.error(`Unknown source: ${sourceKey}`); return; }

  const mdDir = resolve(KB_ROOT, folder);
  if (!existsSync(mdDir)) { console.error(`Folder not found: ${mdDir}`); return; }

  const files = readdirSync(mdDir)
    .filter(f => f.endsWith('.md') && !f.startsWith('._'))
    .sort();

  console.log(`\n${'─'.repeat(60)}`);
  console.log(`Source: ${sourceKey} — ${files.length} MD files`);

  // load already-ingested identifiers
  const { data: existing } = await supabase
    .from('knowledge_base')
    .select('external_id')
    .eq('source', sourceKey);
  const done = new Set((existing || []).map(r => r.external_id));
  console.log(`Already in DB: ${done.size}`);

  // build work queue: { externalId, docName, docType, chunkIndex, text, url, pages, sizeKb }
  const queue = [];
  for (const file of files) {
    const name    = basename(file, extname(file));
    const content = readFileSync(resolve(mdDir, file), 'utf8');
    const { docType, pages, sizeKb, url, body } = parseMdMeta(content);
    const chunks  = chunkText(body);

    for (let ci = 0; ci < chunks.length; ci++) {
      const externalId = chunks.length === 1 ? `${sourceKey}:${name}` : `${sourceKey}:${name}:chunk_${ci}`;
      if (!done.has(externalId)) {
        queue.push({ externalId, docName: name, docType, chunkIndex: ci, totalChunks: chunks.length, text: chunks[ci], url, pages, sizeKb });
      }
    }
  }

  const totalChunks = queue.length;
  console.log(`To embed: ${totalChunks} chunks`);

  if (dryRun) {
    console.log('\n[DRY RUN] First 5:');
    queue.slice(0, 5).forEach(c => console.log(`  ${c.externalId} (${c.text.length} chars)`));
    return;
  }

  if (totalChunks === 0) { console.log('Nothing to do.'); return; }

  let inserted = 0, errors = 0;

  // process in batches of EMBED_BATCH
  for (let i = 0; i < queue.length; i += EMBED_BATCH) {
    const batch = queue.slice(i, i + EMBED_BATCH);
    process.stdout.write(`  [${i + 1}–${Math.min(i + EMBED_BATCH, queue.length)}/${totalChunks}] embedding... `);

    try {
      const embeddings = await embedBatch(batch.map(c => c.text));

      const rows = batch.map((c, idx) => ({
        source:          sourceKey,
        doc_type:        c.docType || 'unknown',
        document_name:   c.totalChunks > 1 ? `${c.docName} (${c.chunkIndex + 1}/${c.totalChunks})` : c.docName,
        source_url:      c.chunkIndex === 0 ? (c.url || null) : null,
        external_id:     c.externalId,
        page_count:      c.pages,
        file_size_kb:    c.sizeKb,
        downloaded_at:   new Date().toISOString(),
        content:         c.text,
        content_embedding: embeddings[idx],
      }));

      const { error } = await supabase
        .from('knowledge_base')
        .upsert(rows, { onConflict: 'external_id' });

      if (error) throw error;
      inserted += batch.length;
      console.log(`✓`);
    } catch (err) {
      console.log(`✗ ${err.message.slice(0, 80)}`);
      errors += batch.length;
    }

    // small pause to stay within OpenAI rate limits
    if (i + EMBED_BATCH < queue.length) await new Promise(r => setTimeout(r, 200));
  }

  console.log(`\nDone: ${inserted} inserted, ${errors} errors`);
}

// ── main ──────────────────────────────────────────────────────────────────────
const args   = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const all    = args.includes('--all');
const keys   = args.filter(a => !a.startsWith('--'));

console.log('=== dc-embed ===');
if (dryRun) console.log('[DRY RUN]');

if (all) {
  for (const key of Object.keys(KB_FOLDERS)) await embedSource(key, dryRun);
} else if (keys.length > 0) {
  for (const key of keys) await embedSource(key, dryRun);
} else {
  console.log('Usage:');
  console.log('  node scripts/dc-embed.mjs knauf');
  console.log('  node scripts/dc-embed.mjs --all');
  console.log('  node scripts/dc-embed.mjs knauf --dry-run');
}
