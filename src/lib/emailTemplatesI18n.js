// ── Design tokens (email-safe) ────────────────────────────────────────────────
export const C = {
  sand:        '#EDEBE5',   // canvas / body bg
  sandDark:    '#E0DDD5',   // border / divider
  ink:         '#0E1116',   // primary text
  inkMid:      '#3A3F4A',   // secondary text
  inkMute:     '#6B7080',   // muted text
  white:       '#ffffff',
  navy:        '#1F2A3C',   // header bg (dk-mod-projects dark)
  navyLight:   '#263248',   // accent
  green:       '#0A6B5E',   // accept / positive
  greenLight:  '#D4EDE9',   // accept bg tint
  red:         '#B71C1C',   // decline / danger
  redLight:    '#FDECEC',   // decline bg tint
  amber:       '#B45309',   // warning
  amberLight:  '#FFF7E6',   // warning bg tint
  blue:        '#1D4ED8',   // info
  blueLight:   '#EFF6FF',   // info bg tint
};

export const BTN = (bg, color, href, text) =>
  `<a href="${href}" class="em-btn" style="display:inline-block;padding:14px 28px;background:${bg};color:${color};font-size:14px;font-weight:800;border-radius:22px;text-decoration:none;letter-spacing:0.01em;">${text}</a>`;

// Stacked button pair — renders two buttons in a vertical column, each full-width
// on narrow screens. Use instead of a side-by-side <table><tr><td> layout when
// button labels or descriptions are long enough to wrap on mobile (< 400px).
export const BTN_STACK = (items) =>
  `<table style="border-collapse:collapse;width:100%;margin-bottom:28px;">${
    items.map(({ bg, color, href, text }) =>
      `<tr><td style="padding-bottom:10px;">` +
      `<a href="${href}" style="display:block;padding:14px 28px;background:${bg};color:${color};font-size:14px;font-weight:800;border-radius:22px;text-decoration:none;letter-spacing:0.01em;text-align:center;">${text}</a>` +
      `</td></tr>`
    ).join('')
  }</table>`;

export function divider() {
  return `<hr style="border:none;border-top:1px solid ${C.sandDark};margin:24px 0;">`;
}

export function infoBox(color, bg, iconHtml, content) {
  return `<div style="background:${bg};border-radius:14px;padding:16px 18px;margin-bottom:20px;display:flex;align-items:flex-start;gap:12px;">
  <div style="flex-shrink:0;width:32px;height:32px;border-radius:10px;background:${color};display:flex;align-items:center;justify-content:center;">${iconHtml}</div>
  <div style="flex:1;font-size:14px;color:${C.inkMid};line-height:1.6;">${content}</div>
</div>`;
}

