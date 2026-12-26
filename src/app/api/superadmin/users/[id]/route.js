import { requireSuperadmin } from '@/lib/superadminGuard';
import { loadUser } from '@/lib/superadminUser';

export async function GET(_request, { params }) {
  const { response, admin } = await requireSuperadmin();
  if (response) return response;
  const { id } = await params;
  try {
    const user = await loadUser(admin, id);
    return user ? Response.json(user) : Response.json({ error: 'User not found' }, { status: 404 });
  } catch (err) {
    console.error('superadmin/users/[id]:', err.message);
    return Response.json({ error: 'Could not load this user.' }, { status: 500 });
  }
}
