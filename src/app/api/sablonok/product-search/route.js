import { createClient }       from '@/lib/supabase/server';
import { createAdminClient }  from '@/lib/supabase/admin';

export async function GET(request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const q = searchParams.get('q')?.trim();
  if (!q || q.length < 2) return Response.json({ products: [] });

  const admin = createAdminClient();

  // Hungarian accent-aware regex matching (same approach as /api/pricing/products)
  const words = q.split(/\s+/).filter(w => w.length >= 2);
  let query = admin
    .from('pricing_products')
    .select('id, name, brand, price_brutto, price_netto, price_unit, category, in_stock, image_url, product_url, pricing_sources(slug, name)')
    .limit(30);

  for (const word of words) {
    const pattern = word
      .replace(/[.+*?^${}()|[\]\\]/g, '\\$&')
      .replace(/[aá]/gi, '[aá]')
      .replace(/[eé]/gi, '[eé]')
      .replace(/[ií]/gi, '[ií]')
      .replace(/[oóöő]/gi, '[oóöő]')
      .replace(/[uúüű]/gi, '[uúüű]');
    query = query.filter('name', 'imatch', pattern);
  }

  query = query.order('in_stock', { ascending: false }).order('name');

  const { data, error } = await query;
  if (error) return Response.json({ error: error.message }, { status: 500 });

  return Response.json({ products: data || [] });
}
