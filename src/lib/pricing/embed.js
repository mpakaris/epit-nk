/**
 * Embedding pipeline: batch-embed new/changed products via OpenAI.
 * Uses text-embedding-3-small with dimensions=512 (Supabase free tier safe).
 */

import { createAdminClient } from '@/lib/supabase/admin';
import { openaiEmbedBatch } from '@/lib/aiService';

const SKIP_CATEGORIES = new Set(); // embed everything — all data is construction-specific
const BATCH_SIZE = 100;
const EMBED_LIMIT = 500;

export async function embedNewProducts(options = {}) {
  const admin = createAdminClient();
  const limit = options.limit ?? EMBED_LIMIT;

  // Find products that need embedding
  const { data: products, error } = await admin
    .from('pricing_products')
    .select('id, name, brand, category, description')
    .is('embedding', null)
    .limit(limit);

  if (error) throw new Error(error.message);
  if (!products?.length) return { embedded: 0 };

  let embedded = 0;

  for (let i = 0; i < products.length; i += BATCH_SIZE) {
    const batch = products.slice(i, i + BATCH_SIZE);
    const inputs = batch.map(p =>
      `${p.name} ${p.brand ?? ''} ${p.category} ${(p.description ?? '').slice(0, 200)}`.trim()
    );

    const { raw } = await openaiEmbedBatch({ inputs, userId: options.userId, callType: 'pricing_embed' });
    const embeddings = raw.data;

    // Update each product with its embedding
    await Promise.all(batch.map(async (product, idx) => {
      const embedding = embeddings[idx]?.embedding;
      if (!embedding) return;
      await admin.from('pricing_products').update({
        embedding,
        embedding_input: inputs[idx],
      }).eq('id', product.id);
    }));

    embedded += batch.length;
  }

  return { embedded };
}
