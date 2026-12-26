import { requireSuperadmin } from '@/lib/superadminGuard';
import { describeCalls } from '@/lib/superadminAiCalls';
import { monthStart } from '@/lib/superadminData';

const UUID = /^[0-9a-f-]{36}$/i;

// GET - this month's AI calls one by one, filtered by feature, model or user.
export async function GET(request) {
  const { response, admin } = await requireSuperadmin();
  if (response) return response;
  const params = new URL(request.url).searchParams;
  const limit = Math.min(Math.max(parseInt(params.get('limit'), 10) || 50, 1), 500);

  let query = admin.from('wa_ai_usage').select('*', { count: 'exact' }).gte('created_at', monthStart());
  if (params.get('type')) query = query.eq('call_type', params.get('type'));
  if (params.get('model')) query = query.eq('model', params.get('model'));
  const user = params.get('user');
  if (user) query = UUID.test(user) ? query.eq('user_id', user) : query.is('user_id', null);

  try {
    const { data, count, error } = await query.order('created_at', { ascending: false }).range(0, limit - 1);
    if (error) throw new Error(error.message);
    return Response.json({ calls: await describeCalls(admin, data), total: count || 0 });
  } catch (err) {
    console.error('superadmin/ai-calls:', err.message);
    return Response.json({ error: 'Could not load the calls.' }, { status: 500 });
  }
}
