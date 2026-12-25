import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

// Names of renamed project cards. Unrenamed jobs have no title and are not listed.
export async function GET() {
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const admin = createAdminClient();
  const { data: memberships } = await admin.from('collective_members')
    .select('collective_id').eq('user_id', user.id).eq('status', 'active');
  const ids = (memberships || []).map(m => m.collective_id);

  const titled = () => admin.from('jobs').select('id, title').not('title', 'is', null).is('deleted_at', null);
  const [personal, shared] = await Promise.all([
    titled().eq('owner_id', user.id).is('collective_id', null),
    ids.length ? titled().in('collective_id', ids) : { data: [] },
  ]);
  return Response.json({ jobs: [...(personal.data || []), ...(shared.data || [])] });
}
