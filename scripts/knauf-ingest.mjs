/**
 * Knauf HU knowledge-base ingestion script
 *
 * Downloads, extracts text from, and stores Knauf product-data-sheets (210)
 * and catalogues (48) into the knowledge_base table.
 *
 * Uses:
 *   - Firecrawl v2 API for discovery (bypasses Cloudflare) + PDF text extraction
 *   - Supabase admin client for DB writes
 *
 * USAGE
 * ─────
 *   node scripts/knauf-ingest.mjs                   # discover top 20 + ingest
 *   node scripts/knauf-ingest.mjs --discover-only   # discover + save knauf-urls.json, stop
 *   node scripts/knauf-ingest.mjs --ingest-only     # read knauf-urls.json and ingest
 *
 * TO GET ALL 210 ITEMS (not just the first 20):
 * ──────────────────────────────────────────────
 * 1. Open in your browser (normal, not headless):
 *    https://knauf.com/hu-HU/tools/download-center?documentTypes%5B0%5D=product-data-sheet&language%5B0%5D=hu
 * 2. Click "Mutasd tovább" until all items appear ("210 from 210 Elemek")
 * 3. Open DevTools console (F12) and run:
 *    copy(JSON.stringify([...document.querySelectorAll('a[href*="download=true"]')].map(a=>{
 *      const cells=a.closest('tr')?.querySelectorAll('td');
 *      const lines=cells?.[1]?.innerText?.trim().split('\n').map(s=>s.trim()).filter(Boolean)||[];
 *      return {name:lines[0]||'',types:lines[1]||'',date:cells?.[2]?.innerText?.trim()||'',
 *              size:cells?.[4]?.innerText?.trim()||'',pages:cells?.[5]?.innerText?.trim()||'',
 *              url:a.href,doc_type:'product-data-sheet'};
 *    })))
 * 4. Paste clipboard into scripts/knauf-urls-products.json
 * 5. Repeat for catalogue type:
 *    https://knauf.com/hu-HU/tools/download-center?documentTypes%5B0%5D=catalogue&language%5B0%5D=hu
 *    Change doc_type to 'catalogue' in the snippet above
 * 6. Merge both files and save as scripts/knauf-urls.json
 * 7. Run: node scripts/knauf-ingest.mjs --ingest-only
 */

import { createClient } from '@supabase/supabase-js';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dir = dirname(fileURLToPath(import.meta.url));

// ── env ──────────────────────────────────────────────────────────────────────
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
const FIRECRAWL_KEY = process.env.FIRECRAWL_API_KEY;

for (const [name, val] of [['NEXT_PUBLIC_SUPABASE_URL', SUPABASE_URL], ['SUPABASE_SERVICE_ROLE_KEY', SUPABASE_KEY], ['FIRECRAWL_API_KEY', FIRECRAWL_KEY]]) {
  if (!val) { console.error(`Missing ${name} in .env.local`); process.exit(1); }
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
const URLS_FILE = resolve(__dir, 'knauf-urls.json');

const DOC_TYPES = [
  { slug: 'product-data-sheet', label: 'Termék adatlap' },
  { slug: 'catalogue',          label: 'Katalógus / Építési rendszer adatlap' },
];

// ── Firecrawl: scrape one filtered page via API (gets first 20 items) ─────────
async function firecrawlScrape(url) {
  const res = await fetch('https://api.firecrawl.dev/v2/scrape', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${FIRECRAWL_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, formats: ['markdown', 'links'], onlyMainContent: false }),
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) throw new Error(`Firecrawl HTTP ${res.status}`);
  const data = await res.json();
  if (!data.success) throw new Error(`Firecrawl error: ${data.error}`);
  return data.data;
}

// ── parse Firecrawl markdown table rows into document records ─────────────────
function parseMarkdownTable(markdown, links, docTypeSlug) {
  const docs = [];

  // Extract download links from the links array
  const downloadLinks = (links || []).filter(l => l.includes('download=true'));

  // Parse the markdown table
  const rows = markdown.split('\n').filter(l => l.startsWith('|') && l.includes('download=true'));

  for (const row of rows) {
    // find download URL in this row
    const urlMatch = row.match(/\(https:\/\/knauf\.com\/api\/download-center[^)]+download=true[^)]*\)/);
    if (!urlMatch) continue;
    const url = urlMatch[0].slice(1, -1); // strip parentheses

    // extract name: second cell, first line before <br>
    const cellMatch = row.match(/\|\s*([^|]+?)\s*<br>/);
    const name = cellMatch ? cellMatch[1].trim() : '';

    // extract type: second cell, after <br>
    const typeMatch = row.match(/<br>\s*([^|]+?)\s*\|/);
    const types = typeMatch ? typeMatch[1].trim() : '';

    // extract columns: date(3), size(5), pages(6)
    const cells = row.split('|').map(c => c.trim());
    const date  = cells[3] || '';
    const size  = cells[5] || '';
    const pages = cells[6] || '';

    if (name) {
      docs.push({ name, types, date, size, pages, url, doc_type: docTypeSlug });
    }
  }

  // fallback: if markdown parsing failed, just use the links array
  if (docs.length === 0 && downloadLinks.length > 0) {
    for (const url of downloadLinks) {
      docs.push({ name: url.match(/assets\/([^?]+)/)?.[1] || 'unknown', types: '', date: '', size: '', pages: '', url, doc_type: docTypeSlug });
    }
  }

  return docs;
}

