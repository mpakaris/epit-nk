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

    const { data, error } = await admin
      .from('pricing_scrape_runs')
      .select('*, pricing_sources(slug, name)')
      .order('started_at', { ascending: false })
      .limit(20);

    if (error) throw new Error(error.message);
    return Response.json({ runs: data || [] });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
