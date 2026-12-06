import { getEmailContent, wrapEmail, buildOfferDetailHtml } from '@/lib/emailTemplates';

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://okosszaki.hu';

// ── Template catalog ──────────────────────────────────────────────────────────
// Used by both the preview page (list) and the test/preview API routes.

export const TEMPLATE_CATALOG = [
  { type: 'password_reset',      group: 'Auth',        color: '#dc2626', title: 'Jelszó visszaállítás',    desc: 'Jelszó-visszaállítási link' },
  { type: 'collective_invitation',group: 'Kollektíva', color: '#2563eb', title: 'Meghívó',                 desc: 'Meghívó meglévő felhasználónak' },
  { type: 'invitation_accepted',  group: 'Kollektíva', color: '#059669', title: 'Meghívó elfogadva',       desc: 'Értesítés a meghívónak' },
  { type: 'invitation_declined',  group: 'Kollektíva', color: '#64748b', title: 'Meghívó visszautasítva',  desc: 'Értesítés a meghívónak' },
  { type: 'member_left',          group: 'Kollektíva', color: '#d97706', title: 'Tag kilépett',            desc: 'Értesítés a tulajdonosnak' },
  { type: 'member_removed',       group: 'Kollektíva', color: '#7c3aed', title: 'Tag eltávolítva',         desc: 'Értesítés az eltávolított tagnak' },
  { type: 'member_blocked',       group: 'Kollektíva', color: '#0f172a', title: 'Tag kitiltva',            desc: 'Értesítés a kitiltott tagnak' },
  { type: 'member_unblocked',     group: 'Kollektíva', color: '#16a34a', title: 'Kitiltás feloldva',       desc: 'Értesítés a tagnak' },
  { type: 'collective_created',   group: 'Kollektíva', color: '#059669', title: 'Kollektíva létrehozva',   desc: 'Megerősítés a tulajdonosnak' },
  { type: 'collective_renamed',   group: 'Kollektíva', color: '#2563eb', title: 'Kollektíva átnevezve',    desc: 'Értesítés a tagoknak' },
  { type: 'collective_deleted',   group: 'Kollektíva', color: '#dc2626', title: 'Kollektíva megszűnt',     desc: 'Értesítés a tagoknak' },
  { type: 'offer_sent',           group: 'Dokumentum', color: '#0891b2', title: 'Árajánlat elküldve',      desc: 'Árajánlat ügyféltől ügyfélig' },
  { type: 'invoice_sent',         group: 'Dokumentum', color: '#6d28d9', title: 'Számla elküldve',         desc: 'Számla PDF-fel' },
  { type: 'portal_link_sent',     group: 'Dokumentum', color: '#0369a1', title: 'Portál link',             desc: 'Ügyfélportál hozzáférés' },
  { type: 'trial_expiry_7',       group: 'Próbaidő',   color: '#b45309', title: 'Próbaidő – 7 nap',        desc: 'Figyelmeztetés 7 nappal előtte' },
  { type: 'trial_expiry_3',       group: 'Próbaidő',   color: '#b45309', title: 'Próbaidő – 3 nap',        desc: 'Figyelmeztetés 3 nappal előtte' },
  { type: 'trial_expiry_1',       group: 'Próbaidő',   color: '#dc2626', title: 'Próbaidő – 1 nap',        desc: 'Figyelmeztetés 1 nappal előtte' },
  { type: 'trial_expiry_0',       group: 'Próbaidő',   color: '#1f2a3c', title: 'Próbaidő lejárt',         desc: 'Értesítés a lejárat napján' },
];

// ── Dummy variables per template ──────────────────────────────────────────────

