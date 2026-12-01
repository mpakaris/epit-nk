/**
 * dc-discover — Phase 1: build document manifests from download centers
 *
 * Scrapes each source's download center via Firecrawl and saves a manifest
 * JSON with document metadata (name, URL, type, size, pages). No PDF download.
 *
 * Usage:
 *   node scripts/dc-discover.mjs knauf          scrape one source
 *   node scripts/dc-discover.mjs --all          scrape all configured sources
 *   node scripts/dc-discover.mjs knauf --merge  merge browser-export JSONs into manifest
 *
 * Output: scripts/manifests/{source}.json
 *
 * Pagination: Firecrawl returns only the first 20 items per doc type.
 * For the full list, follow the browser-console instructions in docs/download-centers.md,
 * save the result as scripts/manifests/{source}-{slug}-full.json, then run --merge.
 */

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

const FIRECRAWL_KEY = process.env.FIRECRAWL_API_KEY;
if (!FIRECRAWL_KEY) { console.error('Missing FIRECRAWL_API_KEY'); process.exit(1); }

const SOURCES   = JSON.parse(readFileSync(resolve(__dir, 'sources.json'), 'utf8'));
const MANIFESTS = resolve(__dir, 'manifests');

// ── Firecrawl scrape ──────────────────────────────────────────────────────────
async function firecrawlScrape(url) {
  const res = await fetch('https://api.firecrawl.dev/v2/scrape', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${FIRECRAWL_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, formats: ['markdown', 'links'], onlyMainContent: false }),
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) throw new Error(`Firecrawl HTTP ${res.status}`);
  const data = await res.json();
  if (!data.success) throw new Error(`Firecrawl: ${data.error}`);
  return data.data;
}

// ── parse Knauf markdown table ────────────────────────────────────────────────
function parseKnaufTable(markdown, links, docTypeSlug) {
  const docs = [];
  const rows = markdown.split('\n').filter(l => l.startsWith('|') && l.includes('download=true'));

  for (const row of rows) {
    const urlMatch = row.match(/\(https:\/\/knauf\.com\/api\/download-center[^)]+download=true[^)]*\)/);
    if (!urlMatch) continue;
    const url = urlMatch[0].slice(1, -1);

    const nameMatch = row.match(/\|\s*([^|]+?)\s*<br>/);
    const name = nameMatch ? nameMatch[1].trim() : '';
    const typeMatch = row.match(/<br>\s*([^|]+?)\s*\|/);
    const types = typeMatch ? typeMatch[1].trim() : '';
    const cells = row.split('|').map(c => c.trim());

    docs.push({
      id:               url.match(/assets\/([a-f0-9-]{36})/)?.[1] ?? null,
      name,
      doc_type:         docTypeSlug,
      types_label:      types,
      publication_date: cells[3] || null,
      file_size_kb:     parseSizeKb(cells[5]),
      page_count:       parseInt(cells[6]) || null,
      source_url:       url,
      content:          null,
      downloaded_at:    null,
      ingested_at:      null,
    });
  }

  // detect total from "X from Y Elemek"
  const totalMatch = markdown.match(/(\d+)\s+from\s*(\d+)\s+Elemek/);
  const shownOf = totalMatch ? { shown: parseInt(totalMatch[1]), total: parseInt(totalMatch[2]) } : null;

  return { docs, shownOf };
}

// ── parse generic links (fallback for unknown sources) ────────────────────────
function parseGenericLinks(markdown, links) {
  const pdfLinks = (links || []).filter(l => /\.pdf/i.test(l) || l.includes('download'));
  return pdfLinks.map(url => ({
    id: null, name: url.split('/').pop().replace(/\?.*/, ''), doc_type: 'unknown',
    types_label: '', publication_date: null, file_size_kb: null, page_count: null,
    source_url: url, content: null, downloaded_at: null, ingested_at: null,
  }));
}

function parseSizeKb(t) {
  if (!t) return null;
  const m = t.match(/([\d,.]+)\s*(kB|MB)/i);
  if (!m) return null;
  const v = parseFloat(m[1].replace(',', '.'));
  return m[2].toUpperCase() === 'MB' ? Math.round(v * 1024) : Math.round(v);
}

// ── load or init manifest ─────────────────────────────────────────────────────
function loadManifest(sourceKey) {
  const path = resolve(MANIFESTS, `${sourceKey}.json`);
  if (existsSync(path)) return JSON.parse(readFileSync(path, 'utf8'));
  return { source: sourceKey, discovered_at: null, documents: [] };
}

function saveManifest(sourceKey, manifest) {
  const path = resolve(MANIFESTS, `${sourceKey}.json`);
  writeFileSync(path, JSON.stringify(manifest, null, 2));
  console.log(`  Saved → ${path}`);
}

