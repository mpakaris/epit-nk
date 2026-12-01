/**
 * weber-download.mjs
 *
 * Phase 1 — Discover: paginates Weber Hungary filter pages via Firecrawl
 *            (?page=1, ?page=2, …) — page=0 is empty, results start at page=1.
 *            Extracts PDF links from the links array, saves a manifest.
 *
 * Phase 2 — Download: fetches each PDF directly via HTTPS (no Cloudflare)
 *            into knowledgebasis/4_Weber/PDF/
 *
 * Usage:
 *   node scripts/weber-download.mjs               discover + download all
 *   node scripts/weber-download.mjs --discover    discover only (build manifest)
 *   node scripts/weber-download.mjs --download    download only (needs manifest)
 *   node scripts/weber-download.mjs --limit 10    download first N (testing)
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { resolve, dirname, basename } from 'path';
import { fileURLToPath } from 'url';
import { execFile } from 'child_process';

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

const MANIFEST_PATH = resolve(__dir, 'manifests/weber.json');
const PDF_DIR       = resolve(__dir, '../knowledgebasis/4_Weber/PDF');

// Categories to scrape. Pagination pattern: base_url?page=1, ?page=2, …
// (the base URL without ?page returns nothing; results start at page=1)
const LISTINGS = [
  {
    base_url: 'https://www.hu.weber/search-document/product_datasheet_type/termekadatlap-24',
    doc_type: 'termekadatlap',
    maxPages: 30,  // 226 docs @ ~12/page ≈ 19 pages; 30 is safe ceiling
  },
  {
    base_url: 'https://www.hu.weber/search-document/product_datasheet_type/alkalmazastechnikai-utmutato-306',
    doc_type: 'alkalmazastechnikai-utmutato',
    maxPages: 5,
  },
];

// ── Firecrawl scrape ──────────────────────────────────────────────────────────
async function firecrawlScrape(url) {
  const res = await fetch('https://api.firecrawl.dev/v2/scrape', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${FIRECRAWL_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, formats: ['links'], onlyMainContent: false }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok) throw new Error(`Firecrawl HTTP ${res.status}`);
  const data = await res.json();
  if (!data.success) throw new Error(`Firecrawl: ${data.error}`);
  return data.data;
}

// ── Extract PDF links from Firecrawl links array ──────────────────────────────
// Weber PDF pattern: https://www.hu.weber/files/hu/{date}/{name}.pdf?cb={hash}
// The ?cb= query param is required — do not strip it.
function extractPdfLinks(links = []) {
  const docs = [];
  const seen = new Set();

  for (const link of links) {
    const href = typeof link === 'string' ? link : link.href || link.url || '';
    if (!href.includes('/files/hu/') || !href.includes('.pdf')) continue;
    if (seen.has(href)) continue;
    seen.add(href);

    const pathPart = href.split('?')[0];
    const filename = basename(pathPart);
    const name = filename.replace(/\.pdf$/i, '');

    docs.push({ name, source_url: href });
  }

  return docs;
}

// ── Discover all pages for one listing ───────────────────────────────────────
async function discoverListing(listing, startPage = 1) {
  console.log(`\n  Category: ${listing.doc_type} (start page: ${startPage})`);
  const allDocs = [];
  const seen = new Set();

  for (let page = startPage; page <= listing.maxPages; page++) {
    const url = `${listing.base_url}?page=${page}`;
    process.stdout.write(`    page ${page}: `);

    try {
      const { links } = await firecrawlScrape(url);
      const docs = extractPdfLinks(links);

      let newCount = 0;
      for (const doc of docs) {
        if (!seen.has(doc.source_url)) {
          seen.add(doc.source_url);
          allDocs.push(doc);
          newCount++;
        }
      }

      console.log(`${newCount} new docs (${docs.length} on page)`);

      // Stop when page returns no PDF links — we've passed the last page
      if (docs.length === 0) {
        console.log(`    → empty page, stopping`);
        break;
      }

      // Polite pause between Firecrawl calls
      if (page < listing.maxPages) await new Promise(r => setTimeout(r, 5000));
    } catch (err) {
      console.error(`    ERROR on page ${page}: ${err.message}`);
      return { docs: allDocs, lastPage: page, error: err.message };
    }
  }

  console.log(`    Total for ${listing.doc_type}: ${allDocs.length} docs`);
  return { docs: allDocs, lastPage: null, error: null };
}

// ── Phase 1: Discover ─────────────────────────────────────────────────────────
async function discover() {
  console.log('\n══ Phase 1: Discover ══════════════════════════════════════════');

  const manifest = existsSync(MANIFEST_PATH)
    ? JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'))
    : { source: 'weber', discovered_at: null, documents: [], category_progress: {} };

  if (!manifest.category_progress) manifest.category_progress = {};

  const existing = new Set(manifest.documents.map(d => d.source_url));
  let added = 0;

  for (const listing of LISTINGS) {
    const progress = manifest.category_progress[listing.doc_type] || {};

    if (progress.completed) {
      console.log(`\n  Category: ${listing.doc_type} → already complete, skipping`);
      continue;
    }

    const startPage = progress.last_page != null ? progress.last_page + 1 : 1;
    const { docs, lastPage, error } = await discoverListing(listing, startPage);

    for (const doc of docs) {
      if (!existing.has(doc.source_url)) {
        manifest.documents.push({
          name:          doc.name,
          doc_type:      listing.doc_type,
          source_url:    doc.source_url,
          local_file:    null,
          downloaded_at: null,
        });
        existing.add(doc.source_url);
        added++;
      }
    }

    if (error) {
      manifest.category_progress[listing.doc_type] = {
        completed: false,
        last_page: lastPage - 1 >= startPage ? lastPage - 1 : startPage - 1,
        error,
      };
    } else {
      manifest.category_progress[listing.doc_type] = { completed: true, last_page: lastPage };
    }

    // Checkpoint after each category
    writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2));
  }

  manifest.discovered_at = new Date().toISOString();
  mkdirSync(resolve(__dir, 'manifests'), { recursive: true });
  writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2));

  console.log(`\n  Added: ${added} new docs`);
  console.log(`  Total in manifest: ${manifest.documents.length}`);
  console.log(`  Saved → ${MANIFEST_PATH}`);

  return manifest;
}

const WEBER_REFERER = 'https://www.hu.weber/search-document/product_datasheet_type/termekadatlap-24';

// ── Download a single file via curl ──────────────────────────────────────────
// Node.js https gets Cloudflare 403 (JA3 fingerprint). curl passes fine.
function downloadFile(url, destPath) {
  return new Promise((resolve, reject) => {
    execFile('curl', [
      '-sL',                        // silent, follow redirects
      '--max-time', '60',
      '-A', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      '-H', `Referer: ${WEBER_REFERER}`,
      '-H', 'Accept: application/pdf,*/*',
      '-H', 'Accept-Language: hu-HU,hu;q=0.9,en;q=0.8',
      '--output', destPath,
      url,
    ], { timeout: 70_000 }, (err, stdout, stderr) => {
      if (err) return reject(new Error(err.message.slice(0, 100)));
      resolve();
    });
  });
}