function dummyVars(type, locale) {
  const upgrade = `${APP_URL}/elofizetes`;
  const manage  = `${APP_URL}/kollektivak`;

  const dateForLocale = new Date(Date.now() + 7 * 86400000).toLocaleDateString(
    locale === 'de' ? 'de-DE' : locale === 'en' ? 'en-GB' : 'hu-HU',
    { year: 'numeric', month: 'long', day: 'numeric' },
  );

  const MAP = {
    password_reset:       { reset_url: `${APP_URL}/change-password?token=PREVIEW` },
    collective_invitation: {
      inviter_name: 'Nagy Péter', collective_name: 'Demo Kollektíva',
      note_block: `<div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;padding:12px 16px;margin-bottom:20px;font-size:13px;color:#166534;line-height:1.6;">
        OkosSzaki fiókod van — egyszerűen jelentkezz be a meghívó elfogadásához.
       </div>`,
      cta_label: 'Bejelentkezés és csatlakozás',
      accept_url:  `${APP_URL}/invitations/PREVIEW?accept=1`,
      decline_url: `${APP_URL}/invitations/PREVIEW?decline=1`,
    },
    invitation_accepted:  { invitee_email: 'kovacs@example.com', collective_name: 'Demo Kollektíva', manage_url: manage },
    invitation_declined:  { invitee_email: 'kovacs@example.com', collective_name: 'Demo Kollektíva' },
    member_left:          { member_name: 'Kovács Ádám', collective_name: 'Demo Kollektíva' },
    member_removed:       { owner_name: 'Nagy Péter', collective_name: 'Demo Kollektíva' },
    member_blocked:       { owner_name: 'Nagy Péter', collective_name: 'Demo Kollektíva' },
    member_unblocked:     { owner_name: 'Nagy Péter', collective_name: 'Demo Kollektíva', app_url: APP_URL },
    collective_created:   { owner_name: 'Nagy Péter', collective_name: 'Demo Kollektíva', manage_url: manage },
    collective_renamed:   { old_name: 'Régi Csapat Neve', new_name: 'Demo Kollektíva', manager_name: 'Nagy Péter' },
    collective_deleted:   { collective_name: 'Demo Kollektíva', owner_name: 'Nagy Péter' },
    offer_sent: {
      client_name: 'Minta Ügyfél', offer_title: 'Festési munkák – Minta utca 12.',
      offer_summary_html: buildOfferDetailHtml({
        sections:   [{ id: 's1', name: 'Festési munkák' }],
        allEntries: [
          { id: 'e1', section_id: 's1', entry_type: 'labour',   work_description: 'Festés – nappali',  quantity: 40, unit: 'm²', unit_price: 1800, amount_huf: 72000 },
          { id: 'e2', section_id: 's1', entry_type: 'material', work_description: 'Latex falfesték',    quantity: 12, unit: 'l',  unit_price: 2500, amount_huf: 30000 },
          { id: 'e3', section_id: 's1', entry_type: 'material', work_description: 'Alapozó',             quantity: 5,  unit: 'l',  unit_price: 1800, amount_huf: 9000  },
        ],
        netTotal: 111000, taxRate: 27,
        taxAmount: Math.round(111000 * 27 / 100),
        grossTotal: 111000 + Math.round(111000 * 27 / 100),
        validUntil: new Date(Date.now() + 30 * 86400000).toISOString(),
      }),
      sender_name: 'Nagy Péter',
    },
    invoice_sent: {
      client_name: 'Minta Ügyfél', project_name: 'Felújítás – Minta utca 12.',
      invoice_label: '2024/001', invoice_amount: '141.270 Ft', sender_name: 'Nagy Péter',
    },
    portal_link_sent: {
      client_name: 'Minta Ügyfél', client_email: 'ugyfel@example.com',
      portal_url: `${APP_URL}/clients/PREVIEW`,
      sender_name: 'Nagy Péter',
    },
    trial_expiry_7: { display_name: 'Nagy Péter', trial_ends_date: dateForLocale, upgrade_url: upgrade },
    trial_expiry_3: { display_name: 'Nagy Péter', trial_ends_date: dateForLocale, upgrade_url: upgrade },
    trial_expiry_1: { display_name: 'Nagy Péter', trial_ends_date: dateForLocale, upgrade_url: upgrade },
    trial_expiry_0: { display_name: 'Nagy Péter', trial_ends_date: dateForLocale, upgrade_url: upgrade },
  };
  return MAP[type] || {};
}

// ── generateEmailPreviewHtml ──────────────────────────────────────────────────
// Returns { subject, html } for any template + locale.
// Used by both the preview API and the test send route.

export function generateEmailPreviewHtml(type, locale = 'hu') {
  const vars    = dummyVars(type, locale);
  const content = getEmailContent(type, locale, vars);
  if (!content) return null;
  return {
    subject: content.subject,
    html:    wrapEmail(content.bodyHtml, content.subject, locale),
  };
}
