import { escapeHtml } from './escapeHtml';
import { TEMPLATES_I18N, C, BTN, BTN_STACK } from './emailTemplatesI18n';
import { formatQuantity } from '@/lib/constants';

const APP_NAME = process.env.GOOGLE_APP_NAME || 'OkosSzaki';

const VALID_LOCALES = ['hu', 'de', 'en'];
function lang(locale) { return VALID_LOCALES.includes(locale) ? locale : 'hu'; }

/** For subjects (plain text). For an HTML body use fillHtml. */
export function fillTemplate(tpl, vars) {
  return tpl.replace(/\{\{(\w+)\}\}/g, (_, key) => vars[key] ?? '');
}

/** Escapes every value, except keys ending in _block or _html, which the server builds itself. */
export function fillHtml(tpl, vars) {
  return tpl.replace(/\{\{(\w+)\}\}/g, (_, key) =>
    /_(block|html)$/.test(key) ? (vars[key] ?? '') : escapeHtml(vars[key]));
}

const WRAP_I18N = {
  hu: { badge: 'Automatikus értesítő',      footer: `Ezt az e-mailt automatikusan küldte az <strong>${APP_NAME}</strong>.<br>Kérjük, ne válaszoljon erre az üzenetre.` },
  de: { badge: 'Automatische Benachrichtigung', footer: `Diese E-Mail wurde automatisch von <strong>${APP_NAME}</strong> gesendet.<br>Bitte antworten Sie nicht auf diese Nachricht.` },
  en: { badge: 'Automated notification',    footer: `This email was sent automatically by <strong>${APP_NAME}</strong>.<br>Please do not reply to this message.` },
};

export function wrapEmail(bodyHtml, preheader = '', locale = 'hu') {
  const l = lang(locale);
  const w = WRAP_I18N[l];
  return `<!DOCTYPE html>
<html lang="${l}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${APP_NAME}</title>
  <style>
    body { margin:0; padding:0; background:${C.sand}; font-family:'Plus Jakarta Sans',Arial,sans-serif; -webkit-text-size-adjust:100%; }
    img  { border:0; display:block; }
    @media screen and (max-width:600px) {
      .ew  { margin:0 !important; border-radius:0 !important; box-shadow:none !important; }
      .eh  { padding:16px 20px !important; }
      .eb  { padding:20px !important; }
      .ef  { padding:12px 20px !important; }
      .em-btn { display:block !important; text-align:center !important; margin-left:0 !important; margin-right:0 !important; }
      h2   { font-size:20px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background:${C.sand};font-family:'Plus Jakarta Sans',Arial,sans-serif;">
  ${preheader ? `<div style="display:none;max-height:0;overflow:hidden;color:transparent;">${escapeHtml(preheader)}</div>` : ''}
  <div class="ew" style="max-width:600px;width:100%;margin:40px auto;border-radius:24px;overflow:hidden;box-shadow:0 8px 32px rgba(14,17,22,0.12);">

    <!-- Header -->
    <div class="eh" style="background:${C.navy};padding:24px 32px;display:flex;align-items:center;gap:14px;">
      <div style="width:40px;height:40px;border-radius:12px;background:rgba(255,255,255,0.12);display:flex;align-items:center;justify-content:center;flex-shrink:0;">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.9)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z"/></svg>
      </div>
      <div>
        <p style="margin:0;color:rgba(255,255,255,0.5);font-size:11px;letter-spacing:0.08em;text-transform:uppercase;font-weight:700;">${w.badge}</p>
        <p style="margin:2px 0 0;color:#fff;font-size:20px;font-weight:800;letter-spacing:-0.02em;">${APP_NAME}</p>
      </div>
    </div>

    <!-- Body -->
    <div class="eb" style="background:${C.white};padding:32px;">
      ${bodyHtml}
    </div>

    <!-- Footer -->
    <div class="ef" style="background:${C.sand};padding:16px 32px;border-top:1px solid ${C.sandDark};">
      <p style="margin:0;color:${C.inkMute};font-size:11px;line-height:1.6;">${w.footer}</p>
    </div>

  </div>
</body>
</html>`;
}

