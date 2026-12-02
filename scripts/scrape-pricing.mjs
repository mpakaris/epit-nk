/**
 * scrape-pricing — CLI runner for the pricing scraper
 *
 * Bypasses the Next.js API route so there is no HTTP timeout.
 * Streams products from the adapter and upserts directly to Supabase.
 *
 * Usage:
 *   node scripts/scrape-pricing.mjs                        # Praktiker, all products
 *   node scripts/scrape-pricing.mjs --source praktiker     # explicit source
 *   node scripts/scrape-pricing.mjs --source kezertuzep
 *   node scripts/scrape-pricing.mjs --max 500              # stop after 500 products
 *   node scripts/scrape-pricing.mjs --dry-run              # extract only, no DB writes
 */

import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dir = dirname(fileURLToPath(import.meta.url));

// ── env ──────────────────────────────────────────────────────────────────────

function loadEnv() {
  try {
    const raw = readFileSync(resolve(__dir, '../.env.local'), 'utf8');
    for (const line of raw.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq < 0) continue;
      const k = trimmed.slice(0, eq).trim();
      const v = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      process.env[k] ??= v;
    }
  } catch {}
}
loadEnv();

const SUPABASE_URL  = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_KEY   = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local');
  process.exit(1);
}

// ── args ─────────────────────────────────────────────────────────────────────

const args = process.argv.slice(2);
const get  = (flag) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : null; };
const has  = (flag) => args.includes(flag);

const SOURCE  = get('--source') || 'praktiker';
const MAX     = parseInt(get('--max') || '20000', 10);
const DRY_RUN = has('--dry-run');

// ── imports ───────────────────────────────────────────────────────────────────

const { ADAPTERS }          = await import('../src/lib/pricing/adapters/index.js');
const { normalizeCategory, normalizeUnit, normalizeBrandTier } = await import('../src/lib/pricing/normalize.js');

const adapter = ADAPTERS[SOURCE];
if (!adapter) {
  console.error(`Unknown source: "${SOURCE}". Available: ${Object.keys(ADAPTERS).join(', ')}`);
  process.exit(1);
}

// ── Supabase ──────────────────────────────────────────────────────────────────

const db = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false },
});

// ── helpers ───────────────────────────────────────────────────────────────────

function normalizeProduct(raw, sourceId) {
  const category  = normalizeCategory(raw.category_raw);
  const priceUnit = normalizeUnit(raw.price_unit);
  const brandTier = normalizeBrandTier(raw.brand);
  return {
    source_id:            sourceId,
    external_id:          raw.external_id || hashUrl(raw.product_url),
    ean:                  raw.ean || null,
    name:                 raw.name,
    description:          raw.description || null,
    brand:                raw.brand || null,
    brand_tier:           brandTier,
    category_raw:         raw.category_raw || null,
    category,
    trade:                null,
    price_brutto:         raw.price_brutto,
    price_netto:          raw.price_netto || null,
    price_unit:           priceUnit,
    price_secondary:      raw.price_secondary || null,
    price_secondary_unit: raw.price_secondary_unit ? normalizeUnit(raw.price_secondary_unit) : null,
    price_valid_until:    raw.price_valid_until || null,
    image_url:            raw.image_url || null,
    product_url:          raw.product_url,
    stock_raw:            raw.stock_raw || null,
    in_stock:             raw.in_stock ?? null,
    stock_quantity:       raw.stock_quantity || null,
    rating:               raw.rating || null,
    rating_count:         raw.rating_count || null,
    specs:                raw.specs || {},
    scraped_at:           new Date().toISOString(),
  };
}

function hashUrl(url) {
  let h = 0;
  for (let i = 0; i < url.length; i++) { h = ((h << 5) - h) + url.charCodeAt(i); h |= 0; }
  return `url_${Math.abs(h)}`;
}

async function upsert(product) {
  const { data: existing } = await db
    .from('pricing_products')
    .select('id, price_brutto')
    .eq('source_id', product.source_id)
    .eq('external_id', product.external_id)
    .maybeSingle();

  if (!existing) {
    const { data, error } = await db.from('pricing_products').insert(product).select('id').single();
    if (error) throw new Error(error.message);
    return { id: data.id, is_new: true, price_changed: false };
  }

  const priceChanged = existing.price_brutto !== product.price_brutto;
  const { error } = await db.from('pricing_products').update({
    name: product.name, description: product.description,
    brand: product.brand, brand_tier: product.brand_tier,
    category: product.category, category_raw: product.category_raw,
    price_brutto: product.price_brutto, price_netto: product.price_netto,
    price_unit: product.price_unit,
    price_secondary: product.price_secondary, price_secondary_unit: product.price_secondary_unit,
    image_url: product.image_url, stock_raw: product.stock_raw,
    in_stock: product.in_stock, stock_quantity: product.stock_quantity,
    rating: product.rating, rating_count: product.rating_count,
    specs: product.specs, scraped_at: product.scraped_at,
  }).eq('id', existing.id);
  if (error) throw new Error(error.message);
  return { id: existing.id, is_new: false, price_changed: priceChanged };
}

