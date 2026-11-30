/**
 * Debug probe: fetch a URL via Firecrawl and return metadata, links, markdown sample.
 * Superadmin only.
 */

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { fcScrape } from '@/lib/pricing/firecrawl';

export async function POST(request) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authErr } = await supabase.auth.getUser();
    if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

    const admin = createAdminClient();
    const { data: profile } = await admin.from('profiles').select('role').eq('id', user.id).single();
    if (profile?.role !== 'superadmin') return Response.json({ error: 'Superadmin only' }, { status: 403 });

    const { url } = await request.json();
    if (!url) return Response.json({ error: 'url required' }, { status: 400 });

    const data = await fcScrape(url, { formats: ['markdown', 'html', 'links', 'metadata'] });

    const links = data.links ?? [];
    const internalLinks = links.filter(l => {
      try { return new URL(l).hostname === new URL(url).hostname; } catch { return false; }
    });
    const externalLinks = links.filter(l => !internalLinks.includes(l));

    // Classify internal links
    const categoryLike = internalLinks.filter(l => /-c\d{3,}/.test(l));
    const productLike = internalLinks.filter(l => {
      const p = new URL(l).pathname;
      return p.length > 10 && p.includes('-') && !/-c\d{3,}/.test(l);
    });

    // Price patterns in markdown
    const pricePatterns = [...(data.markdown ?? '').matchAll(/\d[\d\s]{0,8}\s*Ft[^0-9]/g)]
      .map(m => m[0].trim())
      .slice(0, 15);

    // Check how many product anchors have a matching img src/data-src in the HTML
    const html = data.html ?? '';
    const imgInHtml = [...html.matchAll(/<img[^>]+(?:data-src|src)=["']([^"']{10,})["'][^>]*>/gi)]
      .map(m => m[1])
      .filter(s => !s.includes('.svg') && !s.startsWith('data:'))
      .slice(0, 10);

    return Response.json({
      url,
      markdownLength: (data.markdown ?? '').length,
      htmlLength: html.length,
      markdownSample: (data.markdown ?? '').slice(0, 4000),
      htmlSample: html.slice(0, 2000),
      imageSrcSample: imgInHtml,
      metadata: data.metadata ?? {},
      linkStats: {
        total: links.length,
        internal: internalLinks.length,
        external: externalLinks.length,
        categoryLike: categoryLike.length,
        productLike: productLike.length,
      },
      productLikeSample: productLike.slice(0, 25),
      categoryLikeSample: categoryLike.slice(0, 10),
      pricePatterns,
    });
  } catch (err) {
    console.error('[pricing/probe]', err);
    return Response.json({ error: err.message }, { status: 500 });
  }
}
