import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

export async function GET(request) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authErr } = await supabase.auth.getUser();
    if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

    const admin = createAdminClient();
    const { data: profile } = await admin.from('profiles').select('role').eq('id', user.id).single();
    if (profile?.role !== 'superadmin') return Response.json({ error: 'Superadmin only' }, { status: 403 });

    const { searchParams } = new URL(request.url);
    const category = searchParams.get('category');
    const source = searchParams.get('source');
    const inStock = searchParams.get('in_stock');
    const q = searchParams.get('q');
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const limit = Math.min(50, parseInt(searchParams.get('limit') || '24', 10));
    const offset = (page - 1) * limit;

    let query = admin
      .from('pricing_products')
      .select(`
        id, name, brand, brand_tier, category, category_raw,
        price_brutto, price_netto, price_unit,
        price_secondary, price_secondary_unit,
        in_stock, stock_raw, stock_quantity,
        image_url, product_url, external_id,
        rating, rating_count, scraped_at,
        source_id,
        pricing_sources!inner(slug, name)
      `, { count: 'exact' });

    if (category) query = query.eq('category', category);
    if (source) query = query.eq('pricing_sources.slug', source);
    if (inStock === 'true') query = query.eq('in_stock', true);
    if (q) {
      // imatch = PostgreSQL ~* (case-insensitive regex, partial match anywhere in string)
      // Expand each word to match accented and unaccented Hungarian vowels simultaneously:
      //   user types "kazan"  → pattern k[aá]z[aá]n → matches "kazán" in DB ✓
      //   user types "kazán"  → same pattern          → also matches ✓
      //   user types "vizmeleg" → v[ií]zm[eé]l[eé]g  → matches "vízmelegítő" ✓
      const words = q.trim().split(/\s+/).filter(w => w.length >= 2);
      for (const word of words) {
        const p = word
          .replace(/[.+*?^${}()|[\]\\]/g, '\\$&') // escape regex special chars
          .replace(/[aá]/gi, '[aá]')
          .replace(/[eé]/gi, '[eé]')
          .replace(/[ií]/gi, '[ií]')
          .replace(/[oóöő]/gi, '[oóöő]')
          .replace(/[uúüű]/gi, '[uúüű]');
        query = query.filter('name', 'imatch', p);
      }
    }

    query = query
      .order('scraped_at', { ascending: false })
      .range(offset, offset + limit - 1);

    const { data, count, error } = await query;
    if (error) throw new Error(error.message);

    return Response.json({
      products: data || [],
      total: count || 0,
      page,
      limit,
      pages: Math.ceil((count || 0) / limit),
    });
  } catch (err) {
    console.error('[pricing/products]', err);
    return Response.json({ error: err.message }, { status: 500 });
  }
}
