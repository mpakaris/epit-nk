import { escapeHtml } from '@/lib/escapeHtml';
import { fetchStoredFile } from '@/lib/storedFile';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail } from '@/lib/email';
import { wrapEmail, buildPortalCtaHtml, fillTemplate } from '@/lib/emailTemplates';
import { logAudit } from '@/lib/audit';
import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { checkReadOnly } from '@/lib/readOnlyGuard';
import { invoiceBucketPath } from '@/lib/invoiceFile';

export async function POST(request, { params }) {
  const { id } = await params;

  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const { allowed: rl } = await globalRateLimit(`invoice-send:${user.id}`, { limit: 20, windowSec: 3600 });
  if (!rl) return Response.json({ error: 'Túl sok kérés. Kérjük, próbáld újra később.' }, { status: 429 });

  const admin = createAdminClient();
  const [{ data: profile }, { data: invoice }] = await Promise.all([
    admin.from('profiles').select('role, display_name, locale, bank_account, bank_name, iban').eq('id', user.id).single(),
    admin.from('invoices')
      .select('id, project_id, value_huf, description, invoice_number, payment_type, fizetesi_datum, keltes_datum, is_approved, image_url, storage_path')
      .eq('id', id).is('deleted_at', null).single(),
  ]);
  if (!profile || !invoice) return Response.json({ error: 'Nem található' }, { status: 404 });

  const { data: project } = await admin.from('projects')
    .select('id, owner_id, created_by, collective_id, name, status, client_id')
    .eq('id', invoice.project_id).is('deleted_at', null).single();
  if (!project) return Response.json({ error: 'Projekt nem található' }, { status: 404 });
  if (project.status === 'closed' || project.status === 'expired')
    return Response.json({ error: 'Lezárt projekthez nem lehet számlát küldeni.' }, { status: 423 });

  if (profile.role !== 'superadmin') {
    const isOwner = project.owner_id === user.id || project.created_by === user.id;
    let isKollektivOwner = false;
    if (!isOwner && project.collective_id) {
      const { data: mem } = await admin.from('collective_members').select('role')
        .eq('collective_id', project.collective_id).eq('user_id', user.id).eq('status', 'active').maybeSingle();
      isKollektivOwner = mem?.role === 'owner';
    }
    if (!isOwner && !isKollektivOwner)
      return Response.json({ error: 'Csak a projekt tulajdonosa küldhet számlát.' }, { status: 403 });
  }

  const readOnly = await checkReadOnly(admin, 'projects', project.id, profile.role);
  if (readOnly) return readOnly;

  if (invoice.is_approved === false)
    return Response.json({ error: 'A számla még nincs jóváhagyva.' }, { status: 403 });

  const body = await request.json().catch(() => ({}));
  const isPreview    = body.preview === true;
  const customMessage = typeof body.custom_message === 'string' ? body.custom_message.trim() : '';
  const toEmailOverride = typeof body.to_email === 'string' ? body.to_email.trim() : null;

  let recipientEmail = toEmailOverride;
  let recipientName  = '';

  if (project.client_id) {
    const { data: client } = await admin.from('clients').select('name, email').eq('id', project.client_id).is('deleted_at', null).single();
    recipientName  = client?.name || '';
    if (!recipientEmail) recipientEmail = client?.email || null;
  }
  if (!recipientEmail && !isPreview)
    return Response.json({ error: 'Nincs megadva email-cím. Rendelj ügyfelet a projekthez, vagy add meg kézzel.' }, { status: 400 });

  const locale   = profile.locale || 'hu';
  const rawAppUrl = process.env.NEXT_PUBLIC_APP_URL || '';
  const appUrl   = rawAppUrl.includes('localhost') ? 'https://okosszaki.hu' : (rawAppUrl || 'https://okosszaki.hu');
  const portalUrl = `${appUrl}/portal?email=${encodeURIComponent(recipientEmail || 'preview@example.com')}&lang=${locale}`;

  const fmt = (n) => Number(n).toLocaleString('hu-HU') + ' Ft';

  const PAYMENT_TYPE_LABELS = {
    hu: { eloleg: 'Előleg', vegszamla: 'Végszámla', reszlet: 'Részlet', other: 'Számla' },
    de: { eloleg: 'Anzahlung', vegszamla: 'Schlussrechnung', reszlet: 'Teilrechnung', other: 'Rechnung' },
    en: { eloleg: 'Advance', vegszamla: 'Final Invoice', reszlet: 'Instalment', other: 'Invoice' },
  };
  const ptLabels   = PAYMENT_TYPE_LABELS[locale] || PAYMENT_TYPE_LABELS.hu;
  const invoiceLabel = invoice.payment_type ? (ptLabels[invoice.payment_type] || ptLabels.other) : (ptLabels.other);

  // Build invoice metadata table rows
  const dateStr = (d) => d ? new Date(d).toLocaleDateString('hu-HU', { year: 'numeric', month: 'long', day: 'numeric' }) : null;
  const META_LABELS = {
    hu: { number: 'Számlaszám', keltes: 'Kelt', teljesites: 'Teljesítés', fizetesi: 'Fizetési határidő' },
    de: { number: 'Rechnungsnummer', keltes: 'Ausgestellt', teljesites: 'Leistungsdatum', fizetesi: 'Fälligkeit' },
    en: { number: 'Invoice No.', keltes: 'Issued', teljesites: 'Performed', fizetesi: 'Due date' },
  };
  const ml = META_LABELS[locale] || META_LABELS.hu;
  const AMOUNT_LABEL = { hu: 'Fizetendő összeg', de: 'Zu zahlender Betrag', en: 'Amount due' };
  const BANK_LABEL   = { hu: 'Bankszámlaszám', de: 'Bankkontonummer', en: 'Bank account' };
  const BANK_NAME_LABEL = { hu: 'Bank', de: 'Bank', en: 'Bank' };
  const IBAN_LABEL   = { hu: 'IBAN', de: 'IBAN', en: 'IBAN' };

  const metaRows = [
    invoice.invoice_number ? `<tr><td style="padding:6px 0;color:#6B7080;width:170px;font-size:13px">${ml.number}</td><td style="padding:6px 0;font-weight:600;font-size:13px">${escapeHtml(invoice.invoice_number)}</td></tr>` : '',
    `<tr><td style="padding:6px 0;color:#6B7080;font-size:13px">${AMOUNT_LABEL[locale] || AMOUNT_LABEL.hu}</td><td style="padding:6px 0;font-weight:700;font-size:15px;color:#0E1116">${fmt(invoice.value_huf)}</td></tr>`,
    invoice.fizetesi_datum ? `<tr><td style="padding:6px 0;color:#6B7080;font-size:13px">${ml.fizetesi}</td><td style="padding:6px 0;font-weight:600;font-size:13px">${dateStr(invoice.fizetesi_datum)}</td></tr>` : '',
    invoice.keltes_datum   ? `<tr><td style="padding:6px 0;color:#6B7080;font-size:13px">${ml.keltes}</td><td style="padding:6px 0;font-weight:600;font-size:13px">${dateStr(invoice.keltes_datum)}</td></tr>` : '',
    profile.bank_account   ? `<tr><td style="padding:6px 0;color:#6B7080;font-size:13px">${BANK_LABEL[locale] || BANK_LABEL.hu}</td><td style="padding:6px 0;font-weight:600;font-size:13px;font-family:monospace">${escapeHtml(profile.bank_account)}</td></tr>` : '',
    profile.bank_name      ? `<tr><td style="padding:6px 0;color:#6B7080;font-size:13px">${BANK_NAME_LABEL[locale] || BANK_NAME_LABEL.hu}</td><td style="padding:6px 0;font-weight:600;font-size:13px">${escapeHtml(profile.bank_name)}</td></tr>` : '',
    profile.iban           ? `<tr><td style="padding:6px 0;color:#6B7080;font-size:13px">${IBAN_LABEL[locale] || IBAN_LABEL.hu}</td><td style="padding:6px 0;font-weight:600;font-size:13px;font-family:monospace">${escapeHtml(profile.iban)}</td></tr>` : '',
  ].filter(Boolean).join('');
  const metaBlock = `<table style="width:100%;border-collapse:collapse;margin:16px 0 20px;border:1px solid #E5E3DC;border-radius:8px;overflow:hidden">${metaRows}</table>`;

  const customMessageBlock = customMessage
    ? `<div style="margin:16px 0 20px;padding:14px 16px;border-left:3px solid #263248;background:#F8F9FA;border-radius:0 8px 8px 0"><p style="margin:0;font-size:14px;color:#3A3F4A;line-height:1.7;white-space:pre-wrap">${customMessage.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p></div>`
    : '';

  const SUBJECTS = {
    hu: `Számla: ${invoiceLabel} – ${project.name}`,
    de: `Rechnung: ${invoiceLabel} – ${project.name}`,
    en: `Invoice: ${invoiceLabel} – ${project.name}`,
  };
  const subject = SUBJECTS[locale] || SUBJECTS.hu;

  const BODY_INTRO = {
    hu: (cn) => `<h2 style="margin:0 0 20px;font-size:22px;font-weight:800;color:#0E1116;letter-spacing:-0.02em;">Számla</h2><p style="margin:0 0 16px;font-size:15px;color:#3A3F4A;line-height:1.6;">Kedves <strong style="color:#0E1116">${escapeHtml(cn)}</strong>!</p><p style="margin:0 0 4px;font-size:14px;color:#6B7080;line-height:1.7;">Csatolva megtalálja a(z) <strong style="color:#0E1116">${escapeHtml(project.name)}</strong> projekthez kiállított <strong style="color:#0E1116">${escapeHtml(invoiceLabel)}</strong> tárgyú számlát (<strong>${fmt(invoice.value_huf)}</strong>).</p>`,
    de: (cn) => `<h2 style="margin:0 0 20px;font-size:22px;font-weight:800;color:#0E1116;letter-spacing:-0.02em;">Rechnung</h2><p style="margin:0 0 16px;font-size:15px;color:#3A3F4A;line-height:1.6;">Sehr geehrte/r <strong style="color:#0E1116">${escapeHtml(cn)}</strong>,</p><p style="margin:0 0 4px;font-size:14px;color:#6B7080;line-height:1.7;">anbei erhalten Sie die Rechnung <strong style="color:#0E1116">${escapeHtml(invoiceLabel)}</strong> (<strong>${fmt(invoice.value_huf)}</strong>) für das Projekt <strong style="color:#0E1116">${escapeHtml(project.name)}</strong>.</p>`,
    en: (cn) => `<h2 style="margin:0 0 20px;font-size:22px;font-weight:800;color:#0E1116;letter-spacing:-0.02em;">Invoice</h2><p style="margin:0 0 16px;font-size:15px;color:#3A3F4A;line-height:1.6;">Dear <strong style="color:#0E1116">${escapeHtml(cn)}</strong>,</p><p style="margin:0 0 4px;font-size:14px;color:#6B7080;line-height:1.7;">Please find attached invoice <strong style="color:#0E1116">${escapeHtml(invoiceLabel)}</strong> (<strong>${fmt(invoice.value_huf)}</strong>) for project <strong style="color:#0E1116">${escapeHtml(project.name)}</strong>.</p>`,
  };
  const CLOSING = {
    hu: 'Kérdés esetén kérjük, forduljon hozzánk bizalommal!',
    de: 'Bei Fragen stehen wir Ihnen gerne zur Verfügung!',
    en: 'If you have any questions, please don\'t hesitate to get in touch!',
  };

  const bodyHtml = [
    (BODY_INTRO[locale] || BODY_INTRO.hu)(recipientName || (locale === 'de' ? 'Auftraggeber' : 'Ügyfél')),
    metaBlock,
    customMessageBlock,
    `<p style="margin:0 0 28px;font-size:14px;color:#6B7080;line-height:1.7;">${CLOSING[locale] || CLOSING.hu}</p>`,
    `<p style="margin:0;font-size:14px;color:#0E1116;font-weight:700;">${escapeHtml(profile.display_name || '')}</p>`,
  ].join('');

  const html = wrapEmail(bodyHtml + buildPortalCtaHtml(portalUrl, locale), subject, locale);

  if (isPreview) return Response.json({ subject, html });

  // Attach invoice image if available — 8s timeout so the route never hangs
  const attachments = [];
  if (invoice.image_url) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 8000);
      const path = invoiceBucketPath(invoice.image_url);
      const fileRes = path
        ? await admin.storage.from('invoices').download(path, undefined, { signal: ctrl.signal })
            .then(({ data }) => ({ ok: !!data, arrayBuffer: () => data.arrayBuffer() }))
        : await fetchStoredFile(invoice.image_url, { signal: ctrl.signal });
      clearTimeout(timer);
      if (fileRes.ok) {
        const buffer = Buffer.from(await fileRes.arrayBuffer());
        const contentType = invoice.image_url.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg';
        const ext = contentType === 'application/pdf' ? 'pdf' : 'jpg';
        const filename = invoice.invoice_number ? `szamla-${invoice.invoice_number}.${ext}` : `szamla.${ext}`;
        attachments.push({ filename, content: buffer, contentType });
      }
    } catch { /* non-fatal — send without attachment */ }
  }

  try {
    await sendEmail({
      to:   [recipientEmail],
      cc:   profile.role !== 'superadmin' ? [user.email] : [],
      subject,
      html,
      attachments,
    });
  } catch (err) {
    logAudit({ entityId: project.collective_id || user.id, userId: user.id, userName: profile.display_name || '', action: 'invoice.send_failed', targetType: 'project', targetId: project.id, targetName: project.name, details: { invoice_id: id, error: err.message } });
    return Response.json({ error: 'Az email küldése sikertelen. Kérjük, próbáld újra.' }, { status: 500 });
  }

  const { data: updated } = await admin.from('invoices')
    .update({ portal_visible: true, sent_to_client_at: new Date().toISOString(), sent_by: user.id })
    .eq('id', id).select().single();

  logAudit({ entityId: project.collective_id || user.id, userId: user.id, userName: profile.display_name || '', action: 'invoice.sent_to_client', targetType: 'project', targetId: project.id, targetName: project.name, details: { invoice_id: id, recipient: recipientEmail, value_huf: invoice.value_huf } });

  return Response.json({ invoice: updated });
}