// ── main ──────────────────────────────────────────────────────────────────────

console.log(`\n🔧 scrape-pricing`);
console.log(`   source  : ${SOURCE}`);
console.log(`   max     : ${MAX}`);
console.log(`   dry-run : ${DRY_RUN}`);
console.log('');

// Look up source row in DB
const { data: sourceRow, error: srcErr } = await db
  .from('pricing_sources')
  .select('id, slug, adapter_config')
  .eq('slug', SOURCE)
  .single();

if (srcErr || !sourceRow) {
  console.error(`Source "${SOURCE}" not found in pricing_sources table.`);
  console.error('Run migration 169 first, or check the slug.');
  process.exit(1);
}

const sourceId     = sourceRow.id;
const adapterConfig = sourceRow.adapter_config ?? {};
const categoryOffset = adapterConfig.category_offset ?? 0;
console.log(`   sourceId: ${sourceId}`);
console.log(`   offset  : ${categoryOffset}`);
console.log('');

// Create scrape run record
let runId = null;
if (!DRY_RUN) {
  const { data: run } = await db
    .from('pricing_scrape_runs')
    .insert({ source_id: sourceId, started_at: new Date().toISOString(), status: 'running' })
    .select('id').single();
  runId = run?.id;
}

const stats = { scraped: 0, new: 0, updated: 0, priceChanges: 0, errors: 0 };
const startMs = Date.now();
let subcatsScraped = 0;
const onSubcatDone = () => { subcatsScraped++; };

try {
  for await (const raw of adapter.scrape({ maxProducts: MAX, categoryOffset, onSubcatDone })) {
    stats.scraped++;

    if (DRY_RUN) {
      console.log(`[dry] ${raw.name} — ${raw.price_brutto} Ft/${raw.price_unit}`);
      continue;
    }

    try {
      const normalized = normalizeProduct(raw, sourceId);
      const result = await upsert(normalized);

      if (result.is_new)        stats.new++;
      else                       stats.updated++;
      if (result.price_changed) stats.priceChanges++;

      if (result.price_changed && result.id) {
        await db.from('pricing_history').insert({
          product_id: result.id,
          price_brutto: normalized.price_brutto,
          price_netto: normalized.price_netto || null,
        });
      }

      // Progress every 100 products
      if (stats.scraped % 100 === 0) {
        const elapsed = ((Date.now() - startMs) / 1000).toFixed(0);
        console.log(`   [${elapsed}s] ${stats.scraped} scraped — +${stats.new} new  ↻${stats.updated} updated`);
      }
    } catch (err) {
      stats.errors++;
      console.warn(`   ✗ error on "${raw.name}": ${err.message}`);
    }
  }
} catch (err) {
  stats.errors++;
  console.error(`   Fatal: ${err.message}`);
}

const elapsed = ((Date.now() - startMs) / 1000).toFixed(1);

// Finalise run record + advance cursor
if (!DRY_RUN && runId) {
  const advance    = Math.max(subcatsScraped, 1);
  const nextOffset = (categoryOffset + advance) % (adapter.categoryCount ?? 10);

  await db.from('pricing_scrape_runs').update({
    status: stats.errors > 0 && stats.scraped === 0 ? 'failed' : 'completed',
    completed_at: new Date().toISOString(),
    products_scraped: stats.scraped,
    products_new: stats.new,
    products_updated: stats.updated,
    products_errors: stats.errors,
  }).eq('id', runId);

  await db.from('pricing_sources').update({
    last_scraped_at: new Date().toISOString(),
    adapter_config: { ...adapterConfig, category_offset: nextOffset },
  }).eq('id', sourceId);
}

console.log('');
console.log(`✅ Done in ${elapsed}s`);
console.log(`   scraped : ${stats.scraped}`);
console.log(`   new     : ${stats.new}`);
console.log(`   updated : ${stats.updated}`);
console.log(`   changes : ${stats.priceChanges}`);
console.log(`   errors  : ${stats.errors}`);
console.log('');
