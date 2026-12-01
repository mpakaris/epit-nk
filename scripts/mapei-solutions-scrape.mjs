/**
 * mapei-solutions-scrape.mjs
 *
 * Scrapes all 193 Mapei solution pages (rétegrendek) and saves each one as a
 * .md file in knowledgebasis/2_Mapei/solutions/
 *
 * Each solution page contains a numbered layer system (rétegrend) — this IS
 * the procedure content. No ZIP download needed; the HTML is server-rendered.
 *
 * Pipeline:
 *   Phase 1 — collect all solution URLs from the 9 listing pages
 *   Phase 2 — scrape each solution page, extract title + layer system
 *   Phase 3 — save as .md files (ready for dc-embed.mjs)
 *
 * Usage:
 *   node scripts/mapei-solutions-scrape.mjs               run all phases
 *   node scripts/mapei-solutions-scrape.mjs --urls-only   phase 1 only
 *   node scripts/mapei-solutions-scrape.mjs --scrape-only phase 2+3 (needs manifest)
 *   node scripts/mapei-solutions-scrape.mjs --limit 10    scrape first N solutions
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dir  = dirname(fileURLToPath(import.meta.url));
const KB_DIR = resolve(__dir, '../knowledgebasis/2_Mapei/solutions');
const MANIFEST_PATH = resolve(__dir, 'manifests/mapei-solutions.json');
const BASE = 'https://www.mapei.com';
const LIST_BASE = `${BASE}/hu/hu/termekek-es-megoldasok/megoldasok/megoldasaink-specialis-kereses`;
const TOTAL_PAGES = 9;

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

async function firecrawlScrape(url, retries = 2) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch('https://api.firecrawl.dev/v2/scrape', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${FIRECRAWL_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, formats: ['markdown', 'links'], onlyMainContent: true }),
        signal: AbortSignal.timeout(60_000),
      });
      if (res.status === 429) {
        console.log('    rate limited — waiting 30s');
        await new Promise(r => setTimeout(r, 30_000));
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'unknown');
      return data.data;
    } catch (err) {
      if (attempt === retries) throw err;
      await new Promise(r => setTimeout(r, 5_000 * (attempt + 1)));
    }
  }
}

// ── Phase 1: collect all solution URLs from listing pages ─────────────────────
async function collectUrls() {
  console.log('\n══ Phase 1: Collect solution URLs ═════════════════════════════');

  const manifest = existsSync(MANIFEST_PATH)
    ? JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'))
    : { collected_at: null, solutions: [] };

  const existing = new Set(manifest.solutions.map(s => s.url));
  let added = 0;

  for (let page = 1; page <= TOTAL_PAGES; page++) {
    const url = page === 1 ? LIST_BASE : `${LIST_BASE}?page=${page}`;
    process.stdout.write(`  listing page ${page}/${TOTAL_PAGES}: `);

    try {
      const { links } = await firecrawlScrape(url);

      const solutionUrls = (links || [])
        .filter(l => l.includes('/megoldas-reszletes-informacioi/') && !l.includes('#'))
        .map(l => l.split(' ')[0].trim()); // some links have trailing space + duplicate

      let newCount = 0;
      for (const u of solutionUrls) {
        if (!existing.has(u)) {
          const slug = decodeURIComponent(u.split('/megoldas-reszletes-informacioi/')[1] || '');
          manifest.solutions.push({ url: u, slug, scraped: false });
          existing.add(u);
          newCount++;
        }
      }

      console.log(`${newCount} new URLs (${solutionUrls.length} on page)`);
      await new Promise(r => setTimeout(r, 6_000));
    } catch (err) {
      console.error(`ERROR: ${err.message}`);
    }
  }

  manifest.collected_at = new Date().toISOString();
  mkdirSync(resolve(__dir, 'manifests'), { recursive: true });
  writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2));

  console.log(`\n  Total solutions discovered: ${manifest.solutions.length}`);
  return manifest;
}

// ── Extract layer system from solution page markdown ──────────────────────────
// The page renders numbered layers between the title and the documentation section.
// Pattern: numbered divs (1, 2, 3...) each with a layer description.
function extractLayerSystem(markdown, title) {
  // Find the main content section: after "Vissza\n\nVissza\n\n# Title" and
  // before "### Dokumentáció" or the footer nav
  const titleMarker = `# ${title}`;
  const docMarker   = '### Dokumentáció';
  const altEnd      = '### ![Headphones';

  let start = markdown.indexOf(titleMarker);
  if (start === -1) {
    // fallback: look for a # heading
    const h1 = markdown.match(/\n# (.+)\n/);
    if (h1) start = markdown.indexOf(h1[0]);
  }

  let end = markdown.indexOf(docMarker, start);
  if (end === -1) end = markdown.indexOf(altEnd, start);
  if (end === -1) end = markdown.length;

  const section = start !== -1
    ? markdown.slice(start, end).trim()
    : markdown.slice(0, end).trim();

  // Clean up: remove image lines, navigation artifacts, excessive blank lines
  const lines = section.split('\n')
    .filter(l => !l.startsWith('[![') && !l.startsWith('!['))          // images
    .filter(l => !l.match(/^!\[.*\]\(https?:\/\//))                    // more images
    .map(l => l.replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/g, '$1'))   // keep link text, drop URL
    .map(l => l.trim())
    .filter((l, i, arr) => !(l === '' && arr[i - 1] === ''));          // collapse blank lines

  return lines.join('\n').trim();
}

function sanitize(name) {
  return name.replace(/[/\\:*?"<>|]/g, '-').replace(/\s+/g, '_').slice(0, 100);
}

// ── Phase 2+3: scrape each solution page and save MD ─────────────────────────
async function scrapeSolutions(limit = Infinity) {
  console.log('\n══ Phase 2: Scrape solution pages ═════════════════════════════');

  if (!existsSync(MANIFEST_PATH)) {
    console.error('No manifest found. Run phase 1 first (--urls-only)');
    process.exit(1);
  }

  mkdirSync(KB_DIR, { recursive: true });

  const manifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'));
  const pending  = manifest.solutions.filter(s => !s.scraped);
  const toProcess = pending.slice(0, limit);

  console.log(`Total solutions: ${manifest.solutions.length}`);
  console.log(`Already scraped: ${manifest.solutions.length - pending.length}`);
  console.log(`To scrape now:   ${toProcess.length}`);
  console.log(`Output dir:      ${KB_DIR}\n`);

  let done = 0, errors = 0;

  for (let i = 0; i < toProcess.length; i++) {
    const sol = toProcess[i];
    const label = decodeURIComponent(sol.slug).slice(0, 55).padEnd(55);
    process.stdout.write(`  [${i + 1}/${toProcess.length}] ${label} `);

    try {
      const { markdown, metadata } = await firecrawlScrape(sol.url);

      // Get the page title from metadata or the slug
      // og:title can be a string or an array depending on the page
      let rawTitle = metadata?.['og:title'] || metadata?.title || sol.slug;
      if (Array.isArray(rawTitle)) rawTitle = rawTitle[0];
      const title = String(rawTitle).replace(/\n/g, ' ').trim();

      const layerContent = extractLayerSystem(markdown, title);

      if (!layerContent || layerContent.length < 100) {
        sol.scrape_error = 'no content extracted';
        errors++;
        console.log('⚠ no content');
        await new Promise(r => setTimeout(r, 6_000));
        continue;
      }

      const md = [
        `# ${title}`,
        ``,
        `**Source:** mapei`,
        `**Type:** retegrend`,
        `**URL:** ${sol.url}`,
        ``,
        `---`,
        ``,
        layerContent,
      ].join('\n');

      const filename = `solution_${sanitize(decodeURIComponent(sol.slug))}.md`;
      writeFileSync(resolve(KB_DIR, filename), md);

      sol.scraped    = true;
      sol.local_file = `solutions/${filename}`;
      sol.title      = title;
      done++;
      console.log(`✓  ${layerContent.length} chars`);
    } catch (err) {
      sol.scrape_error = err.message;
      errors++;
      console.log(`✗  ${err.message.slice(0, 60)}`);
    }

    // checkpoint every 20
    if ((i + 1) % 20 === 0) {
      writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2));
      console.log('  [checkpoint saved]');
    }

    await new Promise(r => setTimeout(r, 6_000));
  }

  writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2));

  const totalDone = manifest.solutions.filter(s => s.scraped).length;
  console.log(`\n  Done: ${done} scraped, ${errors} errors`);
  console.log(`  Total scraped: ${totalDone}/${manifest.solutions.length}`);
  if (errors > 0) console.log('  Errored entries saved in manifest. Re-run to retry.');
}

// ── Main ──────────────────────────────────────────────────────────────────────
const args        = process.argv.slice(2);
const urlsOnly    = args.includes('--urls-only');
const scrapeOnly  = args.includes('--scrape-only');
const limitIdx    = args.indexOf('--limit');
const limit       = limitIdx !== -1 ? parseInt(args[limitIdx + 1]) || Infinity : Infinity;

if (urlsOnly) {
  await collectUrls();
} else if (scrapeOnly) {
  await scrapeSolutions(limit);
} else {
  await collectUrls();
  await scrapeSolutions(limit);
}
