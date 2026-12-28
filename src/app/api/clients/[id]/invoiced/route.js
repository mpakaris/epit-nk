import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { clientInvoiced } from '@/lib/clientInvoiced';

// GET /api/clients/[id]/invoiced — billed total for the user's own client, in the active workspace
export async function GET(request, { params }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const admin = createAdminClient();
  const { data: client } = await admin.from('clients').select('id')
    .eq('id', id).eq('owner_id', user.id).is('deleted_at', null).maybeSingle();
  if (!client) return Response.json({ error: 'Az ügyfél nem található.' }, { status: 404 });

  const { data: profile } = await admin.from('profiles').select('active_collective_id').eq('id', user.id).single();
  const { total, error } = await clientInvoiced(admin, { clientId: id, userId: user.id, collectiveId: profile?.active_collective_id ?? null });
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ total });
}
