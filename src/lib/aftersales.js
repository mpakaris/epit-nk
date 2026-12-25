// The emails a contractor sends a client after the work, and the rules for their fields.
import { createHash, randomBytes } from 'crypto';

export const KINDS = ['review', 'inquiry', 'bonus'];
export const LOCALES = ['hu', 'de', 'en'];

export const newToken = () => randomBytes(24).toString('base64url');
export const hashToken = (token) => createHash('sha256').update(String(token)).digest('hex');

// Only Google's own review links: the email goes out under the platform's sending address
export function isGoogleUrl(value) {
  try {
    const { protocol, hostname } = new URL(value);
    return protocol === 'https:' && /(^|\.)(g\.page|goo\.gl|g\.co|google\.[a-z]{2,3}(\.[a-z]{2})?)$/.test(hostname);
  } catch { return false; }
}

const wholeBetween = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;

// Returns the cleaned fields, or { error } naming the bad one
export function cleanFields(body = {}) {
  const { kind } = body;
  if (!KINDS.includes(kind)) return { error: 'kind' };
  const fields = {
    kind,
    locale: LOCALES.includes(body.locale) ? body.locale : 'hu',
    message: String(body.message || '').trim().slice(0, 500),
  };
  if (kind === 'review') {
    fields.googleUrl = String(body.googleUrl || '').trim();
    if (fields.googleUrl && !isGoogleUrl(fields.googleUrl)) return { error: 'googleUrl' };
  }
  if (kind === 'bonus') {
    fields.percent = Number(body.percent);
    fields.days = Number(body.days);
    if (!wholeBetween(fields.percent, 1, 90)) return { error: 'percent' };
    if (!wholeBetween(fields.days, 1, 365)) return { error: 'days' };
  }
  return fields;
}

const escape = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const TEXT = {
  hu: {
    hello: n => `Kedves ${n}!`,
    review: { subject: f => `${f}: hogyan sikerült a munka?`, body: () => 'Köszönöm a megbízást. Sokat segítene, ha néhány mondatban megírná, hogyan volt elégedett.' },
    inquiry: { subject: f => `${f}: tervez újabb munkát?`, body: () => 'Remélem, minden rendben van az elkészült munkával. Ha a közeljövőben újabb munkát tervez, szívesen segítek: egyszerűen válaszoljon erre az e-mailre.' },
    bonus: { subject: (f, v) => `${f}: ${v.percent}% kedvezmény a következő munkára`, body: v => `Visszatérő ügyfélként ${v.percent}% kedvezményt adok a következő megrendelésére, ha ${v.until} dátumig megrendeli. Ehhez elég válaszolnia erre az e-mailre.` },
    google: 'Vélemény a Google-on', write: 'Vélemény írása',
    stop: f => `Ezt az e-mailt ${f} küldte az OkosSzaki rendszerén keresztül. Ha nem szeretne több ilyen üzenetet kapni, válaszoljon erre az e-mailre.`,
  },
  de: {
    hello: n => `Hallo ${n},`,
    review: { subject: f => `${f}: Wie zufrieden waren Sie?`, body: () => 'vielen Dank für Ihren Auftrag. Es würde mir sehr helfen, wenn Sie in ein paar Sätzen schreiben, wie zufrieden Sie waren.' },
    inquiry: { subject: f => `${f}: Planen Sie ein neues Vorhaben?`, body: () => 'ich hoffe, mit der ausgeführten Arbeit ist alles in Ordnung. Falls Sie demnächst wieder etwas planen, helfe ich gern: Antworten Sie einfach auf diese E-Mail.' },
    bonus: { subject: (f, v) => `${f}: ${v.percent}% Rabatt auf Ihren nächsten Auftrag`, body: v => `als Stammkunde erhalten Sie ${v.percent}% Rabatt auf Ihren nächsten Auftrag, wenn Sie ihn bis zum ${v.until} erteilen. Antworten Sie dazu einfach auf diese E-Mail.` },
    google: 'Auf Google bewerten', write: 'Bewertung schreiben',
    stop: f => `Diese E-Mail wurde von ${f} über OkosSzaki gesendet. Wenn Sie keine solchen Nachrichten mehr möchten, antworten Sie auf diese E-Mail.`,
  },
  en: {
    hello: n => `Dear ${n},`,
    review: { subject: f => `${f}: how did the work turn out?`, body: () => 'Thank you for your order. It would help me a lot if you wrote a few sentences about how satisfied you were.' },
    inquiry: { subject: f => `${f}: planning another project?`, body: () => 'I hope everything is fine with the finished work. If you are planning something else soon, I am happy to help: just reply to this email.' },
    bonus: { subject: (f, v) => `${f}: ${v.percent}% off your next job`, body: v => `As a returning client you get ${v.percent}% off your next order if you place it by ${v.until}. Just reply to this email.` },
    google: 'Review on Google', write: 'Write a review',
    stop: f => `This email was sent by ${f} through OkosSzaki. If you do not want messages like this, reply to this email.`,
  },
};

const button = (href, label) =>
  `<p style="margin:0 0 12px"><a href="${escape(href)}" style="display:block;padding:14px 20px;border-radius:22px;background:#1F2A3C;color:#fff;font-weight:700;text-align:center;text-decoration:none">${escape(label)}</a></p>`;

// Deliberately not wrapEmail(): that one says "automated, do not reply"
export function aftersalesEmail({ fields, from, clientName, reviewUrl, now = new Date() }) {
  const t = TEXT[fields.locale];
  const until = new Date(now.getTime() + (fields.days || 0) * 86400000)
    .toLocaleDateString({ hu: 'hu-HU', de: 'de-DE', en: 'en-GB' }[fields.locale], { year: 'numeric', month: 'long', day: 'numeric' });
  const values = { ...fields, until };
  const paragraph = (s) => `<p style="margin:0 0 16px;white-space:pre-line">${escape(s)}</p>`;

  return {
    subject: t[fields.kind].subject(from, values),
    html: `<div style="max-width:560px;margin:0 auto;padding:24px;font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#0E1116">
${paragraph(t.hello(clientName))}${paragraph(t[fields.kind].body(values))}${fields.message ? paragraph(fields.message) : ''}
${fields.googleUrl ? button(fields.googleUrl, t.google) : ''}${reviewUrl ? button(reviewUrl, t.write) : ''}
<p style="margin:24px 0 16px;font-weight:700">${escape(from)}</p>
<p style="margin:0;font-size:12px;color:#6B7080">${escape(t.stop(from))}</p>
</div>`,
  };
}