// ── Shared snippets ───────────────────────────────────────────────────────────

// ── EMAIL_TEMPLATES (kept for backward compat — legacy callers) ───────────────

export const EMAIL_TEMPLATES = {
  collective_invitation: {
    id: 'collective_invitation',
    name: 'Collective invitation',
    subject: '{{inviter_name}} invited you to join {{collective_name}}',
    bodyHtml: `<p style="margin:0 0 16px;font-size:15px;color:${C.ink};line-height:1.6;"><strong>{{inviter_name}}</strong> meghívott a(z) <strong>{{collective_name}}</strong> kollektívába.</p>{{note_block}}${BTN_STACK([{bg:C.green,color:'#fff',href:'{{accept_url}}',text:'✓ {{cta_label}}'},{bg:C.red,color:'#fff',href:'{{decline_url}}',text:'✕ Visszautasítás'}])}`,
  },
};

// ── Localized templates ───────────────────────────────────────────────────────

export function getEmailContent(templateId, locale = 'hu', vars = {}) {
  const l = lang(locale);
  const localized = TEMPLATES_I18N[templateId];
  const fallback  = EMAIL_TEMPLATES[templateId];
  if (!localized && !fallback) return null;

  const rawSubject = localized?.subject?.[l] || localized?.subject?.hu || fallback?.subject || '';
  const bodyFn     = localized?.bodyHtml?.[l] || localized?.bodyHtml?.hu;
  const rawBody    = bodyFn ? bodyFn(APP_NAME) : (fallback?.bodyHtml || '');

  return {
    subject:  fillTemplate(rawSubject, vars),
    bodyHtml: fillHtml(rawBody, vars),
  };
}

// ── Offer detail HTML ─────────────────────────────────────────────────────────

const TYPE_LABELS = { material: 'Anyag', labour: 'Munkadíj', equipment: 'Gép/Eszköz', transport: 'Szállítás', other: 'Egyéb' };
const TYPE_COLORS = {
  material:  { bg: C.blueLight, color: C.blue },
  labour:    { bg: C.greenLight, color: C.green },
  equipment: { bg: '#FFF7ED', color: '#C2410C' },
  transport: { bg: '#F5F3FF', color: '#7C3AED' },
  other:     { bg: C.sand, color: C.inkMute },
};

