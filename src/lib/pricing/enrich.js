/**
 * Product enrichment: scrapes individual product pages for fields missing
 * from the category listing pass (SKU, nettó price, description, hi-res image).
 *
 * Rate-limited to stay under Firecrawl free plan (10 req/min):
 *   7 s between requests → ~8 req/min.
 */

import { createAdminClient } from '@/lib/supabase/admin';
import { fcScrape } from './firecrawl.js';
import { parseHuf, sleep } from './base.js';

export async function enrichProducts(options = {}) {
  const admin = createAdminClient();
  const limit = options.limit ?? 10; // conservative: 10 products per enrichment run
  const sourceSlug = options.sourceSlug ?? null;

  // Find products that are missing image or SKU (enrichment candidates)
  let query = admin
    .from('pricing_products')
    .select('id, product_url, source_id, pricing_sources!inner(slug)')
    .is('image_url', null)
    .not('product_url', 'is', null)
    .order('created_at', { ascending: true })
    .limit(limit);

  if (sourceSlug) {
    query = query.eq('pricing_sources.slug', sourceSlug);
  }

  const { data: products, error } = await query;
  if (error) throw new Error(error.message);
  if (!products?.length) return { enriched: 0, errors: 0 };

  let enriched = 0;
  let errors = 0;

  for (const product of products) {
    try {
      const data = await fcScrape(product.product_url, { formats: ['markdown', 'metadata'] });
      const md = data.markdown ?? '';
      const meta = data.metadata ?? {};

      const updates = {};

      // High-res image from og:image
      const imageUrl = meta.ogImage || meta['og:image'] || null;
      if (imageUrl) updates.image_url = imageUrl;

      // Also try markdown image
      if (!updates.image_url) {
        const imgM = md.match(/!\[[^\]]*\]\((https?:\/\/[^)]+\.(?:jpg|jpeg|png|webp)[^)]*)\)/i);
        if (imgM) updates.image_url = imgM[1];
      }

      // SKU / cikkszám
      const skuM = md.match(/[Cc]ikkszám[:\s*]+([A-Z0-9\-]{3,30})/i)
        || md.match(/SKU[:\s*]+([A-Z0-9\-]{3,30})/i);
      if (skuM) updates.external_id = skuM[1].trim();

      // Nettó price
      const nettoM = md.match(/[Nn]ett[oó][:\s]+(\d[\d\s]*)\s*Ft/);
      if (nettoM) updates.price_netto = parseHuf(nettoM[1]);

      // Description
      const desc = meta.ogDescription || meta.description || null;
      if (desc && desc.length > 20) updates.description = desc;

      // Exact stock count
      const stockM = md.match(/[Rr]aktáron[:\s]+(\d[\d\s]*)\s*(zsák|db|m2|fm|m3|T|q|kg|tek|tábla|szál)/i);
      if (stockM) {
        updates.stock_quantity = parseHuf(stockM[1]);
        updates.in_stock = true;
        updates.stock_raw = `Raktáron: ${updates.stock_quantity} ${stockM[2]}`;
      }

      if (Object.keys(updates).length > 0) {
        await admin.from('pricing_products').update(updates).eq('id', product.id);
        enriched++;
      }
    } catch (err) {
      console.error(`[enrich] ${product.product_url}`, err.message);
      errors++;
    }

    await sleep(7000); // 7s between Firecrawl calls — stays under 10 req/min
  }

  return { enriched, errors, processed: products.length };
}