// ── Firecrawl: extract PDF text ───────────────────────────────────────────────
async function extractPdf(pdfUrl, retries = 2) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch('https://api.firecrawl.dev/v2/scrape', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${FIRECRAWL_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: pdfUrl, formats: ['markdown'], parsers: ['pdf'] }),
        signal: AbortSignal.timeout(90000),
      });
      if (!res.ok) throw new Error(`Firecrawl HTTP ${res.status}`);
      const data = await res.json();
      if (!data.success) throw new Error(`Firecrawl: ${data.error}`);
      return data.data?.markdown || '';
    } catch (err) {
      if (attempt === retries) throw err;
      await new Promise(r => setTimeout(r, 4000 * (attempt + 1)));
    }
  }
  return '';
}

// ── helpers ───────────────────────────────────────────────────────────────────
const parseSizeKb = t => {
  if (!t) return null;
  const m = t.match(/([\d,.]+)\s*(kB|MB)/i);
  if (!m) return null;
  const v = parseFloat(m[1].replace(',', '.'));
  return m[2].toUpperCase() === 'MB' ? Math.round(v * 1024) : Math.round(v);
};

const extractUuid = url => url.match(/assets\/([a-f0-9-]{36})/)?.[1] ?? null;

async function loadExistingUrls() {
  const { data, error } = await supabase.from('knowledge_base').select('source_url').eq('source', 'knauf');
  if (error) throw error;
  return new Set((data || []).map(r => r.source_url));
}

// ── Phase 1: discover URLs ────────────────────────────────────────────────────
async function discoverUrls() {
  console.log('\n=== Phase 1: URL Discovery (Firecrawl — first 20 per type) ===');
  const all = [];

  for (const { slug, label } of DOC_TYPES) {
    const url = `https://knauf.com/hu-HU/tools/download-center?documentTypes%5B0%5D=${slug}&language%5B0%5D=hu`;
    console.log(`\nScraping: ${label} (${slug})`);
    console.log(`  URL: ${url}`);

    try {
      const { markdown, links } = await firecrawlScrape(url);
      const docs = parseMarkdownTable(markdown, links, slug);
      console.log(`  Found ${docs.length} documents`);
      all.push(...docs);
      await new Promise(r => setTimeout(r, 1000));
    } catch (err) {
      console.error(`  ERROR: ${err.message}`);
    }
  }

  console.log(`\nNote: Firecrawl shows only the first 20 items per type.`);
  console.log(`To get all 210 product sheets + 48 catalogues, follow the`);
  console.log(`browser-console instructions in the script header above.`);

  writeFileSync(URLS_FILE, JSON.stringify(all, null, 2));
  console.log(`\nSaved ${all.length} URLs → ${URLS_FILE}`);
  return all;
}

// ── Phase 2: ingest PDFs ──────────────────────────────────────────────────────
async function ingestUrls(docs) {
  console.log(`\n=== Phase 2: PDF Ingest (${docs.length} documents) ===`);
  const existing = await loadExistingUrls();
  console.log(`Already in DB: ${existing.size}`);

  let done = 0, skipped = 0, errors = 0;

  for (let i = 0; i < docs.length; i++) {
    const { url, name, doc_type, date, size, pages } = docs[i];

    if (!url?.includes('assets/')) { skipped++; continue; }
    if (existing.has(url)) {
      console.log(`  [${i+1}/${docs.length}] skip: ${name}`);
      skipped++;
      continue;
    }

    // skip ZIPs — not text-extractable
    const uuid = extractUuid(url);
    console.log(`  [${i+1}/${docs.length}] ${name}`);

    try {
      const content = await extractPdf(url);

      await supabase.from('knowledge_base').upsert({
        source:          'knauf',
        doc_type:        doc_type || 'product-data-sheet',
        document_name:   name,
        source_url:      url,
        external_id:     uuid,
        publication_date: date || null,
        file_size_kb:    parseSizeKb(size),
        page_count:      pages ? (parseInt(pages) || null) : null,
        downloaded_at:   new Date().toISOString(),
        content:         content || null,
      }, { onConflict: 'source_url' });

      existing.add(url);
      done++;
      console.log(`    ✓ ${content.length} chars`);

      await new Promise(r => setTimeout(r, 400));
    } catch (err) {
      console.error(`    ✗ ${err.message}`);
      errors++;
    }
  }

  console.log(`\nDone: ${done} ingested, ${skipped} skipped, ${errors} errors`);
}

// ── main ──────────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const discoverOnly = args.includes('--discover-only');
const ingestOnly   = args.includes('--ingest-only');

console.log('=== Knauf knowledge-base ingest ===\n');

let docs;

if (ingestOnly) {
  if (!existsSync(URLS_FILE)) {
    console.error(`${URLS_FILE} not found.\nRun without --ingest-only first, or follow the browser-console steps in the script header.`);
    process.exit(1);
  }
  docs = JSON.parse(readFileSync(URLS_FILE, 'utf8'));
  console.log(`Loaded ${docs.length} URLs from ${URLS_FILE}`);
} else {
  docs = await discoverUrls();
  if (discoverOnly) {
    console.log('\nDiscovery done. Run with --ingest-only to process.');
    process.exit(0);
  }
}

await ingestUrls(docs);
