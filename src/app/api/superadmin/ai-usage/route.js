import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

export async function GET(request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles')
    .select('role').eq('id', user.id).single();
  if (profile?.role !== 'superadmin')
    return Response.json({ error: 'Forbidden' }, { status: 403 });

  const { searchParams } = new URL(request.url);
  const yearMonth = searchParams.get('month') || new Date().toISOString().slice(0, 7);

  const { data: rows } = await admin
    .from('ai_usage')
    .select('user_id, year_month, call_count, updated_at, profiles(display_name, email, subscription_tier)')
    .eq('year_month', yearMonth)
    .order('call_count', { ascending: false })
    .limit(100);

  return Response.json({ rows: rows || [], yearMonth });
}