export function buildOfferDetailHtml({ sections, allEntries, netTotal, taxRate, taxAmount, grossTotal, validUntil }) {
  const fmt = (n) => Number(n).toLocaleString('hu-HU') + ' Ft';

  const sectionsHtml = sections.map(section => {
    const entries = allEntries.filter(e => e.section_id === section.id);
    if (!entries.length) return '';
    const sectionTotal = entries.reduce((s, e) => s + Number(e.amount_huf || 0), 0);
    const rowsHtml = entries.map((e, i) => {
      const t = TYPE_COLORS[e.entry_type] || TYPE_COLORS.other;
      return `<tr style="background:${i % 2 === 0 ? C.white : C.sand};">
        <td style="padding:8px 10px;font-size:12px;color:${C.ink};border-bottom:1px solid ${C.sandDark};">
          ${escapeHtml(e.work_description)}
          <span style="display:inline-block;font-size:10px;font-weight:700;padding:1px 7px;border-radius:999px;background:${t.bg};color:${t.color};margin-left:5px;">${TYPE_LABELS[e.entry_type] || 'Egyéb'}</span>
          ${e.notes ? `<div style="font-size:11px;color:${C.inkMute};margin-top:1px;">${escapeHtml(e.notes)}</div>` : ''}
        </td>
        <td style="padding:8px 10px;font-size:12px;color:${C.inkMute};text-align:right;white-space:nowrap;border-bottom:1px solid ${C.sandDark};">${e.quantity != null ? `${formatQuantity(e.quantity)} ${escapeHtml(e.unit || 'db')}` : '—'}</td>
        <td style="padding:8px 10px;font-size:12px;color:${C.inkMute};text-align:right;white-space:nowrap;border-bottom:1px solid ${C.sandDark};">${e.unit_price != null ? fmt(e.unit_price) : '—'}</td>
        <td style="padding:8px 10px;font-size:12px;font-weight:700;color:${C.ink};text-align:right;white-space:nowrap;border-bottom:1px solid ${C.sandDark};">${fmt(e.amount_huf || 0)}</td>
      </tr>`;
    }).join('');

    return `<div style="margin-bottom:16px;">
      <div style="background:${C.navy};color:#fff;padding:9px 12px;border-radius:12px 12px 0 0;font-size:12px;font-weight:800;display:flex;justify-content:space-between;align-items:center;">
        <span>${escapeHtml(section.name || 'Általános')}</span><span style="opacity:0.7;">${fmt(sectionTotal)}</span>
      </div>
      <table style="width:100%;border-collapse:collapse;border:1px solid ${C.sandDark};border-top:none;border-radius:0 0 8px 8px;overflow:hidden;">
        <thead><tr style="background:${C.sand};">
          <th style="padding:6px 10px;font-size:11px;font-weight:700;color:${C.inkMute};text-align:left;border-bottom:1px solid ${C.sandDark};">Megnevezés</th>
          <th style="padding:6px 10px;font-size:11px;font-weight:700;color:${C.inkMute};text-align:right;border-bottom:1px solid ${C.sandDark};white-space:nowrap;">Menny.</th>
          <th style="padding:6px 10px;font-size:11px;font-weight:700;color:${C.inkMute};text-align:right;border-bottom:1px solid ${C.sandDark};white-space:nowrap;">Egységár</th>
          <th style="padding:6px 10px;font-size:11px;font-weight:700;color:${C.inkMute};text-align:right;border-bottom:1px solid ${C.sandDark};white-space:nowrap;">Összeg</th>
        </tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>`;
  }).join('');

  return `${sectionsHtml}
<table style="width:100%;border-collapse:collapse;border:1px solid ${C.sandDark};border-radius:12px;overflow:hidden;margin-top:8px;">
  <tr><td style="padding:9px 10px;font-size:13px;color:${C.inkMute};border-bottom:1px solid ${C.sandDark};">Nettó összeg</td><td style="padding:9px 10px;font-size:13px;font-weight:700;text-align:right;border-bottom:1px solid ${C.sandDark};white-space:nowrap;">${fmt(netTotal)}</td></tr>
  ${taxRate > 0 ? `<tr><td style="padding:9px 10px;font-size:13px;color:${C.inkMute};border-bottom:1px solid ${C.sandDark};">ÁFA (${taxRate}%)</td><td style="padding:9px 10px;font-size:13px;font-weight:700;text-align:right;border-bottom:1px solid ${C.sandDark};white-space:nowrap;">${fmt(taxAmount)}</td></tr>` : ''}
  <tr style="background:${C.navy};"><td style="padding:11px 10px;font-size:14px;font-weight:800;color:#fff;">Bruttó összesen</td><td style="padding:11px 10px;font-size:16px;font-weight:800;color:#fff;text-align:right;white-space:nowrap;">${fmt(grossTotal)}</td></tr>
</table>
${validUntil ? `<p style="margin:12px 0 0;font-size:12px;color:${C.inkMute};text-align:right;">Érvényes: <strong style="color:${C.inkMid};">${new Date(validUntil).toLocaleDateString('hu-HU')}</strong></p>` : ''}`;
}

export function buildOfferSummaryHtml(opts) {
  return buildOfferDetailHtml({ sections: [], allEntries: [], ...opts });
}

