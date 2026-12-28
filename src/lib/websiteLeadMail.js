import { wrapEmail } from '@/lib/emailTemplates';
import { C } from '@/lib/emailTemplatesI18n';
import { escapeHtml } from '@/lib/escapeHtml';
import { isEmail } from '@/lib/isEmail';

const TEXT = {
  hu: { subject: 'Új megkeresés a weboldaladról', intro: 'Valaki üzenetet küldött a weboldaladon keresztül.', name: 'Név', email: 'E-mail', phone: 'Telefon', message: 'Üzenet' },
  de: { subject: 'Neue Anfrage über deine Website', intro: 'Jemand hat dir über deine Website geschrieben.', name: 'Name', email: 'E-Mail', phone: 'Telefon', message: 'Nachricht' },
  en: { subject: 'New enquiry from your website', intro: 'Someone sent you a message through your website.', name: 'Name', email: 'Email', phone: 'Phone', message: 'Message' },
};

// The owner's mail for a website enquiry. Every visitor value is escaped; reply goes to the visitor.
export function websiteLeadMail(lead, locale = 'hu') {
  const t = TEXT[locale] || TEXT.hu;
  const rows = ['name', 'email', 'phone', 'message'].filter(k => lead[k]).map(k =>
    `<p style="margin:0 0 12px;font-size:15px;color:${C.ink};line-height:1.6;"><strong>${t[k]}:</strong><br>${escapeHtml(lead[k]).replace(/\n/g, '<br>')}</p>`).join('');
  return {
    subject: `${t.subject}: ${String(lead.name).replace(/[\r\n]+/g, ' ')}`,
    html: wrapEmail(`<p style="margin:0 0 20px;font-size:15px;color:${C.inkMid};">${t.intro}</p>${rows}`, t.intro, locale),
    ...(lead.email && isEmail(lead.email) ? { replyTo: lead.email } : {}),
  };
}
