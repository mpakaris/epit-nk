import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { detachedClient } from '@/lib/impersonationSession';
import { logAudit } from '@/lib/audit';
import {
  MARKER_COOKIE, LABEL_COOKIE, STASH_COOKIE, BASE_PATH, cookieOptions, readMarker,
} from '@/lib/impersonation';

/** The superadmin's session from the stashed token, or null. */
async function restore(admin, token) {
  if (!token) return null;
  const { data, error } = await detachedClient().auth.refreshSession({ refresh_token: token });
  if (error || !data?.session) return null;
  const { data: profile } = await admin.from('profiles').select('role, display_name').eq('id', data.session.user.id).single();
  return profile?.role === 'superadmin' ? { session: data.session, profile } : null;
}

// POST (plain form) - ends the view. It must never dead-end: worst case is the login page.
export async function POST(request) {
  // A cross-site post must not be able to lift view-only
  if (request.headers.get('sec-fetch-site') === 'cross-site') return new Response('Forbidden', { status: 403 });
  const to = (path) => new Response(null, { status: 303, headers: { Location: path } });

  const jar = await cookies();
  const marker = readMarker(jar.get(MARKER_COOKIE)?.value);
  const token = jar.get(STASH_COOKIE)?.value;
  const clear = () => {
    for (const name of [MARKER_COOKIE, LABEL_COOKIE]) jar.set(name, '', cookieOptions({ maxAge: 0 }));
    jar.set(STASH_COOKIE, '', cookieOptions({ path: BASE_PATH, maxAge: 0 }));
  };
  if (!marker && !token) return to('/');

  const supabase = await createClient();
  const admin = createAdminClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (user) {
    const { data: current } = await admin.from('profiles').select('role').eq('id', user.id).single();
    // Already signed in as the superadmin again: only the leftovers need to go
    if (current?.role === 'superadmin') { clear(); return to('/superadmin'); }
  }

  const own = await restore(admin, token);
  // 'local' ends this session only, never the user's own devices
  if (user) await supabase.auth.signOut({ scope: 'local' });
  if (!own) { clear(); return to('/login'); }

  await supabase.auth.setSession(own.session);
  // Put back the workspace the user had chosen
  if (marker?.t && marker.c !== undefined) {
    const { error } = await admin.from('profiles').update({ active_collective_id: marker.c }).eq('id', marker.t);
    if (error) console.error('[impersonation] could not restore the workspace:', error.message);
  }
  clear();
  await logAudit({
    userId: own.session.user.id, userName: own.profile.display_name || '',
    action: 'View as user ended', targetType: 'user', targetId: marker?.t || null,
  });
  return to('/superadmin');
}
