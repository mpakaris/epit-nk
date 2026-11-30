import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { enrichProducts } from '@/lib/pricing/enrich';

export async function POST(request) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authErr } = await supabase.auth.getUser();
    if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

    const admin = createAdminClient();
    const { data: profile } = await admin.from('profiles').select('role').eq('id', user.id).single();
    if (profile?.role !== 'superadmin') return Response.json({ error: 'Superadmin only' }, { status: 403 });

    const { source, limit = 10 } = await request.json().catch(() => ({}));

    const result = await enrichProducts({ sourceSlug: source, limit });
    return Response.json({ ok: true, ...result });
  } catch (err) {
    console.error('[pricing/enrich]', err);
    return Response.json({ error: err.message }, { status: 500 });
  }
}
