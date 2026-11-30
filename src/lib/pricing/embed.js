/**
 * Embedding pipeline: batch-embed new/changed products via OpenAI.
 * Uses text-embedding-3-small with dimensions=512 (Supabase free tier safe).
 */

import { createAdminClient } from '@/lib/supabase/admin';

const SKIP_CATEGORIES = new Set(['egyeb', 'kertepites']);
const BATCH_SIZE = 100;
const EMBED_LIMIT = 500;

export async function embedNewProducts(options = {}) {
  const admin = createAdminClient();
  const limit = options.limit ?? EMBED_LIMIT;

  const apiKey = process.env.OPEN_AI_OCR_KEY;
  if (!apiKey) throw new Error('OPEN_AI_OCR_KEY not set');

  // Find products that need embedding
  const { data: products, error } = await admin
    .from('pricing_products')
    .select('id, name, brand, category, description')
    .is('embedding', null)
    .not('category', 'in', `(${[...SKIP_CATEGORIES].join(',')})`)
    .limit(limit);

  if (error) throw new Error(error.message);
  if (!products?.length) return { embedded: 0 };

  let embedded = 0;

  for (let i = 0; i < products.length; i += BATCH_SIZE) {
    const batch = products.slice(i, i + BATCH_SIZE);
    const inputs = batch.map(p =>
      `${p.name} ${p.brand ?? ''} ${p.category} ${(p.description ?? '').slice(0, 200)}`.trim()
    );

    const response = await fetch('https://api.openai.com/v1/embeddings', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'text-embedding-3-small',
        input: inputs,
        dimensions: 512,
      }),
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(`OpenAI embeddings error: ${err.error?.message || response.status}`);
    }

    const json = await response.json();
    const embeddings = json.data;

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
