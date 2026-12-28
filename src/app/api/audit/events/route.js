import { logAudit } from '@/lib/audit';
import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { getClientIp } from '@/lib/rateLimit';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

// A failed login has no session; a login or logout must come with one
const SESSION_ACTIONS = new Set(['Login success', 'Logout']);

// Anyone can call this, so who and where come from the session, never from the body
const cut = (value) => (typeof value === 'string' && value ? value.slice(0, 200) : null);

export async function POST(request) {
  const { allowed } = await globalRateLimit(`audit:${getClientIp(request)}`, { limit: 30, windowSec: 3600 });
  if (!allowed) return Response.json({ error: 'Too many requests' }, { status: 429 });

  let body;
  try { body = await request.json(); } catch { return Response.json({ error: 'Invalid body' }, { status: 400 }); }

  const { action, userName, details } = body || {};
  if (action !== 'Login failed' && !SESSION_ACTIONS.has(action)) {
    return Response.json({ error: 'Action not allowed' }, { status: 400 });
  }

  // For a failed login the typed address is only a claim, so no account is attached
  let identity = { entityId: null, userId: null, userName: cut(userName) || '' };
  if (SESSION_ACTIONS.has(action)) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });
    const { data: profile } = await createAdminClient().from('profiles').select('display_name, active_collective_id').eq('id', user.id).maybeSingle();
    identity = { entityId: profile?.active_collective_id || user.id, userId: user.id, userName: profile?.display_name || user.email };
  }
  const reason = cut(details?.reason);

  await logAudit({ ...identity, action, details: reason ? { reason } : null });

  return Response.json({ ok: true });
}