export function buildOtpEmailHtml(code, locale = 'hu') {
  const l = lang(locale);
  const copy = {
    hu: { heading: 'Belépési kód', body: 'Az alábbi kóddal léphet be az ügyfélkapuján:', expiry: 'A kód 15 percig érvényes.', note: 'Ha nem Ön kérte ezt a kódot, hagyja figyelmen kívül ezt az e-mailt.' },
    de: { heading: 'Anmeldecode',  body: 'Verwenden Sie den folgenden Code, um sich anzumelden:',   expiry: 'Der Code ist 15 Minuten lang gültig.',  note: 'Falls Sie diesen Code nicht angefordert haben, ignorieren Sie diese E-Mail.' },
    en: { heading: 'Login code',   body: 'Use the following code to log in to your client portal:', expiry: 'The code is valid for 15 minutes.',       note: "If you didn't request this code, please ignore this email." },
  };
  const c = copy[l] || copy.hu;
  return `
<h2 style="margin:0 0 16px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">${c.heading}</h2>
<p style="margin:0 0 20px;font-size:15px;color:${C.inkMid};line-height:1.6;">${c.body}</p>
<div style="margin:0 auto 24px;padding:20px 24px;background:${C.sand};border:2px solid ${C.sandDark};border-radius:16px;text-align:center;letter-spacing:0.25em;font-size:2rem;font-weight:900;font-family:monospace;color:${C.navy};">${code}</div>
<p style="margin:0 0 8px;font-size:13px;color:${C.inkMute};">${c.expiry}</p>
<p style="margin:0;font-size:12px;color:${C.inkMute};">${c.note}</p>`;
}

export function buildPortalCtaHtml(portalUrl, locale = 'hu') {
  const l = lang(locale);
  const copy = {
    hu: { title: 'Tekintse meg ajánlatait és projektjeit az ügyfélkapuján', btn: 'Ügyfélkapu megnyitása →', note: 'Belépéshez csak az e-mail cím szükséges – regisztráció nem szükséges.' },
    de: { title: 'Sehen Sie Ihre Angebote und Projekte im Kundenportal',    btn: 'Kundenportal öffnen →',  note: 'Für den Zugang benötigen Sie nur Ihre E-Mail-Adresse – keine Registrierung.' },
    en: { title: 'View all your quotes and projects in the client portal',  btn: 'Open client portal →',  note: 'Only your email address is needed to log in – no registration required.' },
  };
  const c = copy[l] || copy.hu;
  return `
<div style="margin-top:28px;padding:18px 20px;background:${C.sand};border:1px solid ${C.sandDark};border-radius:14px;text-align:center;">
  <p style="margin:0 0 12px;font-size:13px;color:${C.inkMid};font-weight:700;">${c.title}</p>
  <a href="${portalUrl}" style="display:inline-block;padding:12px 24px;background:${C.navyLight};color:#fff;font-size:14px;font-weight:800;border-radius:22px;text-decoration:none;margin-bottom:10px;">${c.btn}</a>
  <p style="margin:0;font-size:11px;color:${C.inkMute};line-height:1.5;">${c.note}</p>
</div>`;
}

export function buildDiaryNotificationHtml({ projectName, entryTitle, portalUrl, locale = 'hu' }) {
  projectName = escapeHtml(projectName);
  entryTitle = escapeHtml(entryTitle);
  const l = lang(locale);
  const copy = {
    hu: {
      headline: 'Új napló bejegyzés',
      body: `Új napló bejegyzés érkezett a <strong>${projectName}</strong> projekthez.`,
      entryLabel: 'Bejegyzés',
      btn: 'Megtekintés az ügyfélkapun →',
      note: 'Belépéshez csak az e-mail cím szükséges – regisztráció nem szükséges.',
    },
    de: {
      headline: 'Neuer Tagebucheintrag',
      body: `Ein neuer Tagebucheintrag wurde für das Projekt <strong>${projectName}</strong> hinzugefügt.`,
      entryLabel: 'Eintrag',
      btn: 'Im Kundenportal ansehen →',
      note: 'Für den Zugang benötigen Sie nur Ihre E-Mail-Adresse – keine Registrierung.',
    },
    en: {
      headline: 'New diary entry',
      body: `A new diary entry has been submitted for project <strong>${projectName}</strong>.`,
      entryLabel: 'Entry',
      btn: 'View in client portal →',
      note: 'Only your email address is needed to log in – no registration required.',
    },
  };
  const c = copy[l] || copy.hu;
  return `
<h2 style="margin:0 0 8px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">${c.headline}</h2>
<p style="margin:0 0 20px;font-size:15px;color:${C.inkMid};line-height:1.6;">${c.body}</p>
<div style="background:${C.sand};border:1px solid ${C.sandDark};border-radius:12px;padding:14px 18px;margin-bottom:24px;">
  <p style="margin:0 0 4px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.07em;color:${C.inkMute};">${c.entryLabel}</p>
  <p style="margin:0;font-size:15px;font-weight:700;color:${C.ink};">${entryTitle}</p>
</div>
<div style="text-align:center;margin-bottom:8px;">
  <a href="${portalUrl}" style="display:inline-block;padding:14px 28px;background:${C.navyLight};color:#fff;font-size:14px;font-weight:800;border-radius:22px;text-decoration:none;">${c.btn}</a>
</div>
<p style="margin:8px 0 0;font-size:11px;color:${C.inkMute};line-height:1.5;text-align:center;">${c.note}</p>`;
}

