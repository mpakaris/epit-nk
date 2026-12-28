import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { runScrapeJob } from '@/lib/pricing/runner';
import { embedNewProducts } from '@/lib/pricing/embed';
import { fcCallsUsed } from '@/lib/pricing/firecrawl';

export async function POST(request) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authErr } = await supabase.auth.getUser();
    if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

    const admin = createAdminClient();
    const { data: profile } = await admin
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single();

    if (profile?.role !== 'superadmin') {
      return Response.json({ error: 'Superadmin only' }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    // Category-page-only approach: 1 FC call per page, ~40 products/page, 7s between pages
    const { source, maxPages = 3, maxProducts = 120, dryRun = false, embed = false } = body;

    // Run synchronously for PoC (limited scope)
    const results = await runScrapeJob({ sourceSlug: source, maxPages, maxProducts, dryRun });

    // Optionally embed new products
    let embedResult = null;
    if (embed && !dryRun) {
      try {
        embedResult = await embedNewProducts({ limit: 100, userId: user.id });
      } catch (err) {
        embedResult = { error: err.message };
      }
    }

    return Response.json({ ok: true, results, embed: embedResult, firecrawl: fcCallsUsed() });
  } catch (err) {
    console.error('[pricing/scrape]', err);
    return Response.json({ error: err.message }, { status: 500 });
  }
}
