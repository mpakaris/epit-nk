/**
 * dc-download — Phase 2: extract PDF text from discovered documents
 *
 * Reads a manifest, calls Firecrawl for each un-downloaded document,
 * stores the extracted text back in the manifest. No DB writes.
 *
 * Usage:
 *   node scripts/dc-download.mjs knauf          download one source
 *   node scripts/dc-download.mjs --all          download all sources
 *   node scripts/dc-download.mjs knauf --limit 10   download first 10 (testing)
 *
 * Run dc-status.mjs after to see coverage before ingesting.
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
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

const FIRECRAWL_KEY = process.env.FIRECRAWL_API_KEY;
if (!FIRECRAWL_KEY) { console.error('Missing FIRECRAWL_API_KEY'); process.exit(1); }

const MANIFESTS    = resolve(__dir, 'manifests');
const KB_ROOT      = resolve(__dir, '../knowledgebasis');

// folder map: source key → subfolder name
const KB_FOLDERS = {
  knauf:  '1_Knauf',
  baumit: '2_Baumit',
  mapei:  '3_Mapei',
};

function sanitizeFilename(name) {
  return name
    .replace(/[/\\:*?"<>|]/g, '-')
    .replace(/\s+/g, '_')
    .replace(/-+/g, '-')
    .slice(0, 120);
}

function saveMarkdownFile(sourceKey, doc) {
  const folder = KB_FOLDERS[sourceKey];
  if (!folder || !doc.content) return;
  const dir = resolve(KB_ROOT, folder);
  mkdirSync(dir, { recursive: true });
  const filename = `${sanitizeFilename(doc.name)}.md`;
  const header = [
    `# ${doc.name}`,
    ``,
    `**Source:** ${sourceKey}`,
    `**Type:** ${doc.doc_type}`,
    `**Tags:** ${doc.types_label || ''}`,
    `**Date:** ${doc.publication_date || '—'}`,
    `**Pages:** ${doc.page_count || '—'}`,
    `**Size:** ${doc.file_size_kb ? doc.file_size_kb + ' kB' : '—'}`,
    `**URL:** ${doc.source_url}`,
    ``,
    `---`,
    ``,
  ].join('\n');
  writeFileSync(resolve(dir, filename), header + doc.content);
}

// ── extract PDF text via Firecrawl ────────────────────────────────────────────
async function extractPdf(url, retries = 2) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch('https://api.firecrawl.dev/v2/scrape', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${FIRECRAWL_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, formats: ['markdown'], parsers: ['pdf'] }),
        signal: AbortSignal.timeout(90000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'unknown error');
      return data.data?.markdown || '';
    } catch (err) {
      if (attempt === retries) throw err;
      await new Promise(r => setTimeout(r, 4000 * (attempt + 1)));
    }
  }
  return '';
}

// ── process one source ────────────────────────────────────────────────────────
async function downloadSource(sourceKey, limit = Infinity) {
  const path = resolve(MANIFESTS, `${sourceKey}.json`);
  if (!existsSync(path)) {
    console.error(`Manifest not found: ${path}`);
    console.error(`Run: node scripts/dc-discover.mjs ${sourceKey}`);
    return;
  }

  const manifest = JSON.parse(readFileSync(path, 'utf8'));
  const pending = manifest.documents.filter(d => !d.downloaded_at && d.source_url);
  const toProcess = pending.slice(0, limit);

  console.log(`\n${'─'.repeat(60)}`);
  console.log(`Source: ${sourceKey}`);
  console.log(`Total in manifest: ${manifest.documents.length}`);
  console.log(`Already downloaded: ${manifest.documents.length - pending.length}`);
  console.log(`To process now: ${toProcess.length}${limit < pending.length ? ` (limited from ${pending.length})` : ''}`);

  if (toProcess.length === 0) {
    console.log('Nothing to download.');
    return;
  }

  let done = 0, errors = 0;

  for (let i = 0; i < toProcess.length; i++) {
    const doc = toProcess[i];
    process.stdout.write(`  [${i + 1}/${toProcess.length}] ${doc.name.slice(0, 50).padEnd(50)} `);

    try {
      const content = await extractPdf(doc.source_url);
      doc.content = content || null;
      doc.downloaded_at = new Date().toISOString();
      saveMarkdownFile(sourceKey, doc);
      done++;
      console.log(`✓ ${content.length} chars`);
    } catch (err) {
      doc.download_error = err.message;
      errors++;
      console.log(`✗ ${err.message.slice(0, 60)}`);
    }

    // save after every 10 docs so progress isn't lost on crash
    if ((i + 1) % 10 === 0) {
      writeFileSync(path, JSON.stringify(manifest, null, 2));
      process.stdout.write('  [checkpoint saved]\n');
    }

    // polite pause between Firecrawl calls
    if (i < toProcess.length - 1) await new Promise(r => setTimeout(r, 400));
  }

  writeFileSync(path, JSON.stringify(manifest, null, 2));

  const totalDownloaded = manifest.documents.filter(d => d.downloaded_at).length;
  console.log(`\n  Done: ${done} extracted, ${errors} errors`);
  console.log(`  Total downloaded: ${totalDownloaded}/${manifest.documents.length}`);
  if (pending.length > toProcess.length) {
    console.log(`  Remaining: ${pending.length - toProcess.length} (run again to continue)`);
  }
}

// ── main ──────────────────────────────────────────────────────────────────────
const args    = process.argv.slice(2);
const all     = args.includes('--all');
const limitArg = args.find(a => a.startsWith('--limit=') || args[args.indexOf('--limit') + 1]);
const limit   = (() => {
  const idx = args.indexOf('--limit');
  if (idx !== -1) return parseInt(args[idx + 1]) || Infinity;
  return Infinity;
})();
const keys    = args.filter(a => !a.startsWith('--') && isNaN(Number(a)));

if (all) {
  const { readdirSync } = await import('fs');
  const sources = readdirSync(MANIFESTS)
    .filter(f => f.endsWith('.json') && !f.includes('-full') && !f.includes('-raw'))
    .map(f => f.replace('.json', ''));
  for (const key of sources) await downloadSource(key, limit);
} else if (keys.length > 0) {
  for (const key of keys) await downloadSource(key, limit);
} else {
  console.log('Usage:');
  console.log('  node scripts/dc-download.mjs {source}            extract all PDFs');
  console.log('  node scripts/dc-download.mjs --all               extract all sources');
  console.log('  node scripts/dc-download.mjs {source} --limit 5  extract first 5 (test)');
}
