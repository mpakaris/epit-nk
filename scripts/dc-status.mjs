/**
 * dc-status — overview of the knowledge base document stack
 *
 * Shows per-source and per-doc-type breakdown: how many discovered,
 * downloaded, and ingested. Helps decide when you're ready to run dc-ingest.
 *
 * Usage:  node scripts/dc-status.mjs
 */

import { readFileSync, readdirSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dir  = dirname(fileURLToPath(import.meta.url));
const MANIFESTS = resolve(__dir, 'manifests');
const SOURCES   = JSON.parse(readFileSync(resolve(__dir, 'sources.json'), 'utf8'));

function bar(n, total, width = 20) {
  const filled = Math.round((n / Math.max(total, 1)) * width);
  return `[${'█'.repeat(filled)}${'░'.repeat(width - filled)}] ${n}/${total}`;
}

function fmtMb(kb) {
  if (!kb) return '—';
  return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} kB`;
}

const files = existsSync(MANIFESTS)
  ? readdirSync(MANIFESTS).filter(f => f.endsWith('.json') && !f.includes('-full') && !f.includes('-raw'))
  : [];

if (files.length === 0) {
  console.log('No manifests found. Run: node scripts/dc-discover.mjs {source}');
  process.exit(0);
}

let grandTotal = 0, grandDownloaded = 0, grandIngested = 0, grandSizeKb = 0;

console.log('\n=== Knowledge Base — Document Stack Status ===\n');

for (const file of files) {
  const sourceKey = file.replace('.json', '');
  const cfg = SOURCES[sourceKey] || {};
  const manifest = JSON.parse(readFileSync(resolve(MANIFESTS, file), 'utf8'));
  const docs = manifest.documents || [];

  const total      = docs.length;
  const downloaded = docs.filter(d => d.downloaded_at).length;
  const ingested   = docs.filter(d => d.ingested_at).length;
  const sizeKb     = docs.reduce((s, d) => s + (d.file_size_kb || 0), 0);
  const errors     = docs.filter(d => d.download_error).length;

  grandTotal      += total;
  grandDownloaded += downloaded;
  grandIngested   += ingested;
  grandSizeKb     += sizeKb;

  console.log(`─── ${cfg.name || sourceKey} (${sourceKey}) ─────────────────────`);
  console.log(`  Discovered:  ${total}${manifest.discovered_at ? ` (${manifest.discovered_at.slice(0, 10)})` : ''}`);
  console.log(`  Downloaded:  ${bar(downloaded, total)}  ${fmtMb(sizeKb)}`);
  console.log(`  Ingested:    ${bar(ingested, total)}`);
  if (errors > 0) console.log(`  Errors:      ${errors} download failures`);

  // per-doc-type breakdown
  const byType = {};
  for (const d of docs) {
    byType[d.doc_type] = byType[d.doc_type] || { total: 0, downloaded: 0 };
    byType[d.doc_type].total++;
    if (d.downloaded_at) byType[d.doc_type].downloaded++;
  }
  for (const [type, counts] of Object.entries(byType)) {
    console.log(`    ${type.padEnd(28)} ${counts.downloaded}/${counts.total}`);
  }

  // content sample for first downloaded doc
  const sample = docs.find(d => d.content);
  if (sample) {
    const words = sample.content.split(/\s+/).slice(0, 15).join(' ');
    console.log(`  Sample: "${words}…"`);
  }

  console.log();
}

console.log('══════════════════════════════════════════════');
console.log(`  TOTAL DISCOVERED:  ${grandTotal}`);
console.log(`  TOTAL DOWNLOADED:  ${bar(grandDownloaded, grandTotal)}  ${fmtMb(grandSizeKb)}`);
console.log(`  TOTAL INGESTED:    ${bar(grandIngested, grandTotal)}`);
console.log();

if (grandDownloaded === 0) {
  console.log('  Next: node scripts/dc-download.mjs --all');
} else if (grandDownloaded > grandIngested) {
  console.log(`  ${grandDownloaded - grandIngested} documents ready to ingest:`);
  console.log('  Run: node scripts/dc-ingest.mjs --dry-run');
  console.log('  Then: node scripts/dc-ingest.mjs');
} else if (grandIngested === grandTotal) {
  console.log('  ✓ All discovered documents ingested.');
}
