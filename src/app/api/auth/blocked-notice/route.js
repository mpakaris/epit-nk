import { after } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail } from '@/lib/email';
import { getEmailContent, wrapEmail } from '@/lib/emailTemplates';
import { deletedAccountId } from '@/lib/deletedAccounts';
import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { getClientIp } from '@/lib/rateLimit';
import { logAudit } from '@/lib/audit';

// Called after a sign-up that Supabase silently ignored. The answer is the same for every address;
// only the owner of a deleted account's mailbox learns why nothing else arrived.
export async function POST(request) {
  const { allowed } = await globalRateLimit(`blocked-notice:${getClientIp(request)}`, { limit: 5, windowSec: 3600 });
  if (!allowed) return Response.json({ ok: true });

  const { email, locale } = await request.json().catch(() => ({}));
  if (typeof email !== 'string' || !email.includes('@') || email.length > 320) return Response.json({ ok: true });
  const address = email.trim().toLowerCase();

  // After the response, so that its timing tells nothing
  after(async () => {
    try {
      const id = await deletedAccountId(createAdminClient(), address);
      if (!id) return;
      const once = await globalRateLimit(`blocked-notice-to:${address}`, { limit: 1, windowSec: 86400 });
      if (!once.allowed) return;
      const mail = getEmailContent('account_blocked', locale, {});
      await sendEmail({ to: address, subject: mail.subject, html: wrapEmail(mail.bodyHtml, mail.subject, locale), templateKey: 'account_blocked', locale, noBcc: true });
      await logAudit({ userId: id, userName: 'Törölt felhasználó', action: 'Sign-up with a deleted account\'s address', targetType: 'account', targetId: id });
    } catch (err) {
      console.error('[blocked-notice]', err.message);
    }
  });
  return Response.json({ ok: true });
}