export function buildProjectStatusEmailHtml({ projectName, newStatusLabel, actorName, reason, projectUrl, locale = 'hu' }) {
  projectName = escapeHtml(projectName);
  newStatusLabel = escapeHtml(newStatusLabel);
  actorName = escapeHtml(actorName);
  reason = escapeHtml(reason);
  const STATUS_COLORS = {
    'Aktív': { bg: C.greenLight, text: C.green, border: '#A7D9D2' }, 'Active': { bg: C.greenLight, text: C.green, border: '#A7D9D2' }, 'Aktiv': { bg: C.greenLight, text: C.green, border: '#A7D9D2' },
    'Szüneteltetett': { bg: C.amberLight, text: C.amber, border: '#F5C97A' }, 'Paused': { bg: C.amberLight, text: C.amber, border: '#F5C97A' }, 'Pausiert': { bg: C.amberLight, text: C.amber, border: '#F5C97A' },
    'Lezárt': { bg: C.sand, text: C.inkMute, border: C.sandDark }, 'Closed': { bg: C.sand, text: C.inkMute, border: C.sandDark }, 'Geschlossen': { bg: C.sand, text: C.inkMute, border: C.sandDark },
  };
  const sc = STATUS_COLORS[newStatusLabel] || { bg: C.sand, text: C.inkMute, border: C.sandDark };
  const I18N = {
    hu: { headline: 'Projekt állapotváltozás', body: `<strong>${actorName}</strong> megváltoztatta a <strong>${projectName}</strong> projekt állapotát.`, reasonLabel: 'Indoklás', viewBtn: 'Projekt megtekintése →' },
    de: { headline: 'Projektstatus geändert',  body: `<strong>${actorName}</strong> hat den Status des Projekts <strong>${projectName}</strong> geändert.`, reasonLabel: 'Begründung', viewBtn: 'Projekt ansehen →' },
    en: { headline: 'Project status changed',  body: `<strong>${actorName}</strong> changed the status of project <strong>${projectName}</strong>.`, reasonLabel: 'Reason', viewBtn: 'View project →' },
  };
  const s = I18N[lang(locale)];
  return `
<h2 style="margin:0 0 16px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">${s.headline}</h2>
<p style="margin:0 0 20px;font-size:15px;color:${C.inkMid};line-height:1.6;">${s.body}</p>
<div style="margin:0 0 20px;padding:12px 18px;background:${sc.bg};border:1px solid ${sc.border};border-radius:12px;display:inline-block;">
  <span style="font-size:15px;font-weight:800;color:${sc.text};">${newStatusLabel}</span>
</div>
${reason ? `<div style="margin:0 0 24px;padding:14px 18px;background:${C.sand};border-left:3px solid ${C.sandDark};border-radius:0 10px 10px 0;"><p style="margin:0 0 4px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:${C.inkMute};">${s.reasonLabel}</p><p style="margin:0;font-size:14px;color:${C.inkMid};line-height:1.6;">${reason}</p></div>` : ''}
${BTN(C.navy, '#fff', projectUrl, s.viewBtn)}`;
}
