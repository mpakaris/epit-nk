import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail } from '@/lib/email';
import { wrapEmail, buildOtpEmailHtml } from '@/lib/emailTemplates';
import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { getClientIp } from '@/lib/rateLimit';
import { portalEmail, issueCode } from '@/lib/portalOtp';
import { logAudit } from '@/lib/audit';

export async function POST(request) {
  const { allowed } = await globalRateLimit(`portal-otp-req:${getClientIp(request)}`, { limit: 5, windowSec: 900 });
  if (!allowed) return Response.json({ error: 'Túl sok kérés. Kérjük, próbálkozzon 15 perc múlva.' }, { status: 429 });

  const body  = await request.json().catch(() => ({}));
  const email = portalEmail(body?.email);
  const lang  = ['hu', 'de', 'en'].includes(body?.lang) ? body.lang : 'hu';
  if (!email) return Response.json({ error: 'Érvénytelen e-mail cím.' }, { status: 400 });

  let code;
  try {
    code = await issueCode(createAdminClient(), email);
  } catch (err) {
    console.error('[portal/otp/request]', err.message);
    return Response.json({ error: 'Hiba történt. Kérjük, próbálkozzon újra.' }, { status: 500 });
  }
  if (!code) return Response.json({ error: 'Túl sok kérés. Kérjük, próbálkozzon egy óra múlva.' }, { status: 429 });

  const SUBJECTS = {
    hu: `${code} – az Ön belépési kódja`,
    de: `${code} – Ihr Anmeldecode`,
    en: `${code} – your login code`,
  };

  const html = wrapEmail(buildOtpEmailHtml(code, lang), SUBJECTS[lang], lang);
  try {
    // The code must not reach the operator's copy or the mail log.
    await sendEmail({ to: email, subject: SUBJECTS[lang], html, noBcc: true, skipLog: true });
  } catch (err) {
    console.error('[portal/otp/request] mail failed:', err.message);
    logAudit({ userName: email, action: 'Portal code not sent', targetType: 'portal', request, details: { error: err.message } });
    return Response.json({ error: 'Az e-mailt nem sikerült elküldeni. Kérjük, próbálkozzon újra.' }, { status: 500 });
  }

  logAudit({ userName: email, action: 'Portal code sent', targetType: 'portal', request });
  return Response.json({ ok: true });
}
