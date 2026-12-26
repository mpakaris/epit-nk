import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { detachedClient } from '@/lib/impersonationSession';
import { logAudit } from '@/lib/audit';
import {
  MARKER_COOKIE, LABEL_COOKIE, STASH_COOKIE, BASE_PATH, VIEW_MINUTES, cookieOptions, isViewOnly,
} from '@/lib/impersonation';

const fail = (status, error) => Response.json({ error }, { status });

// POST { userId } - superadmin only: swaps the browser's session for a view-only one of that user.
export async function POST(request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail(401, 'Unauthenticated');

  const admin = createAdminClient();
  const { data: caller } = await admin.from('profiles').select('role, display_name').eq('id', user.id).single();
  if (caller?.role !== 'superadmin') return fail(403, 'Forbidden');
  if (isViewOnly(request)) return fail(409, 'Already viewing as a user. Exit first.');

  const { userId } = await request.json().catch(() => ({}));
  if (!userId) return fail(400, 'userId is required');

  const { data: target } = await admin.from('profiles')
    .select('id, role, display_name, email, deleted_at, active_collective_id').eq('id', userId).maybeSingle();
  if (!target) return fail(404, 'User not found');

  const audit = (action, details) => logAudit({
    userId: user.id, userName: caller.display_name || user.email, action,
    targetType: 'user', targetId: target.id, targetName: target.display_name || target.email, details,
  });
  const refuse = async (status, error) => { await audit('View as user refused', { reason: error }); return fail(status, error); };

  if (target.role === 'superadmin') return refuse(403, 'A superadmin cannot be viewed.');
  if (target.deleted_at) return refuse(403, 'This account is deleted.');

  // The sign-in address, never the one on the profile
  const { data: auth } = await admin.auth.admin.getUserById(target.id);
  const account = auth?.user;
  if (!account?.email) return refuse(409, 'This user has no sign-in account. Repair it first.');
  // Signing in by link would confirm the address
  if (!account.email_confirmed_at) return refuse(409, 'This user has not confirmed their email address.');
  if (account.banned_until && new Date(account.banned_until) > new Date()) return refuse(403, 'This account is banned.');

  const { data: { session: own } } = await supabase.auth.getSession();
  if (!own?.refresh_token) return fail(401, 'Unauthenticated');

  // generateLink sends no email
  const { data: link, error: linkError } = await admin.auth.admin.generateLink({ type: 'magiclink', email: account.email });
  if (linkError) return refuse(502, 'Could not sign in as this user.');
  const { data: minted, error: verifyError } = await detachedClient().auth
    .verifyOtp({ token_hash: link.properties.hashed_token, type: 'email' });
  if (verifyError || minted?.session?.user?.id !== target.id) return refuse(502, 'Could not sign in as this user.');

  // Written before the session changes: without these there is no way back.
  const jar = await cookies();
  const exp = Date.now() + VIEW_MINUTES * 60_000;
  const name = target.display_name || account.email;
  jar.set(STASH_COOKIE, own.refresh_token, cookieOptions({ path: BASE_PATH, sameSite: 'strict' }));
  jar.set(MARKER_COOKIE, JSON.stringify({ t: target.id, c: target.active_collective_id, exp }), cookieOptions());
  jar.set(LABEL_COOKIE, JSON.stringify({ name, exp }), cookieOptions({ httpOnly: false }));

  const { error: sessionError } = await supabase.auth.setSession(minted.session);
  if (sessionError) {
    for (const cookie of [MARKER_COOKIE, LABEL_COOKIE]) jar.set(cookie, '', cookieOptions({ maxAge: 0 }));
    jar.set(STASH_COOKIE, '', cookieOptions({ path: BASE_PATH, maxAge: 0 }));
    return refuse(502, 'Could not sign in as this user.');
  }

  await audit('View as user started', { minutes: VIEW_MINUTES });
  return Response.json({ ok: true });
}
