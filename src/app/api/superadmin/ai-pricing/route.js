import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

async function requireSuperAdmin() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { err: 'Unauthenticated', status: 401 };
  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles').select('id, role').eq('id', user.id).single();
  if (profile?.role !== 'superadmin') return { err: 'Forbidden', status: 403 };
  return { user, admin, profile };
}

export async function GET(request) {
  const ctx = await requireSuperAdmin();
  if (ctx.err) return Response.json({ error: ctx.err }, { status: ctx.status });

  const { searchParams } = new URL(request.url);
  const rateId = searchParams.get('rateId');

  // History mode — return change log for one rate
  if (rateId) {
    const { data: history, error } = await ctx.admin
      .from('wa_ai_rate_history')
      .select('*, changed_by_profile:profiles(display_name, email)')
      .eq('rate_id', rateId)
      .order('changed_at', { ascending: false });

    if (error) return Response.json({ error: error.message }, { status: 500 });
    return Response.json({ history: history || [] });
  }

  const { data: rates, error } = await ctx.admin
    .from('wa_ai_rates')
    .select('*')
    .order('provider')
    .order('model')
    .order('metric');

  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ rates: rates || [] });
}

export async function PATCH(request) {
  const ctx = await requireSuperAdmin();
  if (ctx.err) return Response.json({ error: ctx.err }, { status: ctx.status });

  const { id, cost_usd, notes } = await request.json();
  if (!id) return Response.json({ error: 'id required' }, { status: 400 });

  const cost = Number(cost_usd);
  if (!isFinite(cost) || cost < 0) return Response.json({ error: 'Invalid cost value' }, { status: 400 });

  // Fetch current value before overwriting so we can log history
  const { data: current } = await ctx.admin
    .from('wa_ai_rates').select('provider, model, metric, cost_usd').eq('id', id).single();

  const { data, error } = await ctx.admin
    .from('wa_ai_rates')
    .update({ cost_usd: cost, notes: notes || null, updated_at: new Date().toISOString(), updated_by: ctx.user.id })
    .eq('id', id)
    .select()
    .single();

  if (error) return Response.json({ error: error.message }, { status: 500 });

  // Log to history (fire-and-forget)
  if (current) {
    ctx.admin.from('wa_ai_rate_history').insert({
      rate_id:         id,
      provider:        current.provider,
      model:           current.model,
      metric:          current.metric,
      cost_usd_before: current.cost_usd,
      cost_usd_after:  cost,
      changed_by:      ctx.user.id,
    }).then(({ error: hErr }) => {
      if (hErr) console.error('[ai-pricing] history insert error:', hErr.message);
    });
  }

  return Response.json({ rate: data });
}
