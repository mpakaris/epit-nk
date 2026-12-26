import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

/** The signed-in caller with the role read from the database, or null. */
export async function currentCaller() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const admin = createAdminClient();
  const { data } = await admin.from('profiles').select('role, display_name').eq('id', user.id).single();
  return { admin, user, role: data?.role, name: data?.display_name || user.email };
}

/** For API routes: `const { response, admin } = await requireSuperadmin(); if (response) return response;` */
export async function requireSuperadmin() {
  const caller = await currentCaller();
  if (!caller) return { response: Response.json({ error: 'Unauthenticated' }, { status: 401 }) };
  if (caller.role !== 'superadmin') return { response: Response.json({ error: 'Forbidden' }, { status: 403 }) };
  return caller;
}
