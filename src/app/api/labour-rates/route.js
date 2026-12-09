import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const admin = createAdminClient();
  const { data, error } = await admin
    .from('labour_rates')
    .select('id, trade, description, keywords, unit, rate_huf, sort_order')
    .eq('is_active', true)
    .order('sort_order');

  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ rates: data || [] });
}

export async function PUT(request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles').select('role').eq('id', user.id).single();
  if (profile?.role !== 'superadmin') return Response.json({ error: 'Forbidden' }, { status: 403 });

  const body = await request.json();
  const { id, rate_huf, is_active, description, keywords } = body;
  if (!id) return Response.json({ error: 'id required' }, { status: 400 });

  const update = {};
  if (rate_huf   != null) update.rate_huf   = Number(rate_huf);
  if (is_active  != null) update.is_active  = Boolean(is_active);
  if (description)        update.description = description.trim();
  if (keywords)           update.keywords   = keywords;
  update.updated_at = new Date().toISOString();

  const { data, error } = await admin.from('labour_rates').update(update).eq('id', id).select().single();
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ rate: data });
}
