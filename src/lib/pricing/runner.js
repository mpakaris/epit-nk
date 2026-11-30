/**
 * Pricing scrape runner.
 * Orchestrates adapters → normalizes → upserts to DB → writes history on price change.
 */

import { createAdminClient } from '@/lib/supabase/admin';
import { normalizeCategory, normalizeUnit, normalizeBrandTier } from './normalize.js';
import { getAdapter, getActiveAdapters } from './adapters/index.js';

export async function runScrapeJob(options = {}) {
  const admin = createAdminClient();
  const {
    sourceSlug,   // if set: run only this adapter
    dryRun = false,
    maxPages = 2,
    maxProducts = 40,
  } = options;

  // Determine which adapters to run
  const adapters = sourceSlug
    ? [getAdapter(sourceSlug)].filter(Boolean)
    : getActiveAdapters();

  if (!adapters.length) {
    throw new Error(`No adapter found for slug: ${sourceSlug}`);
  }

  // Look up source IDs + adapter_config (holds the category cursor) from DB
  const { data: sources } = await admin
    .from('pricing_sources')
    .select('id, slug, adapter_config')
    .in('slug', adapters.map(a => a.sourceSlug));

  const sourceMap = Object.fromEntries((sources || []).map(s => [s.slug, s]));

  const results = [];

  for (const adapter of adapters) {
    const source = sourceMap[adapter.sourceSlug];
    if (!source) {
      results.push({ slug: adapter.sourceSlug, error: 'source not found in DB' });
      continue;
    }
    const sourceId = source.id;

    // Category cursor: rotate through categories so each run fetches different products.
    // Stored in adapter_config.category_offset (0-indexed, wraps around).
    const adapterConfig = source.adapter_config ?? {};
    const categoryOffset = adapterConfig.category_offset ?? 0;

    // Create scrape run record
    let runId = null;
    if (!dryRun) {
      const { data: runRow } = await admin
        .from('pricing_scrape_runs')
        .insert({ source_id: sourceId, started_at: new Date().toISOString(), status: 'running' })
        .select('id')
        .single();
      runId = runRow?.id;
    }

    const stats = { scraped: 0, new: 0, updated: 0, errors: 0 };
    const errorLog = [];

    let subcatsScraped = 0;
    const onSubcatDone = () => { subcatsScraped++; };

    try {
      for await (const rawProduct of adapter.scrape({ maxPages, maxProducts, categoryOffset, onSubcatDone })) {
        stats.scraped++;

        try {
          const normalized = normalizeProduct(rawProduct, sourceId);

          if (dryRun) {
            console.log('[dry-run]', normalized.name, normalized.price_brutto, normalized.price_unit);
            continue;
          }

          const result = await upsertProduct(admin, normalized);
          if (result.is_new) stats.new++;
          else stats.updated++;

          if (result.price_changed && result.id) {
            await admin.from('pricing_history').insert({
              product_id: result.id,
              price_brutto: normalized.price_brutto,
              price_netto: normalized.price_netto || null,
            });
          }
        } catch (err) {
          stats.errors++;
          errorLog.push({ url: rawProduct.product_url, error: err.message });
        }
      }
    } catch (err) {
      stats.errors++;
      errorLog.push({ error: err.message });
    }

    // Finalise scrape run
    if (!dryRun && runId) {
      await admin.from('pricing_scrape_runs').update({
        status: stats.errors > 0 && stats.scraped === 0 ? 'failed' : 'completed',
        completed_at: new Date().toISOString(),
        products_scraped: stats.scraped,
        products_new: stats.new,
        products_updated: stats.updated,
        products_errors: stats.errors,
        error_log: errorLog,
      }).eq('id', runId);

      // Advance the category cursor so the next run starts at a different category.
      // We advance by the number of subcategories completed this run (minimum 1).
      const advance = Math.max(subcatsScraped, 1);
      const nextOffset = (categoryOffset + advance) % (adapter.categoryCount ?? 5);
      await admin.from('pricing_sources')
        .update({
          last_scraped_at: new Date().toISOString(),
          adapter_config: { ...adapterConfig, category_offset: nextOffset },
        })
        .eq('id', sourceId);
    }

    results.push({ slug: adapter.sourceSlug, run_id: runId, ...stats });
  }

  return results;
}

