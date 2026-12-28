import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { fetchAll } from '@/lib/superadminData';

const PAGE_SIZE = 50;

export async function GET(request) {
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles').select('role').eq('id', user.id).single();
  if (profile?.role !== 'superadmin') return Response.json({ error: 'Forbidden' }, { status: 403 });

  const { searchParams } = new URL(request.url);
  const offset    = parseInt(searchParams.get('offset') || '0');
  const limit     = Math.min(parseInt(searchParams.get('limit') || PAGE_SIZE), 200);
  const source    = searchParams.get('source') || '';
  const provider  = searchParams.get('provider') || '';
  const callType  = searchParams.get('callType') || '';
  const userId    = searchParams.get('userId') || '';
  const from      = searchParams.get('from') || '';
  const to        = searchParams.get('to') || '';

  function applyFilters(q) {
    if (source)   q = q.eq('source', source);
    if (provider) q = q.eq('provider', provider);
    if (callType) q = q.ilike('call_type', `%${callType}%`);
    if (userId)   q = q.eq('user_id', userId);
    if (from)     q = q.gte('created_at', from);
    if (to)       q = q.lte('created_at', to);
    return q;
  }

  // ── Paginated rows ──────────────────────────────────────────────────────────
  const { data: rows, count, error } = await applyFilters(
    admin
      .from('wa_ai_usage')
      .select('*, profile:profiles(display_name, email)', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1)
  );
  if (error) return Response.json({ error: error.message }, { status: 500 });

  // ── Aggregate totals (all matching rows, no pagination) ─────────────────────
  // Read in pages: a plain query stops at 1000 rows
  const aggRows = await fetchAll(() => applyFilters(
    admin.from('wa_ai_usage').select('user_id, cost_usd_micro, tokens_total').order('created_at')
  ));

  const totalCostMicro = (aggRows || []).reduce((s, r) => s + (r.cost_usd_micro || 0), 0);
  const totalTokens    = (aggRows || []).reduce((s, r) => s + (r.tokens_total  || 0), 0);

  // ── Per-user breakdown ──────────────────────────────────────────────────────
  const byUserMap = {};
  for (const r of (aggRows || [])) {
    const uid = r.user_id || '__anon__';
    if (!byUserMap[uid]) byUserMap[uid] = { user_id: r.user_id, calls: 0, cost: 0, tokens: 0 };
    byUserMap[uid].calls  += 1;
    byUserMap[uid].cost   += r.cost_usd_micro || 0;
    byUserMap[uid].tokens += r.tokens_total   || 0;
  }

  // Fetch profile info for all unique user_ids
  const realIds = Object.keys(byUserMap).filter(id => id !== '__anon__');
  let profileMap = {};
  if (realIds.length) {
    const { data: profiles } = await admin
      .from('profiles')
      .select('id, display_name, email')
      .in('id', realIds);
    for (const p of (profiles || [])) profileMap[p.id] = p;
  }

  const byUser = Object.values(byUserMap)
    .map(u => ({
      ...u,
      display_name: u.user_id ? (profileMap[u.user_id]?.display_name || null) : null,
      email:        u.user_id ? (profileMap[u.user_id]?.email        || null) : null,
    }))
    .sort((a, b) => b.cost - a.cost);

  return Response.json({ rows: rows || [], total: count || 0, totalCostMicro, totalTokens, byUser });
}
