import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

// Project cards that were renamed, closed or given a client. Other jobs carry nothing of their own and are not listed.
// Members of a collective see the client's name and email, but only the client's owner may change them.
export async function GET() {
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const admin = createAdminClient();
  const { data: memberships } = await admin.from('collective_members')
    .select('collective_id').eq('user_id', user.id).eq('status', 'active');
  const ids = (memberships || []).map(m => m.collective_id);

  // Newest columns first: without migration 219 or 217 the names must still arrive
  const COLUMNS = [
    ['id, title, closed_at, client_id, client_locked_at, client:clients(id, name, email, owner_id)', 'title.not.is.null,closed_at.not.is.null,client_id.not.is.null'],
    ['id, title, closed_at', 'title.not.is.null,closed_at.not.is.null'],
    ['id, title', 'title.not.is.null'],
  ];
  const listed = async ([columns, filter]) => {
    const query = () => admin.from('jobs').select(columns).is('deleted_at', null).or(filter);
    const [personal, shared] = await Promise.all([
      query().eq('owner_id', user.id).is('collective_id', null),
      ids.length ? query().in('collective_id', ids) : { data: [] },
    ]);
    return { jobs: [...(personal.data || []), ...(shared.data || [])], error: personal.error || shared.error };
  };

  let result;
  for (const variant of COLUMNS) {
    result = await listed(variant);
    if (!result.error) break;
  }
  return Response.json({ jobs: result.jobs });
}
