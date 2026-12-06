import { createClient }      from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

export async function GET(request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles').select('role').eq('id', user.id).single();
  if (profile?.role !== 'superadmin') return Response.json({ error: 'Forbidden' }, { status: 403 });

  const { searchParams } = new URL(request.url);
  const page     = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
  const limit    = 50;
  const offset   = (page - 1) * limit;
  const template = searchParams.get('template') || '';
  const status   = searchParams.get('status')   || '';
  const search   = searchParams.get('search')   || '';

  let q = admin
    .from('email_logs')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (template) q = q.eq('template_key', template);
  if (status)   q = q.eq('status', status);
  if (search)   q = q.ilike('to_email', `%${search}%`);

  const { data, count, error } = await q;
  if (error) return Response.json({ error: error.message }, { status: 500 });

  return Response.json({ logs: data, total: count, page, limit });
}
