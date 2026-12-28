import { createAdminClient } from '@/lib/supabase/admin';
import { buildSessionCookie } from '@/lib/portalSession';
import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { getClientIp } from '@/lib/rateLimit';
import { portalEmail, redeemCode } from '@/lib/portalOtp';
import { logAudit } from '@/lib/audit';

export async function POST(request) {
  const { allowed } = await globalRateLimit(`portal-otp-verify:${getClientIp(request)}`, { limit: 10, windowSec: 900 });
  if (!allowed) return Response.json({ error: 'Túl sok kérés.' }, { status: 429 });

  const body  = await request.json().catch(() => ({}));
  const email = portalEmail(body?.email);
  const code  = typeof body?.code === 'string' ? body.code.trim() : '';
  if (!email || !/^\d{6}$/.test(code)) return Response.json({ error: 'Érvénytelen vagy lejárt kód.' }, { status: 401 });

  let outcome;
  try {
    outcome = await redeemCode(createAdminClient(), email, code);
  } catch (err) {
    console.error('[portal/otp/verify]', err.message);
    return Response.json({ error: 'Hiba történt. Kérjük, próbálkozzon újra.' }, { status: 500 });
  }

  if (outcome === 'locked') {
    logAudit({ userName: email, action: 'Portal login locked', targetType: 'portal', request });
    return Response.json({ error: 'Túl sok kérés. Kérjük, próbálkozzon 15 perc múlva.' }, { status: 429 });
  }
  if (outcome !== 'ok') return Response.json({ error: 'Érvénytelen vagy lejárt kód.' }, { status: 401 });

  logAudit({ userName: email, action: 'Portal login', targetType: 'portal', request });
  return new Response(JSON.stringify({ ok: true, email }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Set-Cookie': buildSessionCookie(email),
    },
  });
}