function sanitizeFilename(name) {
  return name
    .replace(/[/\\:*?"<>|]/g, '-')
    .replace(/\s+/g, '_')
    .replace(/-{2,}/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 120);
}

// ── Phase 2: Download ─────────────────────────────────────────────────────────
async function download(limit = Infinity) {
  if (!existsSync(MANIFEST_PATH)) {
    console.error('Manifest not found. Run with --discover first.');
    process.exit(1);
  }

  const manifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'));
  mkdirSync(PDF_DIR, { recursive: true });

  const pending = manifest.documents.filter(d => !d.downloaded_at);
  const toProcess = pending.slice(0, limit);

  console.log('\n══ Phase 2: Download ══════════════════════════════════════════');
  console.log(`Total in manifest:   ${manifest.documents.length}`);
  console.log(`Already downloaded:  ${manifest.documents.length - pending.length}`);
  console.log(`To download now:     ${toProcess.length}${limit < pending.length ? ` (limited from ${pending.length})` : ''}`);
  console.log(`Destination:         ${PDF_DIR}\n`);

  if (toProcess.length === 0) {
    console.log('Nothing to download.');
    return;
  }

  let done = 0, errors = 0;

  for (let i = 0; i < toProcess.length; i++) {
    const doc = toProcess[i];

    // Use the filename from the URL path (strip ?cb= query string)
    const urlPath = doc.source_url.split('?')[0];
    const urlFilename = decodeURIComponent(basename(urlPath));
    const localFilename = urlFilename.endsWith('.pdf') ? urlFilename : `${sanitizeFilename(doc.name)}.pdf`;
    const destPath = resolve(PDF_DIR, localFilename);

    process.stdout.write(`  [${i + 1}/${toProcess.length}] ${localFilename.slice(0, 55).padEnd(55)} `);

    try {
      await downloadFile(doc.source_url, destPath);
      doc.local_file    = `PDF/${localFilename}`;
      doc.downloaded_at = new Date().toISOString();
      done++;
      console.log('✓');
    } catch (err) {
      doc.download_error = err.message;
      errors++;
      console.log(`✗ ${err.message.slice(0, 50)}`);
    }

    // Checkpoint every 25 files
    if ((i + 1) % 25 === 0) {
      writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2));
      console.log('  [checkpoint saved]');
    }

    // Brief pause between downloads
    if (i < toProcess.length - 1) await new Promise(r => setTimeout(r, 300));
  }

  writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2));

  const total = manifest.documents.filter(d => d.downloaded_at).length;
  console.log(`\n  Done: ${done} downloaded, ${errors} errors`);
  console.log(`  Total downloaded: ${total}/${manifest.documents.length}`);
  if (errors > 0) {
    console.log(`  Failed entries saved in manifest (download_error field). Run again to retry.`);
  }
}

// ── Main ──────────────────────────────────────────────────────────────────────
const args         = process.argv.slice(2);
const onlyDiscover = args.includes('--discover');
const onlyDownload = args.includes('--download');
const limitIdx     = args.indexOf('--limit');
const limit        = limitIdx !== -1 ? parseInt(args[limitIdx + 1]) || Infinity : Infinity;

if (onlyDiscover) {
  await discover();
} else if (onlyDownload) {
  await download(limit);
} else {
  await discover();
  await download(limit);
}
