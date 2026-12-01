/**
 * rigips-download.mjs
 *
 * Phase 1 — Discover: scrapes the three Rigips listing pages via URL pagination
 *            (?page=0, ?page=1, ...) using Firecrawl, extracts PDF view URLs,
 *            skips LEJÁRT (expired) documents, saves a manifest.
 *
 * Phase 2 — Download: fetches each PDF directly via HTTPS (no Firecrawl needed —
 *            Rigips has no Cloudflare protection) into knowledgebasis/3_Rigips/PDF/
 *
 * Usage:
 *   node scripts/rigips-download.mjs               discover + download all
 *   node scripts/rigips-download.mjs --discover    discover only (build manifest)
 *   node scripts/rigips-download.mjs --download    download only (needs manifest)
 *   node scripts/rigips-download.mjs --limit 10    download first N (testing)
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync, createWriteStream } from 'fs';
import { resolve, dirname, basename } from 'path';
import { fileURLToPath } from 'url';
import https from 'https';
import http from 'http';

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

const MANIFEST_PATH = resolve(__dir, 'manifests/rigips.json');
const PDF_DIR       = resolve(__dir, '../knowledgebasis/3_Rigips/PDF');

// Three listing pages + max pages to try (stop early if page is empty)
const LISTINGS = [
  { url: 'https://www.rigips.hu/muszaki-adatlapok',    maxPages: 15, category: 'muszaki-adatlap' },
  { url: 'https://www.rigips.hu/hasznalati-utmutatok', maxPages:  6, category: 'hasznalati-utmutato' },
  { url: 'https://www.rigips.hu/rendszerminositesek',  maxPages:  4, category: 'rendszerminosites' },
];

// ── Firecrawl scrape ──────────────────────────────────────────────────────────
async function firecrawlScrape(url) {
  const res = await fetch('https://api.firecrawl.dev/v2/scrape', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${FIRECRAWL_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, formats: ['markdown', 'links'], onlyMainContent: true }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`Firecrawl HTTP ${res.status}`);
  const data = await res.json();
  if (!data.success) throw new Error(`Firecrawl: ${data.error}`);
  return data.data;
}

// ── Parse a Rigips listing page ───────────────────────────────────────────────
// Each entry in markdown is delimited by "\nlabel\n". We extract name + view URL,
// then skip entries whose name contains "LEJÁRT".
function parseRigipsPage(markdown, links) {
  const docs = [];

  // Split on the entry separator
  const entries = markdown.split(/\nlabel\n/);

  for (const entry of entries) {
    // Extract view URL: [Megtekintés](url)
    const urlMatch = entry.match(/\[Megtekint[eé]s\]\((https:\/\/www\.rigips\.hu\/dokumentumok\/[^)]+\.pdf)\)/i);
    if (!urlMatch) continue;
    const url = urlMatch[1];

    // Extract name: last non-empty line before ".pdf |"
    const lines = entry.split('\n').map(l => l.trim()).filter(Boolean);
    const pdfLineIdx = lines.findIndex(l => l.startsWith('.pdf'));
    let name = '';
    if (pdfLineIdx > 0) {
      // Name is the last non-empty, non-image, non-type line before .pdf
      for (let i = pdfLineIdx - 1; i >= 0; i--) {
        const l = lines[i];
        if (l.startsWith('!') || l === 'Rendszerminősítés' || l === 'Műszaki adatlap' ||
            l === 'Használati útmutató' || l === 'Lejárt dokumentumok,') continue;
        if (l) { name = l.replace(/\\_/g, '_'); break; }
      }
    }

    // Skip expired documents
    if (name.includes('LEJÁRT') || entry.includes('LEJÁRT')) continue;

    // Extract size
    const sizeMatch = entry.match(/\.pdf\s*\\\|\s*([\d.,]+\s*(?:KB|MB))/i);
    const size = sizeMatch ? sizeMatch[1] : null;

    docs.push({ name: name || basename(url, '.pdf'), source_url: url, size });
  }

  return docs;
}

// ── Discover all pages for one listing ───────────────────────────────────────
// startPage: resume from this page (0-indexed). Allows continuing after a rate limit.
async function discoverListing(listing, startPage = 0) {
  console.log(`\n  Category: ${listing.category} (start page: ${startPage})`);
  const allDocs = [];
  const seen = new Set();

  for (let page = startPage; page < listing.maxPages; page++) {
    const url = page === 0 ? listing.url : `${listing.url}?page=${page}`;
    process.stdout.write(`    page ${page}: `);

    try {
      const { markdown, links } = await firecrawlScrape(url);
      const docs = parseRigipsPage(markdown, links);

      let newCount = 0;
      for (const doc of docs) {
        if (!seen.has(doc.source_url)) {
          seen.add(doc.source_url);
          allDocs.push(doc);
          newCount++;
        }
      }

      console.log(`${newCount} new docs (${docs.length} on page)`);

      // Stop if page returned nothing (we've passed the last page)
      if (docs.length === 0) {
        console.log(`    → empty page, stopping`);
        break;
      }

      // Polite pause between Firecrawl calls (6s to stay well under rate limit)
      if (page < listing.maxPages - 1) await new Promise(r => setTimeout(r, 6000));
    } catch (err) {
      console.error(`    ERROR on page ${page}: ${err.message}`);
      // Save progress so far and return — caller can resume next time
      return { docs: allDocs, lastPage: page, error: err.message };
    }
  }

  console.log(`    Total for ${listing.category}: ${allDocs.length} docs`);
  return { docs: allDocs, lastPage: null, error: null };
}

// ── Phase 1: Discover ─────────────────────────────────────────────────────────
// Resumes automatically — tracks the last successfully scraped page per category
// in manifest.category_progress so a re-run continues from where it stopped.
async function discover() {
  console.log('\n══ Phase 1: Discover ══════════════════════════════════════════');

  const manifest = existsSync(MANIFEST_PATH)
    ? JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'))
    : { source: 'rigips', discovered_at: null, documents: [], category_progress: {} };

  if (!manifest.category_progress) manifest.category_progress = {};

  const existing = new Set(manifest.documents.map(d => d.source_url));
  let added = 0;

  for (const listing of LISTINGS) {
    const progress = manifest.category_progress[listing.category] || {};

    // Skip if already fully completed
    if (progress.completed) {
      console.log(`\n  Category: ${listing.category} → already complete, skipping`);
      continue;
    }

    const startPage = progress.last_page != null ? progress.last_page + 1 : 0;
    const { docs, lastPage, error } = await discoverListing(listing, startPage);

    for (const doc of docs) {
      if (!existing.has(doc.source_url)) {
        manifest.documents.push({
          name:          doc.name,
          doc_type:      listing.category,
          size:          doc.size,
          source_url:    doc.source_url,
          local_file:    null,
          downloaded_at: null,
        });
        existing.add(doc.source_url);
        added++;
      }
    }

    // Update progress
    if (error) {
      // Stopped early — record last successful page so next run resumes from here
      manifest.category_progress[listing.category] = {
        completed: false,
        last_page: lastPage - 1 >= startPage ? lastPage - 1 : startPage - 1,
        error,
      };
    } else {
      manifest.category_progress[listing.category] = { completed: true, last_page: lastPage };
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

// ── Download a single PDF via HTTPS ──────────────────────────────────────────
function downloadFile(url, destPath) {
  return new Promise((resolve, reject) => {
    const protocol = url.startsWith('https') ? https : http;

    const request = protocol.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
        'Accept': 'application/pdf,*/*',
        'Referer': 'https://www.rigips.hu/',
      },
      timeout: 60_000,
    }, (res) => {
      // Follow redirects
      if (res.statusCode === 301 || res.statusCode === 302 || res.statusCode === 303) {
        const redirectUrl = res.headers.location;
        if (!redirectUrl) return reject(new Error('Redirect with no location'));
        res.resume();
        return downloadFile(redirectUrl.startsWith('http') ? redirectUrl : `https://www.rigips.hu${redirectUrl}`, destPath)
          .then(resolve).catch(reject);
      }

      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error(`HTTP ${res.statusCode}`));
      }

      const file = createWriteStream(destPath);
      res.pipe(file);
      file.on('finish', () => file.close(() => resolve()));
      file.on('error', (err) => { file.close(); reject(err); });
    });

    request.on('error', reject);
    request.on('timeout', () => { request.destroy(); reject(new Error('Timeout')); });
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

    // Derive filename: use the URL basename, fallback to sanitized name
    const urlFilename = decodeURIComponent(doc.source_url.split('/').pop());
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

    // Checkpoint every 20 files
    if ((i + 1) % 20 === 0) {
      writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2));
      console.log('  [checkpoint saved]');
    }

    // Brief pause between downloads to be polite
    if (i < toProcess.length - 1) await new Promise(r => setTimeout(r, 200));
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
const args        = process.argv.slice(2);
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