export const TEMPLATES_I18N = {

  password_reset: {
    subject: {
      hu: 'Jelszó visszaállítása – OkosSzaki',
      de: 'Passwort zurücksetzen – OkosSzaki',
      en: 'Password reset – OkosSzaki',
    },
    bodyHtml: {
      hu: () => `
<h2 style="margin:0 0 8px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Jelszó visszaállítása</h2>
<p style="margin:0 0 20px;font-size:15px;color:${C.inkMid};line-height:1.6;">
  Jelszó visszaállítási kérést kaptunk a fiókodhoz. Kattints az alábbi gombra az új jelszó beállításához.
</p>
${BTN(C.navy, '#fff', '{{reset_url}}', 'Jelszó visszaállítása →')}
${divider()}
<p style="margin:0;font-size:12px;color:${C.inkMute};line-height:1.6;">Ha nem te kérted a visszaállítást, egyszerűen hagyd figyelmen kívül ezt az e-mailt. A link <strong>1 óráig</strong> érvényes.</p>`,
      de: () => `
<h2 style="margin:0 0 8px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Passwort zurücksetzen</h2>
<p style="margin:0 0 20px;font-size:15px;color:${C.inkMid};line-height:1.6;">
  Wir haben eine Anfrage zur Passwort-Zurücksetzung für dein Konto erhalten. Klicke auf die Schaltfläche unten.
</p>
${BTN(C.navy, '#fff', '{{reset_url}}', 'Passwort zurücksetzen →')}
${divider()}
<p style="margin:0;font-size:12px;color:${C.inkMute};line-height:1.6;">Falls du diese Anfrage nicht gestellt hast, ignoriere diese E-Mail. Der Link ist <strong>1 Stunde</strong> gültig.</p>`,
      en: () => `
<h2 style="margin:0 0 8px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Reset your password</h2>
<p style="margin:0 0 20px;font-size:15px;color:${C.inkMid};line-height:1.6;">
  We received a password reset request for your account. Click the button below to set a new password.
</p>
${BTN(C.navy, '#fff', '{{reset_url}}', 'Reset password →')}
${divider()}
<p style="margin:0;font-size:12px;color:${C.inkMute};line-height:1.6;">If you didn't request this, you can safely ignore this email. The link is valid for <strong>1 hour</strong>.</p>`,
    },
  },

  member_account_deleted: {
    subject: {
      hu: '{{member_name}} törölte a fiókját',
      de: '{{member_name}} hat das Konto gelöscht',
      en: '{{member_name}} deleted their account',
    },
    bodyHtml: {
      hu: () => `
<h2 style="margin:0 0 16px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Tag törölte a fiókját</h2>
<p style="margin:0;font-size:15px;color:${C.inkMid};line-height:1.6;"><strong style="color:${C.ink};">{{member_name}}</strong> törölte a fiókját, és így már nem tagja a(z) <strong style="color:${C.ink};">{{collective_name}}</strong> kollektívának.</p>`,
      de: () => `
<h2 style="margin:0 0 16px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Konto eines Mitglieds gelöscht</h2>
<p style="margin:0;font-size:15px;color:${C.inkMid};line-height:1.6;"><strong style="color:${C.ink};">{{member_name}}</strong> hat das Konto gelöscht und gehört nicht mehr zum Kollektiv <strong style="color:${C.ink};">{{collective_name}}</strong>.</p>`,
      en: () => `
<h2 style="margin:0 0 16px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">A member deleted their account</h2>
<p style="margin:0;font-size:15px;color:${C.inkMid};line-height:1.6;"><strong style="color:${C.ink};">{{member_name}}</strong> deleted their account and is no longer part of <strong style="color:${C.ink};">{{collective_name}}</strong>.</p>`,
    },
  },
  member_left: {
    subject: {
      hu: '{{member_name}} kilépett a(z) {{collective_name}} kollektívából',
      de: '{{member_name}} hat das Kollektiv {{collective_name}} verlassen',
      en: '{{member_name}} left {{collective_name}}',
    },
    bodyHtml: {
      hu: () => `
<h2 style="margin:0 0 16px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Tag kilépett</h2>
<p style="margin:0;font-size:15px;color:${C.inkMid};line-height:1.6;"><strong style="color:${C.ink};">{{member_name}}</strong> kilépett a(z) <strong style="color:${C.ink};">{{collective_name}}</strong> kollektívából.</p>`,
      de: () => `
<h2 style="margin:0 0 16px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Mitglied ausgetreten</h2>
<p style="margin:0;font-size:15px;color:${C.inkMid};line-height:1.6;"><strong style="color:${C.ink};">{{member_name}}</strong> hat das Kollektiv <strong style="color:${C.ink};">{{collective_name}}</strong> verlassen.</p>`,
      en: () => `
<h2 style="margin:0 0 16px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Member left</h2>
<p style="margin:0;font-size:15px;color:${C.inkMid};line-height:1.6;"><strong style="color:${C.ink};">{{member_name}}</strong> has left <strong style="color:${C.ink};">{{collective_name}}</strong>.</p>`,
    },
  },

  invitation_accepted: {
    subject: {
      hu: '{{invitee_email}} csatlakozott a(z) {{collective_name}} kollektívához',
      de: '{{invitee_email}} ist dem Kollektiv {{collective_name}} beigetreten',
      en: '{{invitee_email}} joined {{collective_name}}',
    },
    bodyHtml: {
      hu: (APP) => `
<h2 style="margin:0 0 16px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Meghívó elfogadva</h2>
<p style="margin:0 0 20px;font-size:15px;color:${C.inkMid};line-height:1.6;"><strong style="color:${C.ink};">{{invitee_email}}</strong> elfogadta a meghívódat és csatlakozott a(z) <strong style="color:${C.ink};">{{collective_name}}</strong> kollektívához.</p>
${BTN(C.green, '#fff', '{{manage_url}}', 'Tagok kezelése →')}`,
      de: (APP) => `
<h2 style="margin:0 0 16px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Einladung angenommen</h2>
<p style="margin:0 0 20px;font-size:15px;color:${C.inkMid};line-height:1.6;"><strong style="color:${C.ink};">{{invitee_email}}</strong> hat Ihre Einladung angenommen und ist dem Kollektiv <strong style="color:${C.ink};">{{collective_name}}</strong> beigetreten.</p>
${BTN(C.green, '#fff', '{{manage_url}}', 'Mitglieder verwalten →')}`,
      en: (APP) => `
<h2 style="margin:0 0 16px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Invitation accepted</h2>
<p style="margin:0 0 20px;font-size:15px;color:${C.inkMid};line-height:1.6;"><strong style="color:${C.ink};">{{invitee_email}}</strong> accepted your invitation and joined <strong style="color:${C.ink};">{{collective_name}}</strong>.</p>
${BTN(C.green, '#fff', '{{manage_url}}', 'Manage members →')}`,
    },
  },

  invitation_declined: {
    subject: {
      hu: '{{invitee_email}} visszautasította a meghívót: {{collective_name}}',
      de: '{{invitee_email}} hat die Einladung zum Kollektiv {{collective_name}} abgelehnt',
      en: '{{invitee_email}} declined the invitation to {{collective_name}}',
    },
    bodyHtml: {
      hu: () => `
<h2 style="margin:0 0 16px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Meghívó visszautasítva</h2>
<p style="margin:0;font-size:15px;color:${C.inkMid};line-height:1.6;"><strong style="color:${C.ink};">{{invitee_email}}</strong> visszautasította a meghívódat a(z) <strong style="color:${C.ink};">{{collective_name}}</strong> kollektívába.</p>`,
      de: () => `
<h2 style="margin:0 0 16px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Einladung abgelehnt</h2>
<p style="margin:0;font-size:15px;color:${C.inkMid};line-height:1.6;"><strong style="color:${C.ink};">{{invitee_email}}</strong> hat Ihre Einladung zum Kollektiv <strong style="color:${C.ink};">{{collective_name}}</strong> abgelehnt.</p>`,
      en: () => `
<h2 style="margin:0 0 16px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Invitation declined</h2>
<p style="margin:0;font-size:15px;color:${C.inkMid};line-height:1.6;"><strong style="color:${C.ink};">{{invitee_email}}</strong> declined your invitation to <strong style="color:${C.ink};">{{collective_name}}</strong>.</p>`,
    },
  },

  collective_renamed: {
    subject: {
      hu: 'A(z) {{old_name}} kollektívát átnevezték: {{new_name}}',
      de: 'Das Kollektiv {{old_name}} wurde umbenannt: {{new_name}}',
      en: 'Collective renamed: {{old_name}} → {{new_name}}',
    },
    bodyHtml: {
      hu: () => `
<h2 style="margin:0 0 16px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Kollektíva átnevezve</h2>
<p style="margin:0 0 20px;font-size:15px;color:${C.inkMid};line-height:1.6;"><strong style="color:${C.ink};">{{manager_name}}</strong> átnevezte a kollektívát.</p>
<div style="display:flex;align-items:center;gap:12px;margin-bottom:24px;">
  <div style="padding:10px 16px;background:${C.sand};border-radius:10px;font-size:14px;font-weight:700;color:${C.inkMid};text-decoration:line-through;">{{old_name}}</div>
  <span style="color:${C.inkMute};">→</span>
  <div style="padding:10px 16px;background:${C.greenLight};border-radius:10px;font-size:14px;font-weight:700;color:${C.green};">{{new_name}}</div>
</div>`,
      de: () => `
<h2 style="margin:0 0 16px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Kollektiv umbenannt</h2>
<p style="margin:0 0 20px;font-size:15px;color:${C.inkMid};line-height:1.6;"><strong style="color:${C.ink};">{{manager_name}}</strong> hat das Kollektiv umbenannt.</p>
<div style="display:flex;align-items:center;gap:12px;margin-bottom:24px;">
  <div style="padding:10px 16px;background:${C.sand};border-radius:10px;font-size:14px;font-weight:700;color:${C.inkMid};text-decoration:line-through;">{{old_name}}</div>
  <span style="color:${C.inkMute};">→</span>
  <div style="padding:10px 16px;background:${C.greenLight};border-radius:10px;font-size:14px;font-weight:700;color:${C.green};">{{new_name}}</div>
</div>`,
      en: () => `
<h2 style="margin:0 0 16px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Collective renamed</h2>
<p style="margin:0 0 20px;font-size:15px;color:${C.inkMid};line-height:1.6;"><strong style="color:${C.ink};">{{manager_name}}</strong> renamed the collective.</p>
<div style="display:flex;align-items:center;gap:12px;margin-bottom:24px;">
  <div style="padding:10px 16px;background:${C.sand};border-radius:10px;font-size:14px;font-weight:700;color:${C.inkMid};text-decoration:line-through;">{{old_name}}</div>
  <span style="color:${C.inkMute};">→</span>
  <div style="padding:10px 16px;background:${C.greenLight};border-radius:10px;font-size:14px;font-weight:700;color:${C.green};">{{new_name}}</div>
</div>`,
    },
  },

  collective_deleted: {
    subject: {
      hu: 'A(z) {{collective_name}} kollektíva megszűnt',
      de: 'Das Kollektiv {{collective_name}} wurde aufgelöst',
      en: 'Collective {{collective_name}} has been dissolved',
    },
    bodyHtml: {
      hu: () => `
<h2 style="margin:0 0 16px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Kollektíva megszűnt</h2>
<p style="margin:0 0 16px;font-size:15px;color:${C.inkMid};line-height:1.6;"><strong style="color:${C.ink};">{{owner_name}}</strong> megszüntette a(z) <strong style="color:${C.ink};">{{collective_name}}</strong> kollektívát.</p>
<p style="margin:0;font-size:14px;color:${C.inkMute};line-height:1.6;">A kollektíva dokumentumai és projektjei törlésre kerültek. A saját fiókod és személyes adataid természetesen megmaradtak.</p>`,
      de: () => `
<h2 style="margin:0 0 16px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Kollektiv aufgelöst</h2>
<p style="margin:0 0 16px;font-size:15px;color:${C.inkMid};line-height:1.6;"><strong style="color:${C.ink};">{{owner_name}}</strong> hat das Kollektiv <strong style="color:${C.ink};">{{collective_name}}</strong> aufgelöst.</p>
<p style="margin:0;font-size:14px;color:${C.inkMute};line-height:1.6;">Die Dokumente und Projekte des Kollektivs wurden gelöscht. Ihr persönliches Konto und Ihre Daten bleiben erhalten.</p>`,
      en: () => `
<h2 style="margin:0 0 16px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Collective dissolved</h2>
<p style="margin:0 0 16px;font-size:15px;color:${C.inkMid};line-height:1.6;"><strong style="color:${C.ink};">{{owner_name}}</strong> has dissolved the collective <strong style="color:${C.ink};">{{collective_name}}</strong>.</p>
<p style="margin:0;font-size:14px;color:${C.inkMute};line-height:1.6;">The collective's documents and projects have been removed. Your personal account and data remain intact.</p>`,
    },
  },

  collective_deleted_moved: {
    subject: {
      hu: 'A(z) {{collective_name}} kollektíva megszűnt',
      de: 'Das Kollektiv {{collective_name}} wurde aufgelöst',
      en: 'Collective {{collective_name}} has been dissolved',
    },
    bodyHtml: {
      hu: () => `
<h2 style="margin:0 0 16px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Kollektíva megszűnt</h2>
<p style="margin:0 0 16px;font-size:15px;color:${C.inkMid};line-height:1.6;"><strong style="color:${C.ink};">{{owner_name}}</strong> megszüntette a(z) <strong style="color:${C.ink};">{{collective_name}}</strong> kollektívát.</p>
<p style="margin:0;font-size:14px;color:${C.inkMute};line-height:1.6;">A kollektíva dokumentumait a tulajdonos megtartotta, ezekhez te már nem férsz hozzá. A saját fiókod és személyes adataid természetesen megmaradtak.</p>`,
      de: () => `
<h2 style="margin:0 0 16px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Kollektiv aufgelöst</h2>
<p style="margin:0 0 16px;font-size:15px;color:${C.inkMid};line-height:1.6;"><strong style="color:${C.ink};">{{owner_name}}</strong> hat das Kollektiv <strong style="color:${C.ink};">{{collective_name}}</strong> aufgelöst.</p>
<p style="margin:0;font-size:14px;color:${C.inkMute};line-height:1.6;">Die Dokumente des Kollektivs bleiben beim Inhaber; Sie haben darauf keinen Zugriff mehr. Ihr persönliches Konto und Ihre Daten bleiben erhalten.</p>`,
      en: () => `
<h2 style="margin:0 0 16px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Collective dissolved</h2>
<p style="margin:0 0 16px;font-size:15px;color:${C.inkMid};line-height:1.6;"><strong style="color:${C.ink};">{{owner_name}}</strong> has dissolved the collective <strong style="color:${C.ink};">{{collective_name}}</strong>.</p>
<p style="margin:0;font-size:14px;color:${C.inkMute};line-height:1.6;">The owner has kept the collective's documents; you no longer have access to them. Your personal account and data remain intact.</p>`,
    },
  },

  collective_invitation: {
    subject: {
      hu: '{{inviter_name}} meghívott a(z) {{collective_name}} kollektívába',
      de: '{{inviter_name}} hat Sie zum Kollektiv {{collective_name}} eingeladen',
      en: '{{inviter_name}} invited you to join {{collective_name}}',
    },
    bodyHtml: {
      hu: (APP) => `
<h2 style="margin:0 0 8px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Meghívó érkezett</h2>
<p style="margin:0 0 20px;font-size:15px;color:${C.inkMid};line-height:1.6;">
  <strong style="color:${C.ink};">{{inviter_name}}</strong> meghívott a(z)
  <strong style="color:${C.ink};">{{collective_name}}</strong> kollektívába a <strong>${APP}</strong> platformon.
</p>

{{note_block}}

<p style="margin:0 0 24px;font-size:14px;color:${C.inkMute};line-height:1.7;">
  A kollektíva egy megosztott munkaterület, ahol közösen kezelheted a projekteket, árajánlatokat és számlákat.
</p>

${BTN_STACK([{bg:C.green,color:'#fff',href:'{{accept_url}}',text:'✓ {{cta_label}}'},{bg:C.red,color:'#fff',href:'{{decline_url}}',text:'✕ Visszautasítás'}])}

${divider()}
<p style="margin:0;font-size:12px;color:${C.inkMute};line-height:1.6;">Ha nem vártál ilyen meghívót, egyszerűen hagyd figyelmen kívül ezt az e-mailt.</p>`,

      de: (APP) => `
<h2 style="margin:0 0 8px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Einladung erhalten</h2>
<p style="margin:0 0 20px;font-size:15px;color:${C.inkMid};line-height:1.6;">
  <strong style="color:${C.ink};">{{inviter_name}}</strong> hat Sie zum Kollektiv
  <strong style="color:${C.ink};">{{collective_name}}</strong> auf <strong>${APP}</strong> eingeladen.
</p>
{{note_block}}
<p style="margin:0 0 24px;font-size:14px;color:${C.inkMute};line-height:1.7;">
  Ein Kollektiv ist ein gemeinsamer Arbeitsbereich, in dem Sie Projekte, Angebote und Rechnungen gemeinsam verwalten können.
</p>
${BTN_STACK([{bg:C.green,color:'#fff',href:'{{accept_url}}',text:'✓ {{cta_label}}'},{bg:C.red,color:'#fff',href:'{{decline_url}}',text:'✕ Ablehnen'}])}
${divider()}
<p style="margin:0;font-size:12px;color:${C.inkMute};line-height:1.6;">Wenn Sie diese Einladung nicht erwartet haben, ignorieren Sie diese E-Mail.</p>`,

      en: (APP) => `
<h2 style="margin:0 0 8px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">You've been invited</h2>
<p style="margin:0 0 20px;font-size:15px;color:${C.inkMid};line-height:1.6;">
  <strong style="color:${C.ink};">{{inviter_name}}</strong> has invited you to join
  <strong style="color:${C.ink};">{{collective_name}}</strong> on <strong>${APP}</strong>.
</p>
{{note_block}}
<p style="margin:0 0 24px;font-size:14px;color:${C.inkMute};line-height:1.7;">
  A collective is a shared workspace where you can jointly manage projects, quotes and invoices.
</p>
${BTN_STACK([{bg:C.green,color:'#fff',href:'{{accept_url}}',text:'✓ {{cta_label}}'},{bg:C.red,color:'#fff',href:'{{decline_url}}',text:'✕ Decline'}])}
${divider()}
<p style="margin:0;font-size:12px;color:${C.inkMute};line-height:1.6;">If you weren't expecting this invitation, simply ignore this email.</p>`,
    },
  },

  portal_link_sent: {
    subject: {
      hu: 'Hozzáférés az ügyfélportálhoz',
      de: 'Zugang zu Ihrem Kundenportal',
      en: 'Access your client portal',
    },
    bodyHtml: {
      hu: () => `
<h2 style="margin:0 0 8px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Ügyfélportál</h2>
<p style="margin:0 0 20px;font-size:15px;color:${C.inkMid};line-height:1.6;">Kedves <strong style="color:${C.ink};">{{client_name}}</strong>!</p>
<p style="margin:0 0 24px;font-size:14px;color:${C.inkMute};line-height:1.7;">Az alábbi linken elérheti saját ügyfélportálját, ahol megtekintheti az Önnek küldött árajánlatokat és projekteket.</p>
<table style="width:100%;border-collapse:collapse;margin:0 0 24px;">
  ${['Kattintson az alábbi gombra a portál megnyitásához.', `Adja meg email-címét: <strong style="color:${C.ink};font-family:monospace;">{{client_email}}</strong>`, 'Kap egy <strong>6 jegyű egyszer használatos kódot</strong> emailben.', 'Írja be a kódot — máris megtekintheti az árajánlatokat.'].map((step, i) => `
  <tr>
    <td style="padding:10px 14px;vertical-align:top;width:36px;">
      <div style="width:28px;height:28px;border-radius:14px;background:${i === 3 ? C.navyLight : C.navy};color:#fff;font-size:13px;font-weight:800;text-align:center;line-height:28px;">${i + 1}</div>
    </td>
    <td style="padding:10px 0;font-size:14px;color:${C.inkMid};line-height:1.6;border-bottom:1px solid ${C.sandDark};">${step}</td>
  </tr>`).join('')}
</table>
<div style="text-align:center;margin-bottom:28px;">${BTN(C.navyLight, '#fff', '{{portal_url}}', 'Portál megnyitása →')}</div>
<p style="margin:0;font-size:14px;color:${C.ink};font-weight:700;">{{sender_name}}</p>`,

      de: () => `
<h2 style="margin:0 0 8px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Kundenportal</h2>
<p style="margin:0 0 20px;font-size:15px;color:${C.inkMid};line-height:1.6;">Sehr geehrte/r <strong style="color:${C.ink};">{{client_name}}</strong>,</p>
<p style="margin:0 0 24px;font-size:14px;color:${C.inkMute};line-height:1.7;">Über den folgenden Link können Sie Ihr persönliches Kundenportal aufrufen.</p>
<table style="width:100%;border-collapse:collapse;margin:0 0 24px;">
  ${['Klicken Sie auf die Schaltfläche unten.', `Geben Sie Ihre E-Mail-Adresse ein: <strong style="color:${C.ink};font-family:monospace;">{{client_email}}</strong>`, 'Sie erhalten einen <strong>6-stelligen Einmal-Code</strong> per E-Mail.', 'Geben Sie den Code ein — und Sie können Ihre Angebote einsehen.'].map((step, i) => `
  <tr>
    <td style="padding:10px 14px;vertical-align:top;width:36px;">
      <div style="width:28px;height:28px;border-radius:14px;background:${i === 3 ? C.navyLight : C.navy};color:#fff;font-size:13px;font-weight:800;text-align:center;line-height:28px;">${i + 1}</div>
    </td>
    <td style="padding:10px 0;font-size:14px;color:${C.inkMid};line-height:1.6;border-bottom:1px solid ${C.sandDark};">${step}</td>
  </tr>`).join('')}
</table>
<div style="text-align:center;margin-bottom:28px;">${BTN(C.navyLight, '#fff', '{{portal_url}}', 'Kundenportal öffnen →')}</div>
<p style="margin:0;font-size:14px;color:${C.ink};font-weight:700;">{{sender_name}}</p>`,

      en: () => `
<h2 style="margin:0 0 8px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Client portal</h2>
<p style="margin:0 0 20px;font-size:15px;color:${C.inkMid};line-height:1.6;">Dear <strong style="color:${C.ink};">{{client_name}}</strong>,</p>
<p style="margin:0 0 24px;font-size:14px;color:${C.inkMute};line-height:1.7;">You can access your personal client portal at the link below.</p>
<table style="width:100%;border-collapse:collapse;margin:0 0 24px;">
  ${['Click the button below to open the portal.', `Enter your email: <strong style="color:${C.ink};font-family:monospace;">{{client_email}}</strong>`, "You'll receive a <strong>6-digit one-time code</strong> by email.", "Enter the code — and you're in."].map((step, i) => `
  <tr>
    <td style="padding:10px 14px;vertical-align:top;width:36px;">
      <div style="width:28px;height:28px;border-radius:14px;background:${i === 3 ? C.navyLight : C.navy};color:#fff;font-size:13px;font-weight:800;text-align:center;line-height:28px;">${i + 1}</div>
    </td>
    <td style="padding:10px 0;font-size:14px;color:${C.inkMid};line-height:1.6;border-bottom:1px solid ${C.sandDark};">${step}</td>
  </tr>`).join('')}
</table>
<div style="text-align:center;margin-bottom:28px;">${BTN(C.navyLight, '#fff', '{{portal_url}}', 'Open client portal →')}</div>
<p style="margin:0;font-size:14px;color:${C.ink};font-weight:700;">{{sender_name}}</p>`,
    },
  },

  invoice_sent: {
    subject: {
      hu: 'Számla: {{invoice_label}} – {{project_name}}',
      de: 'Rechnung: {{invoice_label}} – {{project_name}}',
      en: 'Invoice: {{invoice_label}} – {{project_name}}',
    },
    bodyHtml: {
      hu: () => `
<h2 style="margin:0 0 20px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Számla</h2>
<p style="margin:0 0 16px;font-size:15px;color:${C.inkMid};line-height:1.6;">Kedves <strong style="color:${C.ink};">{{client_name}}</strong>!</p>
<p style="margin:0 0 20px;font-size:14px;color:${C.inkMute};line-height:1.7;">Csatolva megtalálja a(z) <strong style="color:${C.ink};">{{project_name}}</strong> projekthez kiállított <strong style="color:${C.ink};">{{invoice_label}}</strong> tárgyú számlát (<strong>{{invoice_amount}}</strong>).</p>
<p style="margin:0 0 28px;font-size:14px;color:${C.inkMute};line-height:1.7;">Kérdés esetén kérjük, forduljon hozzánk bizalommal!</p>
<p style="margin:0;font-size:14px;color:${C.ink};font-weight:700;">{{sender_name}}</p>`,
      de: () => `
<h2 style="margin:0 0 20px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Rechnung</h2>
<p style="margin:0 0 16px;font-size:15px;color:${C.inkMid};line-height:1.6;">Sehr geehrte/r <strong style="color:${C.ink};">{{client_name}}</strong>,</p>
<p style="margin:0 0 20px;font-size:14px;color:${C.inkMute};line-height:1.7;">anbei erhalten Sie die Rechnung <strong style="color:${C.ink};">{{invoice_label}}</strong> (<strong>{{invoice_amount}}</strong>) für das Projekt <strong style="color:${C.ink};">{{project_name}}</strong>.</p>
<p style="margin:0 0 28px;font-size:14px;color:${C.inkMute};line-height:1.7;">Bei Fragen stehen wir Ihnen gerne zur Verfügung!</p>
<p style="margin:0;font-size:14px;color:${C.ink};font-weight:700;">{{sender_name}}</p>`,
      en: () => `
<h2 style="margin:0 0 20px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Invoice</h2>
<p style="margin:0 0 16px;font-size:15px;color:${C.inkMid};line-height:1.6;">Dear <strong style="color:${C.ink};">{{client_name}}</strong>,</p>
<p style="margin:0 0 20px;font-size:14px;color:${C.inkMute};line-height:1.7;">Please find attached invoice <strong style="color:${C.ink};">{{invoice_label}}</strong> (<strong>{{invoice_amount}}</strong>) for project <strong style="color:${C.ink};">{{project_name}}</strong>.</p>
<p style="margin:0 0 28px;font-size:14px;color:${C.inkMute};line-height:1.7;">If you have any questions, please don't hesitate to get in touch!</p>
<p style="margin:0;font-size:14px;color:${C.ink};font-weight:700;">{{sender_name}}</p>`,
    },
  },

  offer_sent: {
    subject: {
      hu: 'Árajánlat: {{offer_title}}',
      de: 'Angebot: {{offer_title}}',
      en: 'Quote: {{offer_title}}',
    },
    bodyHtml: {
      hu: () => `
<h2 style="margin:0 0 20px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Árajánlat</h2>
<p style="margin:0 0 16px;font-size:15px;color:${C.inkMid};line-height:1.6;">Kedves <strong style="color:${C.ink};">{{client_name}}</strong>!</p>
<p style="margin:0 0 20px;font-size:14px;color:${C.inkMute};line-height:1.7;">Az alábbiakban megtalálja a(z) <strong style="color:${C.ink};">{{offer_title}}</strong> tárgyú árajánlatot.</p>
{{offer_summary_html}}
<p style="margin:24px 0 8px;font-size:14px;color:${C.inkMute};line-height:1.7;">Az ajánlatot PDF-ben csatolva is megtalálja ebben az e-mailben.</p>
<p style="margin:0 0 28px;font-size:14px;color:${C.inkMute};line-height:1.7;">Kérdés esetén kérjük, forduljon hozzánk bizalommal!</p>
<p style="margin:0;font-size:14px;color:${C.ink};font-weight:700;">{{sender_name}}</p>`,
      de: () => `
<h2 style="margin:0 0 20px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Angebot</h2>
<p style="margin:0 0 16px;font-size:15px;color:${C.inkMid};line-height:1.6;">Sehr geehrte/r <strong style="color:${C.ink};">{{client_name}}</strong>,</p>
<p style="margin:0 0 20px;font-size:14px;color:${C.inkMute};line-height:1.7;">im Folgenden finden Sie das Angebot <strong style="color:${C.ink};">{{offer_title}}</strong>.</p>
{{offer_summary_html}}
<p style="margin:24px 0 8px;font-size:14px;color:${C.inkMute};line-height:1.7;">Das Angebot finden Sie auch als PDF-Anhang in dieser E-Mail.</p>
<p style="margin:0 0 28px;font-size:14px;color:${C.inkMute};line-height:1.7;">Bei Fragen stehen wir Ihnen gerne zur Verfügung!</p>
<p style="margin:0;font-size:14px;color:${C.ink};font-weight:700;">{{sender_name}}</p>`,
      en: () => `
<h2 style="margin:0 0 20px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Quote</h2>
<p style="margin:0 0 16px;font-size:15px;color:${C.inkMid};line-height:1.6;">Dear <strong style="color:${C.ink};">{{client_name}}</strong>,</p>
<p style="margin:0 0 20px;font-size:14px;color:${C.inkMute};line-height:1.7;">Please find below the quote for <strong style="color:${C.ink};">{{offer_title}}</strong>.</p>
{{offer_summary_html}}
<p style="margin:24px 0 8px;font-size:14px;color:${C.inkMute};line-height:1.7;">You will also find the quote attached as a PDF to this email.</p>
<p style="margin:0 0 28px;font-size:14px;color:${C.inkMute};line-height:1.7;">If you have any questions, please don't hesitate to get in touch!</p>
<p style="margin:0;font-size:14px;color:${C.ink};font-weight:700;">{{sender_name}}</p>`,
    },
  },

  member_removed: {
    subject: {
      hu: 'Eltávolítottak a(z) {{collective_name}} kollektívából',
      de: 'Sie wurden aus dem Kollektiv {{collective_name}} entfernt',
      en: 'You have been removed from {{collective_name}}',
    },
    bodyHtml: {
      hu: () => `
<h2 style="margin:0 0 16px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Eltávolítás a kollektívából</h2>
<p style="margin:0 0 16px;font-size:15px;color:${C.inkMid};line-height:1.6;"><strong style="color:${C.ink};">{{owner_name}}</strong> eltávolított a(z) <strong style="color:${C.ink};">{{collective_name}}</strong> kollektívából.</p>
<p style="margin:0;font-size:14px;color:${C.inkMute};line-height:1.6;">Többé nem férsz hozzá a kollektíva projektjeihez és dokumentumaihoz. Ha ez tévedés volt, vedd fel a kapcsolatot a tulajdonossal.</p>`,
      de: () => `
<h2 style="margin:0 0 16px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Aus Kollektiv entfernt</h2>
<p style="margin:0 0 16px;font-size:15px;color:${C.inkMid};line-height:1.6;"><strong style="color:${C.ink};">{{owner_name}}</strong> hat Sie aus dem Kollektiv <strong style="color:${C.ink};">{{collective_name}}</strong> entfernt.</p>
<p style="margin:0;font-size:14px;color:${C.inkMute};line-height:1.6;">Sie haben keinen Zugriff mehr auf die Projekte. Wenden Sie sich bei Fragen an den Eigentümer.</p>`,
      en: () => `
<h2 style="margin:0 0 16px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Removed from collective</h2>
<p style="margin:0 0 16px;font-size:15px;color:${C.inkMid};line-height:1.6;"><strong style="color:${C.ink};">{{owner_name}}</strong> has removed you from <strong style="color:${C.ink};">{{collective_name}}</strong>.</p>
<p style="margin:0;font-size:14px;color:${C.inkMute};line-height:1.6;">You no longer have access to the collective's projects. Contact the owner if this was a mistake.</p>`,
    },
  },

  member_blocked: {
    subject: {
      hu: 'Kitiltottak a(z) {{collective_name}} kollektívából',
      de: 'Sie wurden aus dem Kollektiv {{collective_name}} gesperrt',
      en: 'You have been blocked from {{collective_name}}',
    },
    bodyHtml: {
      hu: () => `
<h2 style="margin:0 0 16px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Hozzáférés letiltva</h2>
<p style="margin:0 0 16px;font-size:15px;color:${C.inkMid};line-height:1.6;"><strong style="color:${C.ink};">{{owner_name}}</strong> letiltotta a hozzáférésedet a(z) <strong style="color:${C.ink};">{{collective_name}}</strong> kollektívához.</p>
<p style="margin:0;font-size:14px;color:${C.inkMute};line-height:1.6;">Ha úgy gondolod, hogy ez tévedés volt, vedd fel a kapcsolatot a kollektíva tulajdonosával.</p>`,
      de: () => `
<h2 style="margin:0 0 16px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Zugriff gesperrt</h2>
<p style="margin:0 0 16px;font-size:15px;color:${C.inkMid};line-height:1.6;"><strong style="color:${C.ink};">{{owner_name}}</strong> hat Ihren Zugriff auf das Kollektiv <strong style="color:${C.ink};">{{collective_name}}</strong> gesperrt.</p>
<p style="margin:0;font-size:14px;color:${C.inkMute};line-height:1.6;">Wenden Sie sich bei Fragen an den Eigentümer des Kollektivs.</p>`,
      en: () => `
<h2 style="margin:0 0 16px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Access blocked</h2>
<p style="margin:0 0 16px;font-size:15px;color:${C.inkMid};line-height:1.6;"><strong style="color:${C.ink};">{{owner_name}}</strong> has blocked your access to <strong style="color:${C.ink};">{{collective_name}}</strong>.</p>
<p style="margin:0;font-size:14px;color:${C.inkMute};line-height:1.6;">If you believe this was a mistake, please contact the collective owner.</p>`,
    },
  },

  member_unblocked: {
    subject: {
      hu: 'Újra hozzáférésed van: {{collective_name}}',
      de: 'Ihr Zugriff wurde wiederhergestellt: {{collective_name}}',
      en: 'Your access has been restored: {{collective_name}}',
    },
    bodyHtml: {
      hu: (APP) => `
<h2 style="margin:0 0 16px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Hozzáférés visszaállítva</h2>
<p style="margin:0 0 16px;font-size:15px;color:${C.inkMid};line-height:1.6;"><strong style="color:${C.ink};">{{owner_name}}</strong> feloldotta a hozzáférésedet a(z) <strong style="color:${C.ink};">{{collective_name}}</strong> kollektívához.</p>
<p style="margin:0 0 24px;font-size:14px;color:${C.inkMute};line-height:1.7;">Újra hozzáférhetsz a kollektíva projektjeihez és dokumentumaihoz.</p>
${BTN(C.green, '#fff', '{{app_url}}', 'Belépés az alkalmazásba →')}`,
      de: () => `
<h2 style="margin:0 0 16px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Zugriff wiederhergestellt</h2>
<p style="margin:0 0 16px;font-size:15px;color:${C.inkMid};line-height:1.6;"><strong style="color:${C.ink};">{{owner_name}}</strong> hat Ihren Zugriff auf <strong style="color:${C.ink};">{{collective_name}}</strong> wiederhergestellt.</p>
<p style="margin:0 0 24px;font-size:14px;color:${C.inkMute};line-height:1.7;">Sie haben wieder Zugriff auf die Projekte und Dokumente.</p>
${BTN(C.green, '#fff', '{{app_url}}', 'Zur App →')}`,
      en: () => `
<h2 style="margin:0 0 16px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Access restored</h2>
<p style="margin:0 0 16px;font-size:15px;color:${C.inkMid};line-height:1.6;"><strong style="color:${C.ink};">{{owner_name}}</strong> has restored your access to <strong style="color:${C.ink};">{{collective_name}}</strong>.</p>
<p style="margin:0 0 24px;font-size:14px;color:${C.inkMute};line-height:1.7;">You can once again access the collective's projects and documents.</p>
${BTN(C.green, '#fff', '{{app_url}}', 'Open the app →')}`,
    },
  },

  trial_expiry_7: {
    subject: {
      hu: 'Próbaidőszakod 7 nap múlva lejár',
      de: 'Dein Testzeitraum läuft in 7 Tagen ab',
      en: 'Your trial ends in 7 days',
    },
    bodyHtml: {
      hu: (APP) => `
<h2 style="margin:0 0 8px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Még 7 nap van hátra</h2>
<p style="margin:0 0 20px;font-size:15px;color:${C.inkMid};line-height:1.6;">
  Szia <strong style="color:${C.ink};">{{display_name}}</strong>!
</p>
<p style="margin:0 0 20px;font-size:14px;color:${C.inkMute};line-height:1.7;">
  A(z) <strong>${APP}</strong> próbaidőszakod <strong style="color:${C.ink};">{{trial_ends_date}}</strong>-án lejár. Ha szeretnéd megtartani a szerkesztési jogokat és a prémium funkciókat, érdemes most frissíteni.
</p>
${BTN(C.amber, '#fff', '{{upgrade_url}}', 'Prémiumra váltás →')}
${divider()}
<p style="margin:0;font-size:12px;color:${C.inkMute};line-height:1.6;">Ha nem frissítesz, az ingyenes csomagra kerülsz — a meglévő adataid megmaradnak, de szerkesztési lehetőségeid korlátozottakká válnak.</p>`,

      de: (APP) => `
<h2 style="margin:0 0 8px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Noch 7 Tage</h2>
<p style="margin:0 0 20px;font-size:15px;color:${C.inkMid};line-height:1.6;">
  Hallo <strong style="color:${C.ink};">{{display_name}}</strong>!
</p>
<p style="margin:0 0 20px;font-size:14px;color:${C.inkMute};line-height:1.7;">
  Dein Testzeitraum bei <strong>${APP}</strong> endet am <strong style="color:${C.ink};">{{trial_ends_date}}</strong>. Um Bearbeitungsrechte und Premium-Funktionen zu behalten, empfehlen wir jetzt ein Upgrade.
</p>
${BTN(C.amber, '#fff', '{{upgrade_url}}', 'Auf Premium upgraden →')}
${divider()}
<p style="margin:0;font-size:12px;color:${C.inkMute};line-height:1.6;">Falls du kein Upgrade durchführst, wechselst du zum kostenlosen Tarif — deine Daten bleiben erhalten, die Bearbeitungsmöglichkeiten werden jedoch eingeschränkt.</p>`,

      en: (APP) => `
<h2 style="margin:0 0 8px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">7 days left</h2>
<p style="margin:0 0 20px;font-size:15px;color:${C.inkMid};line-height:1.6;">
  Hi <strong style="color:${C.ink};">{{display_name}}</strong>!
</p>
<p style="margin:0 0 20px;font-size:14px;color:${C.inkMute};line-height:1.7;">
  Your <strong>${APP}</strong> trial ends on <strong style="color:${C.ink};">{{trial_ends_date}}</strong>. To keep your editing rights and premium features, consider upgrading now.
</p>
${BTN(C.amber, '#fff', '{{upgrade_url}}', 'Upgrade to Premium →')}
${divider()}
<p style="margin:0;font-size:12px;color:${C.inkMute};line-height:1.6;">If you don't upgrade, you'll move to the Free plan — your data stays safe, but editing capabilities will be limited.</p>`,
    },
  },

  trial_expiry_3: {
    subject: {
      hu: 'Próbaidőszakod 3 nap múlva lejár',
      de: 'Dein Testzeitraum läuft in 3 Tagen ab',
      en: 'Your trial ends in 3 days',
    },
    bodyHtml: {
      hu: (APP) => `
<h2 style="margin:0 0 8px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Már csak 3 nap!</h2>
<p style="margin:0 0 20px;font-size:15px;color:${C.inkMid};line-height:1.6;">
  Szia <strong style="color:${C.ink};">{{display_name}}</strong>!
</p>
${infoBox(C.amber, C.amberLight, `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`, `A próbaidőszakod <strong>{{trial_ends_date}}</strong>-án lejár — 3 nap múlva.`)}
<p style="margin:0 0 20px;font-size:14px;color:${C.inkMute};line-height:1.7;">
  Ne veszítsd el a hozzáférést! Válts Prémiumra, és folytasd megszakítás nélkül.
</p>
${BTN(C.amber, '#fff', '{{upgrade_url}}', 'Prémiumra váltás →')}`,

      de: (APP) => `
<h2 style="margin:0 0 8px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Nur noch 3 Tage!</h2>
<p style="margin:0 0 20px;font-size:15px;color:${C.inkMid};line-height:1.6;">
  Hallo <strong style="color:${C.ink};">{{display_name}}</strong>!
</p>
${infoBox(C.amber, C.amberLight, `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`, `Dein Testzeitraum endet am <strong>{{trial_ends_date}}</strong> — in 3 Tagen.`)}
<p style="margin:0 0 20px;font-size:14px;color:${C.inkMute};line-height:1.7;">
  Verliere keinen Zugriff! Jetzt upgraden und nahtlos weitermachen.
</p>
${BTN(C.amber, '#fff', '{{upgrade_url}}', 'Auf Premium upgraden →')}`,

      en: (APP) => `
<h2 style="margin:0 0 8px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Only 3 days left!</h2>
<p style="margin:0 0 20px;font-size:15px;color:${C.inkMid};line-height:1.6;">
  Hi <strong style="color:${C.ink};">{{display_name}}</strong>!
</p>
${infoBox(C.amber, C.amberLight, `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`, `Your trial ends on <strong>{{trial_ends_date}}</strong> — 3 days from now.`)}
<p style="margin:0 0 20px;font-size:14px;color:${C.inkMute};line-height:1.7;">
  Don't lose access! Upgrade now and continue without interruption.
</p>
${BTN(C.amber, '#fff', '{{upgrade_url}}', 'Upgrade to Premium →')}`,
    },
  },

  trial_expiry_1: {
    subject: {
      hu: 'Holnap lejár a próbaidőszakod',
      de: 'Dein Testzeitraum endet morgen',
      en: 'Your trial ends tomorrow',
    },
    bodyHtml: {
      hu: (APP) => `
<h2 style="margin:0 0 8px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Holnap lejár!</h2>
<p style="margin:0 0 20px;font-size:15px;color:${C.inkMid};line-height:1.6;">
  Szia <strong style="color:${C.ink};">{{display_name}}</strong>!
</p>
${infoBox(C.red, C.redLight, `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`, `A próbaidőszakod <strong>holnap, {{trial_ends_date}}</strong>-án lejár.`)}
<p style="margin:0 0 20px;font-size:14px;color:${C.inkMute};line-height:1.7;">
  Ez az utolsó figyelmeztetés. Ha ma frissítesz, minden megszakítás nélkül folytatódik.
</p>
${BTN(C.red, '#fff', '{{upgrade_url}}', 'Prémiumra váltás most →')}`,

      de: (APP) => `
<h2 style="margin:0 0 8px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Morgen ist es vorbei!</h2>
<p style="margin:0 0 20px;font-size:15px;color:${C.inkMid};line-height:1.6;">
  Hallo <strong style="color:${C.ink};">{{display_name}}</strong>!
</p>
${infoBox(C.red, C.redLight, `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`, `Dein Testzeitraum endet <strong>morgen, {{trial_ends_date}}</strong>.`)}
<p style="margin:0 0 20px;font-size:14px;color:${C.inkMute};line-height:1.7;">
  Dies ist die letzte Erinnerung. Jetzt upgraden — kein Unterbruch, alles bleibt erhalten.
</p>
${BTN(C.red, '#fff', '{{upgrade_url}}', 'Jetzt auf Premium upgraden →')}`,

      en: (APP) => `
<h2 style="margin:0 0 8px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Last day tomorrow!</h2>
<p style="margin:0 0 20px;font-size:15px;color:${C.inkMid};line-height:1.6;">
  Hi <strong style="color:${C.ink};">{{display_name}}</strong>!
</p>
${infoBox(C.red, C.redLight, `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`, `Your trial ends <strong>tomorrow, {{trial_ends_date}}</strong>.`)}
<p style="margin:0 0 20px;font-size:14px;color:${C.inkMute};line-height:1.7;">
  This is your last reminder. Upgrade today — no interruption, everything stays intact.
</p>
${BTN(C.red, '#fff', '{{upgrade_url}}', 'Upgrade to Premium now →')}`,
    },
  },

  trial_expiry_0: {
    subject: {
      hu: 'Próbaidőszakod ma lejárt',
      de: 'Dein Testzeitraum ist heute abgelaufen',
      en: 'Your trial ended today',
    },
    bodyHtml: {
      hu: (APP) => `
<h2 style="margin:0 0 8px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">A próbaidőszakod lejárt</h2>
<p style="margin:0 0 20px;font-size:15px;color:${C.inkMid};line-height:1.6;">
  Szia <strong style="color:${C.ink};">{{display_name}}</strong>!
</p>
<p style="margin:0 0 20px;font-size:14px;color:${C.inkMute};line-height:1.7;">
  A 14 napos próbaidőszakod ma lejárt. Visszakerültél az ingyenes csomagba — az összes adatod megmarad, de a szerkesztési lehetőségeid korlátozottakká váltak.
</p>
${infoBox(C.navyLight, '#EEF2FF', `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`, 'Válts Prémiumra, és azonnal visszakapod a teljes hozzáférést — minden megszakítás nélkül.')}
${BTN(C.navyLight, '#fff', '{{upgrade_url}}', 'Prémiumra váltás →')}`,

      de: (APP) => `
<h2 style="margin:0 0 8px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Dein Testzeitraum ist abgelaufen</h2>
<p style="margin:0 0 20px;font-size:15px;color:${C.inkMid};line-height:1.6;">
  Hallo <strong style="color:${C.ink};">{{display_name}}</strong>!
</p>
<p style="margin:0 0 20px;font-size:14px;color:${C.inkMute};line-height:1.7;">
  Dein 14-tägiger Testzeitraum ist heute abgelaufen. Du bist jetzt im kostenlosen Tarif — alle Daten sind erhalten, aber die Bearbeitungsmöglichkeiten sind eingeschränkt.
</p>
${infoBox(C.navyLight, '#EEF2FF', `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`, 'Upgrade auf Premium und erhalte sofort wieder vollen Zugriff — ohne Unterbrechung.')}
${BTN(C.navyLight, '#fff', '{{upgrade_url}}', 'Auf Premium upgraden →')}`,

      en: (APP) => `
<h2 style="margin:0 0 8px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Your trial has ended</h2>
<p style="margin:0 0 20px;font-size:15px;color:${C.inkMid};line-height:1.6;">
  Hi <strong style="color:${C.ink};">{{display_name}}</strong>!
</p>
<p style="margin:0 0 20px;font-size:14px;color:${C.inkMute};line-height:1.7;">
  Your 14-day trial ended today. You're now on the Free plan — all your data is safe, but editing capabilities are now limited.
</p>
${infoBox(C.navyLight, '#EEF2FF', `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`, 'Upgrade to Premium and get full access back immediately — no interruption.')}
${BTN(C.navyLight, '#fff', '{{upgrade_url}}', 'Upgrade to Premium →')}`,
    },
  },

  collective_created: {
    subject: {
      hu: 'Kollektívád létrejött: {{collective_name}}',
      de: 'Ihr Kollektiv wurde erstellt: {{collective_name}}',
      en: 'Your collective has been created: {{collective_name}}',
    },
    bodyHtml: {
      hu: () => `
<h2 style="margin:0 0 16px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Kollektíva létrehozva</h2>
<p style="margin:0 0 16px;font-size:15px;color:${C.inkMid};line-height:1.6;">Szia <strong style="color:${C.ink};">{{owner_name}}</strong>!</p>
<p style="margin:0 0 24px;font-size:14px;color:${C.inkMute};line-height:1.7;">Sikeresen létrehoztad a(z) <strong style="color:${C.ink};">{{collective_name}}</strong> kollektívát. Már meghívhatod a csapattagjaidat, és közösen dolgozhattok a projektjeiteken.</p>
${BTN(C.navy, '#fff', '{{manage_url}}', 'Kollektíva kezelése →')}`,
      de: () => `
<h2 style="margin:0 0 16px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Kollektiv erstellt</h2>
<p style="margin:0 0 16px;font-size:15px;color:${C.inkMid};line-height:1.6;">Hallo <strong style="color:${C.ink};">{{owner_name}}</strong>!</p>
<p style="margin:0 0 24px;font-size:14px;color:${C.inkMute};line-height:1.7;">Sie haben das Kollektiv <strong style="color:${C.ink};">{{collective_name}}</strong> erfolgreich erstellt.</p>
${BTN(C.navy, '#fff', '{{manage_url}}', 'Kollektiv verwalten →')}`,
      en: () => `
<h2 style="margin:0 0 16px;font-size:22px;font-weight:800;color:${C.ink};letter-spacing:-0.02em;">Collective created</h2>
<p style="margin:0 0 16px;font-size:15px;color:${C.inkMid};line-height:1.6;">Hello <strong style="color:${C.ink};">{{owner_name}}</strong>!</p>
<p style="margin:0 0 24px;font-size:14px;color:${C.inkMute};line-height:1.7;">You have successfully created the collective <strong style="color:${C.ink};">{{collective_name}}</strong>.</p>
${BTN(C.navy, '#fff', '{{manage_url}}', 'Manage collective →')}`,
    },
  },

};