// ── discover one source ───────────────────────────────────────────────────────
async function discoverSource(sourceKey) {
  const cfg = SOURCES[sourceKey];
  if (!cfg) { console.error(`Unknown source: ${sourceKey}`); return; }
  if (!cfg.base_url) { console.log(`Skipping ${sourceKey} — no base_url configured yet`); return; }

  console.log(`\n${'─'.repeat(60)}`);
  console.log(`Source: ${cfg.name} (${sourceKey})`);

  const manifest = loadManifest(sourceKey);
  const existing = new Set(manifest.documents.map(d => d.source_url));
  let newDocs = 0;

  for (const docType of cfg.doc_types) {
    const url = `${cfg.base_url}?${docType.url_param}`;
    console.log(`\n  Doc type: ${docType.label}`);
    console.log(`  URL: ${url}`);

    try {
      const { markdown, links } = await firecrawlScrape(url);

      let docs, shownOf;
      if (cfg.parse_strategy === 'knauf-table') {
        ({ docs, shownOf } = parseKnaufTable(markdown, links, docType.slug));
      } else {
        docs = parseGenericLinks(markdown, links);
        shownOf = null;
      }

      for (const doc of docs) {
        if (!existing.has(doc.source_url)) {
          manifest.documents.push(doc);
          existing.add(doc.source_url);
          newDocs++;
        }
      }

      if (shownOf) {
        console.log(`  Scraped: ${docs.length} of ${shownOf.total} total`);
        if (shownOf.total > shownOf.shown) {
          console.log(`  ⚠  ${shownOf.total - shownOf.shown} more items not fetched.`);
          console.log(`     → Follow browser-console steps in docs/download-centers.md`);
          console.log(`     → Save as manifests/${sourceKey}-${docType.slug}-full.json`);
          console.log(`     → Run: node scripts/dc-discover.mjs ${sourceKey} --merge`);
        }
      } else {
        console.log(`  Found: ${docs.length} documents`);
      }

      await new Promise(r => setTimeout(r, 1000));
    } catch (err) {
      console.error(`  ERROR: ${err.message}`);
    }
  }

  manifest.discovered_at = new Date().toISOString();
  saveManifest(sourceKey, manifest);
  console.log(`\n  New documents added: ${newDocs}`);
  console.log(`  Total in manifest:   ${manifest.documents.length}`);
}

// ── merge browser-export JSONs into manifest ──────────────────────────────────
function mergeSource(sourceKey) {
  const manifest = loadManifest(sourceKey);
  const existing = new Set(manifest.documents.map(d => d.source_url));

  // look for all *-full.json files for this source
  const fullFiles = readdirSync(MANIFESTS)
    .filter(f => f.startsWith(`${sourceKey}-`) && f.endsWith('-full.json'));

  if (fullFiles.length === 0) {
    console.log(`No *-full.json files found in manifests/ for source "${sourceKey}".`);
    return;
  }

  let added = 0;
  for (const file of fullFiles) {
    const raw = JSON.parse(readFileSync(resolve(MANIFESTS, file), 'utf8'));
    const slug = file.replace(`${sourceKey}-`, '').replace('-full.json', '');
    console.log(`Merging ${file} (${raw.length} items, doc_type=${slug})`);

    for (const item of raw) {
      const url = item.url || item.source_url;
      if (!url || existing.has(url)) continue;

      manifest.documents.push({
        id:               url.match(/assets\/([a-f0-9-]{36})/)?.[1] ?? null,
        name:             item.name || '',
        doc_type:         slug,
        types_label:      item.types || '',
        publication_date: item.date || null,
        file_size_kb:     parseSizeKb(item.size),
        page_count:       parseInt(item.pages) || null,
        source_url:       url,
        content:          null,
        downloaded_at:    null,
        ingested_at:      null,
      });
      existing.add(url);
      added++;
    }
  }

  saveManifest(sourceKey, manifest);
  console.log(`Added ${added} documents. Total: ${manifest.documents.length}`);
}

// ── main ──────────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const merge = args.includes('--merge');
const all   = args.includes('--all');
const keys  = args.filter(a => !a.startsWith('--'));

if (merge) {
  const sourceKey = keys[0];
  if (!sourceKey) { console.error('Usage: dc-discover.mjs {source} --merge'); process.exit(1); }
  mergeSource(sourceKey);
} else if (all) {
  for (const key of Object.keys(SOURCES)) await discoverSource(key);
} else if (keys.length > 0) {
  for (const key of keys) await discoverSource(key);
} else {
  console.log('Usage:');
  console.log('  node scripts/dc-discover.mjs {source}         discover one source');
  console.log('  node scripts/dc-discover.mjs --all            discover all sources');
  console.log('  node scripts/dc-discover.mjs {source} --merge merge browser exports');
  console.log('\nConfigured sources:', Object.keys(SOURCES).join(', '));
}
