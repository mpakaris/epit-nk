import { createAdminClient } from '@/lib/supabase/admin';

const FROM    = `OkosSzaki <${process.env.SMTP_FROM_EMAIL || 'noreply@okosszaki.hu'}>`;
const BCC     = 'okosszaki1@gmail.com';

/**
 * Send an email via Resend. Always BCCs okosszaki1@gmail.com.
 * Pass userId + templateKey + locale to log the send in email_logs.
 *
 * @param {object} opts
 * @param {string|string[]} opts.to
 * @param {string} opts.subject
 * @param {string} opts.html
 * @param {string} [opts.text]
 * @param {string} [opts.cc]
 * @param {string} [opts.replyTo]
 * @param {Array<{filename:string,content:string,contentType?:string}>} [opts.attachments]
 * @param {string} [opts.userId]      — profile id, for email_logs
 * @param {string} [opts.templateKey] — e.g. 'trial_expiry_7', for email_logs
 * @param {string} [opts.locale]      — e.g. 'hu', for email_logs
 * @param {object} [opts.metadata]    — extra JSONB for email_logs
 * @param {boolean} [opts.skipLog]   — set true to skip email_logs (e.g. test sends)
 */
export async function sendEmail({ to, cc, subject, html, text, replyTo, attachments, userId, templateKey, locale, metadata, skipLog, fromName, noBcc }) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new Error('RESEND_API_KEY env var is missing');

  const body = {
    // fromName: a contractor writing to their own client
    from:    fromName ? `${fromName.replace(/[<>",\r\n]/g, ' ').trim()} <${process.env.SMTP_FROM_EMAIL || 'noreply@okosszaki.hu'}>` : FROM,
    to:      Array.isArray(to) ? to : [to],
    ...(noBcc   ? {}                                     : { bcc: [BCC] }),
    subject,
    html,
    ...(cc      ? { cc: Array.isArray(cc) ? cc : [cc] } : {}),
    ...(text    ? { text }                               : {}),
    ...(replyTo ? { reply_to: replyTo }                  : {}),
    ...(attachments?.length ? {
      attachments: attachments.map(a => ({
        filename:     a.filename,
        content:      Buffer.isBuffer(a.content) ? a.content.toString('base64') : a.content,
        content_type: a.contentType,
      })),
    } : {}),
  };

  const res  = await fetch('https://api.resend.com/emails', {
    method:  'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body:    JSON.stringify(body),
  });

  const data = await res.json();
  if (!res.ok) {
    if (!skipLog) await logEmail({ userId, to: Array.isArray(to) ? to[0] : to, subject, templateKey, locale, metadata, status: 'failed', errorText: data.message || `Resend error ${res.status}` });
    throw new Error(data.message || `Resend error ${res.status}`);
  }

  if (!skipLog) await logEmail({ userId, to: Array.isArray(to) ? to[0] : to, subject, templateKey, locale, metadata, status: 'sent', resendId: data.id });
  return { messageId: data.id };
}

async function logEmail({ userId, to, subject, templateKey, locale, metadata, status, errorText, resendId }) {
  try {
    const admin = createAdminClient();
    await admin.from('email_logs').insert({
      user_id:      userId  || null,
      to_email:     to,
      subject,
      template_key: templateKey || null,
      status,
      error_text:   errorText   || null,
      resend_id:    resendId    || null,
      locale:       locale      || null,
      metadata:     metadata    || null,
    });
  } catch {
    // Logging errors must never break email delivery
  }
}

export async function pingSmtp() {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return { ok: false, error: 'RESEND_API_KEY nincs beállítva' };
  const res = await fetch('https://api.resend.com/domains', {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    return { ok: false, error: data.message || `Resend API error ${res.status}` };
  }
  return { ok: true, provider: 'resend' };
}
