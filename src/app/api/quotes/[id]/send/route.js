import { pricedLines } from '@/lib/clientQuoteLines';
import { fetchStoredFile } from '@/lib/storedFile';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail } from '@/lib/email';
import { getEmailContent, wrapEmail, buildOfferDetailHtml, buildPortalCtaHtml } from '@/lib/emailTemplates';
import { generateOfferPdf } from '@/lib/generateOfferPdf';
import { logAudit } from '@/lib/audit';
import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { ownerOnlyResponse, isDocOwner } from '@/lib/docAccess';
import { greetingName } from '@/lib/greetingName';

export async function POST(request, { params }) {
  const { id } = await params;

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const { allowed } = await globalRateLimit(`quote-send:${user.id}`, { limit: 10, windowSec: 3600 });
  if (!allowed) return Response.json({ error: 'Túl sok kérés. Kérjük, próbáld újra később.' }, { status: 429 });

  const body = await request.json().catch(() => ({}));
  const toEmailOverride = typeof body.to_email === 'string' ? body.to_email.trim() : null;
  const selectedTerms = body.selectedTerms || { profileTerms: true, fileIds: [] };

  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles').select('role, display_name, locale, terms_pdf_url, terms_pdf_name').eq('id', user.id).single();
  if (!profile) return Response.json({ error: 'Forbidden' }, { status: 403 });

  const { data: quote } = await admin
    .from('quotes')
    .select('*, quote_sections(*, quote_entries(*))')
    .eq('id', id)
    .is('deleted_at', null)
    .single();
  if (!quote) return Response.json({ error: 'Ajánlat nem található' }, { status: 404 });

  const isSuperAdmin = profile.role === 'superadmin';
  const isOwner      = isDocOwner(quote, user.id);

  let isKollektivOwner = false;
  if (!isOwner && !isSuperAdmin && quote.collective_id) {
    const { data: mem } = await admin
      .from('collective_members')
      .select('role')
      .eq('collective_id', quote.collective_id)
      .eq('user_id', user.id)
      .eq('status', 'active')
      .maybeSingle();
    isKollektivOwner = mem?.role === 'owner';
  }

  if (!isSuperAdmin && !isOwner && !isKollektivOwner)
    return ownerOnlyResponse();

  if (!isSuperAdmin && quote.is_read_only)
    return Response.json({ error: 'Ez a dokumentum csak olvasható. Prémium csomagra váltva újra szerkeszthetővé válik.', read_only: true }, { status: 403 });

  // Resolve recipient — override wins; fall back to attached client's email
  let recipientEmail = toEmailOverride || null;
  let recipientName  = '';
  if (quote.client_id) {
    const { data: clientRow } = await admin.from('clients').select('name, email').eq('id', quote.client_id).is('deleted_at', null).single();
    recipientName = clientRow?.name || '';
    if (!recipientEmail) recipientEmail = clientRow?.email || null;
  }
  if (!recipientEmail) return Response.json({ error: 'Nincs megadva email-cím a küldéshez' }, { status: 400 });

  // Totals for email body
  const allEntries = pricedLines((quote.quote_sections || []).flatMap(s => s.quote_entries || []));
  const netTotal   = allEntries.reduce((s, e) => s + Number(e.amount_huf || 0), 0);
  const taxRate    = Number(quote.tax_percent ?? 27);
  const taxAmount  = Math.round(netTotal * taxRate / 100);
  const grossTotal = netTotal + taxAmount;

  const sections = quote.quote_sections || [];
  const locale   = profile.locale || 'hu';
  const vars = {
    client_name:        greetingName(recipientName, locale),
    offer_title:        quote.title,
    offer_summary_html: buildOfferDetailHtml({
      sections,
      allEntries,
      netTotal, taxRate, taxAmount, grossTotal,
      validUntil: quote.valid_until,
    }),
    sender_name:        profile.display_name || '',
  };

  // Use production domain — NEXT_PUBLIC_APP_URL is localhost in dev
  const rawAppUrl = process.env.NEXT_PUBLIC_APP_URL || '';
  const appUrl    = rawAppUrl.includes('localhost') ? 'https://okosszaki.hu' : (rawAppUrl || 'https://okosszaki.hu');
  const portalUrl = `${appUrl}/portal?email=${encodeURIComponent(recipientEmail)}&lang=${locale}`;

  const { subject, bodyHtml: rawBody } = getEmailContent('offer_sent', locale, vars);
  const bodyHtml = rawBody + buildPortalCtaHtml(portalUrl, locale);
  const html     = wrapEmail(bodyHtml, subject, locale);

  // Generate PDF from the real print page
  let pdfBuffer;
  try {
    pdfBuffer = await generateOfferPdf(id, user.id);
  } catch (err) {
    return Response.json({ error: `PDF generálási hiba: ${err.message}` }, { status: 500 });
  }

  const safeName = quote.offer_number
    ? quote.offer_number.replace(/\//g, '-').replace(/[^\w\s-]/g, '').trim()
    : quote.title.replace(/[^a-zA-Z0-9áéíóöőúüűÁÉÍÓÖŐÚÜŰ\s-]/g, '').trim().replace(/\s+/g, '_');

  const attachments = [{ filename: `Ajanlat_${safeName}.pdf`, content: pdfBuffer, contentType: 'application/pdf' }];

  // Profile default T&C — only if selected for this send
  if (selectedTerms.profileTerms && profile.terms_pdf_url) {
    try {
      const r = await fetchStoredFile(profile.terms_pdf_url);
      if (r.ok) attachments.push({ filename: profile.terms_pdf_name || 'ASZF.pdf', content: Buffer.from(await r.arrayBuffer()), contentType: 'application/pdf' });
    } catch { /* skip */ }
  }

  // Per-quote custom T&C — only the ones selected for this send
  for (const att of (quote.terms_attachments || [])) {
    if (!att.url || !selectedTerms.fileIds?.includes(att.id)) continue;
    try {
      const r = await fetchStoredFile(att.url);
      if (r.ok) attachments.push({ filename: att.name || 'melleklet.pdf', content: Buffer.from(await r.arrayBuffer()), contentType: 'application/pdf' });
    } catch { /* skip */ }
  }

  try {
    await sendEmail({
      to: recipientEmail,
      cc: user.email || undefined,
      replyTo: user.email || undefined,
      subject,
      html,
      attachments,
    });
  } catch (err) {
    return Response.json({ error: `Email küldési hiba: ${err.message}` }, { status: 500 });
  }

  // Auto-share on portal when sent — contractor can manually hide it afterwards
  const { data: updated, error: updateErr } = await admin
    .from('quotes')
    .update({ status: 'sent', portal_visible: true })
    .eq('id', id)
    .select()
    .single();
  if (updateErr) return Response.json({ error: updateErr.message }, { status: 500 });

  logAudit({
    entityId:   quote.collective_id || user.id,
    userId:     user.id,
    userName:   profile.display_name || user.email,
    action:     'quote.sent',
    targetType: 'quote',
    targetId:   id,
    targetName: quote.title,
    details:    { to: recipientEmail },
  });

  return Response.json({ ok: true, quote: updated, sentTo: recipientEmail });
}
