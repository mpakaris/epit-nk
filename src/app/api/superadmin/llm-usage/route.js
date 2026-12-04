import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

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
  const source    = searchParams.get('source') || '';       // 'web' | 'whatsapp' | ''
  const provider  = searchParams.get('provider') || '';
  const callType  = searchParams.get('callType') || '';
  const userId    = searchParams.get('userId') || '';
  const from      = searchParams.get('from') || '';
  const to        = searchParams.get('to') || '';

  let query = admin
    .from('wa_ai_usage')
    .select('*, profile:profiles(display_name, email)', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (source)   query = query.eq('source', source);
  if (provider) query = query.eq('provider', provider);
  if (callType) query = query.ilike('call_type', `%${callType}%`);
  if (userId)   query = query.eq('user_id', userId);
  if (from)     query = query.gte('created_at', from);
  if (to)       query = query.lte('created_at', to);

  const { data: rows, count, error } = await query;
  if (error) return Response.json({ error: error.message }, { status: 500 });

  // Totals for the current filter (without pagination)
  let totalsQuery = admin
    .from('wa_ai_usage')
    .select('cost_usd_micro, tokens_total', { count: 'exact' });

  if (source)   totalsQuery = totalsQuery.eq('source', source);
  if (provider) totalsQuery = totalsQuery.eq('provider', provider);
  if (callType) totalsQuery = totalsQuery.ilike('call_type', `%${callType}%`);
  if (userId)   totalsQuery = totalsQuery.eq('user_id', userId);
  if (from)     totalsQuery = totalsQuery.gte('created_at', from);
  if (to)       totalsQuery = totalsQuery.lte('created_at', to);

  const { data: totalsRows } = await totalsQuery;
  const totalCostMicro  = (totalsRows || []).reduce((s, r) => s + (r.cost_usd_micro || 0), 0);
  const totalTokens     = (totalsRows || []).reduce((s, r) => s + (r.tokens_total  || 0), 0);

  return Response.json({ rows: rows || [], total: count || 0, totalCostMicro, totalTokens });
}
