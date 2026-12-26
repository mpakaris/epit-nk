import { requireSuperadmin } from '@/lib/superadminGuard';
import { fetchAll } from '@/lib/superadminData';

// GET - client email addresses, for the client portal tool.
export async function GET() {
  const { response, admin } = await requireSuperadmin();
  if (response) return response;
  try {
    const clients = await fetchAll(() => admin.from('clients').select('id, name, email, owner_id')
      .is('deleted_at', null).not('email', 'is', null).order('name'));
    return Response.json({ clients });
  } catch (err) {
    console.error('superadmin/portals:', err.message);
    return Response.json({ error: 'Could not load the clients.' }, { status: 500 });
  }
}
