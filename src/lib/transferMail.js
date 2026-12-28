// Mails about moving a document into a team: the team owner hears of a request,
// the sender hears of the answer. A rejected or unanswered request changes nothing.
import { sendEmail } from '@/lib/email';
import { logAudit } from '@/lib/audit';
import { wrapEmail } from '@/lib/emailTemplates';
import { C, BTN } from '@/lib/emailTemplatesI18n';
import { escapeHtml } from '@/lib/escapeHtml';
import { globalRateLimit } from '@/lib/rateLimitGlobal';

const TEXT = {
  hu: {
    requested: ['Áthelyezési kérelem vár rád', '{from} a(z) „{doc}” projektet szeretné átadni a(z) {team} csapatnak. Fogadd el vagy utasítsd el a csapat oldalán. 7 nap után a kérelem lejár. Az ügyfél adatai nem kerülnek át: elfogadás után vedd fel újra az ügyfelet.'],
    accepted: ['Elfogadták az áthelyezési kérelmedet', 'A(z) „{doc}” teljes projektje mostantól a(z) {team} csapaté.'],
    rejected: ['Elutasították az áthelyezési kérelmedet', 'A(z) „{doc}” projekt nem került át a(z) {team} csapathoz. Nálad marad, változatlanul.'],
    expired: ['Lejárt az áthelyezési kérelmed', 'A(z) „{doc}” projektre 7 napig nem érkezett válasz. Nálad marad, változatlanul.'],
    button: 'Megnyitás',
  },
  de: {
    requested: ['Eine Übergabe-Anfrage wartet auf dich', '{from} möchte das Projekt „{doc}“ an das Team {team} übergeben. Nimm die Anfrage auf der Teamseite an oder lehne sie ab. Nach 7 Tagen verfällt sie. Kundendaten werden nicht übertragen: Lege den Kunden nach der Annahme neu an.'],
    accepted: ['Deine Übergabe-Anfrage wurde angenommen', 'Das ganze Projekt „{doc}“ gehört jetzt dem Team {team}.'],
    rejected: ['Deine Übergabe-Anfrage wurde abgelehnt', '„{doc}“ wurde nicht an das Team {team} übergeben. Es bleibt unverändert bei dir.'],
    expired: ['Deine Übergabe-Anfrage ist verfallen', 'Auf „{doc}“ kam 7 Tage lang keine Antwort. Es bleibt unverändert bei dir.'],
    button: 'Öffnen',
  },
  en: {
    requested: ['A transfer request is waiting for you', '{from} would like to hand the project "{doc}" to the team {team}. Accept or reject it on the team page. It expires after 7 days. Client details do not come with it: add the client again after accepting.'],
    accepted: ['Your transfer request was accepted', 'The whole project "{doc}" now belongs to the team {team}.'],
    rejected: ['Your transfer request was rejected', '"{doc}" was not moved to the team {team}. It stays with you, unchanged.'],
    expired: ['Your transfer request expired', 'Nobody answered about "{doc}" for 7 days. It stays with you, unchanged.'],
    button: 'Open',
  },
};

const PATH = { project: 'projektek', quote: 'ajanlatok', survey: 'felmeres' };

export function transferMail(kind, locale, { doc, team, from, url }) {
  const t = TEXT[locale] || TEXT.hu;
  const [subject, body] = t[kind];
  const values = { doc, team, from };
  const text = body.replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ''));
  return {
    subject,
    html: wrapEmail(`<p style="margin:0 0 24px;font-size:15px;color:${C.inkMid};line-height:1.6;">${escapeHtml(text)}</p>${BTN(C.ink, C.white, url, t.button)}`, subject, locale),
  };
}

async function send(admin, userId, kind, values) {
  const [{ data: profile }, { data: auth }] = await Promise.all([
    admin.from('profiles').select('locale').eq('id', userId).maybeSingle(),
    admin.auth.admin.getUserById(userId),
  ]);
  if (!auth?.user?.email) return;
  const locale = profile?.locale || 'hu';
  await sendEmail({ to: auth.user.email, ...transferMail(kind, locale, values), userId, templateKey: `transfer_${kind}`, locale });
}

/**
 * kind: 'requested' goes to the team owner; 'accepted' | 'rejected' | 'expired' to the sender.
 * The request is already stored, so a failed mail is logged and never fails the call.
 */
export async function notifyTransfer(admin, kind, request) {
  const { from_user_id: fromId, collective_id: collectiveId, document_type: type, document_id: documentId } = request;
  try {
    // Sending and withdrawing again and again must not flood the team owner
    if (kind === 'requested' && !(await globalRateLimit(`transfer-mail:${fromId}`, { limit: 10, windowSec: 3600 })).allowed) return;
    const [{ data: team }, { data: owner }, { data: sender }] = await Promise.all([
      admin.from('collectives').select('name').eq('id', collectiveId).maybeSingle(),
      admin.from('collective_members').select('user_id').eq('collective_id', collectiveId).eq('role', 'owner').eq('status', 'active').maybeSingle(),
      admin.from('profiles').select('display_name').eq('id', fromId).maybeSingle(),
    ]);
    const to = kind === 'requested' ? owner?.user_id : fromId;
    if (!to) return;
    const base = process.env.NEXT_PUBLIC_APP_URL || '';
    await send(admin, to, kind, {
      doc: request.document_title, team: team?.name || '', from: sender?.display_name || '',
      url: kind === 'requested' ? `${base}/kollektivak` : `${base}/${PATH[type]}/${documentId}`,
    });
  } catch (err) {
    await logAudit({ entityId: collectiveId, userId: fromId, userName: 'system', action: 'Transfer mail failed', targetType: type, targetId: documentId, details: { kind, error: err.message } });
  }
}