function normalizeProduct(raw, sourceId) {
  const category = normalizeCategory(raw.category_raw);
  const priceUnit = normalizeUnit(raw.price_unit);
  const brandTier = normalizeBrandTier(raw.brand);

  return {
    source_id: sourceId,
    external_id: raw.external_id || null,
    ean: raw.ean || null,
    name: raw.name,
    description: raw.description || null,
    brand: raw.brand || null,
    brand_tier: brandTier,
    category_raw: raw.category_raw || null,
    category,
    trade: null, // trade mapping can be added later
    price_brutto: raw.price_brutto,
    price_netto: raw.price_netto || null,
    price_unit: priceUnit,
    price_secondary: raw.price_secondary || null,
    price_secondary_unit: raw.price_secondary_unit ? normalizeUnit(raw.price_secondary_unit) : null,
    price_valid_until: raw.price_valid_until || null,
    image_url: raw.image_url || null,
    product_url: raw.product_url,
    stock_raw: raw.stock_raw || null,
    in_stock: raw.in_stock ?? null,
    stock_quantity: raw.stock_quantity || null,
    rating: raw.rating || null,
    rating_count: raw.rating_count || null,
    specs: raw.specs || {},
    scraped_at: new Date().toISOString(),
  };
}

async function upsertProduct(admin, product) {
  // For upsert we need external_id — if null, use product_url as fallback key
  const effectiveExternalId = product.external_id || hashUrl(product.product_url);
  const productWithId = { ...product, external_id: effectiveExternalId };

  const { data, error } = await admin.rpc('pricing_upsert_product', {
    p_product: productWithId,
  });

  // Fallback: if RPC doesn't exist, do manual upsert
  if (error && error.code === 'PGRST202') {
    return manualUpsert(admin, productWithId);
  }

  if (error) throw new Error(error.message);
  return data || { is_new: false, price_changed: false, id: null };
}

async function manualUpsert(admin, product) {
  // Check if product exists
  const { data: existing } = await admin
    .from('pricing_products')
    .select('id, price_brutto')
    .eq('source_id', product.source_id)
    .eq('external_id', product.external_id)
    .maybeSingle();

  if (!existing) {
    const { data: inserted } = await admin
      .from('pricing_products')
      .insert(product)
      .select('id')
      .single();
    return { id: inserted?.id, is_new: true, price_changed: false };
  }

  const priceChanged = existing.price_brutto !== product.price_brutto;
  await admin.from('pricing_products').update({
    name: product.name,
    description: product.description,
    brand: product.brand,
    brand_tier: product.brand_tier,
    category: product.category,
    category_raw: product.category_raw,
    price_brutto: product.price_brutto,
    price_netto: product.price_netto,
    price_unit: product.price_unit,
    price_secondary: product.price_secondary,
    price_secondary_unit: product.price_secondary_unit,
    price_valid_until: product.price_valid_until,
    image_url: product.image_url,
    stock_raw: product.stock_raw,
    in_stock: product.in_stock,
    stock_quantity: product.stock_quantity,
    rating: product.rating,
    rating_count: product.rating_count,
    specs: product.specs,
    scraped_at: product.scraped_at,
  }).eq('id', existing.id);

  return { id: existing.id, is_new: false, price_changed: priceChanged };
}

function hashUrl(url) {
  // Simple deterministic ID from URL
  let hash = 0;
  for (let i = 0; i < url.length; i++) {
    hash = ((hash << 5) - hash) + url.charCodeAt(i);
    hash |= 0;
  }
  return `url_${Math.abs(hash)}`;
}
