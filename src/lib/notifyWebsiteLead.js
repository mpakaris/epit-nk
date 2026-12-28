import { sendEmail } from '@/lib/email';
import { logAudit } from '@/lib/audit';
import { websiteLeadMail } from '@/lib/websiteLeadMail';

// The lead is already stored, so a failed mail is logged and never shown to the visitor.
export async function notifyWebsiteLead(admin, ownerId, lead) {
  try {
    const [{ data: profile }, { data: auth }] = await Promise.all([
      admin.from('profiles').select('locale').eq('id', ownerId).maybeSingle(),
      admin.auth.admin.getUserById(ownerId),
    ]);
    if (!auth?.user?.email) throw new Error('owner has no email');
    await sendEmail({ to: auth.user.email, ...websiteLeadMail(lead, profile?.locale), userId: ownerId, templateKey: 'website_lead', locale: profile?.locale || 'hu' });
  } catch (err) {
    logAudit({ entityId: ownerId, userId: ownerId, userName: 'system', action: 'Website lead mail failed', targetType: 'website_lead', details: { error: err.message } });
  }
}
