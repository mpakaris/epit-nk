import { escapeHtml } from '@/lib/escapeHtml';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';
import { createNotification } from '@/lib/notificationService';
import { sendEmail } from '@/lib/email';
import { wrapEmail } from '@/lib/emailTemplates';
import { checkReadOnly } from '@/lib/readOnlyGuard';
import { invoiceFileRef } from '@/lib/invoiceFile';
import { rowBelongs } from '@/lib/docAccess';

export async function POST(request) {
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles').select('role, display_name').eq('id', user.id).single();
  if (!profile) return Response.json({ error: 'Forbidden' }, { status: 403 });

  const {
    projectId, valueHuf, category, description,
    imageUrl, ocrSuggestedValue,
    roomId, aiLineItems, aiTotal,
    quantity, unit, unitPrice,
    invoiceNumber, kelteDatum, teljesitesDatum, fizetesiDatum, paymentType,
    invoiceTarget,
  } = await request.json();

  if (!projectId) return Response.json({ error: 'A projekt megadása kötelező!' }, { status: 400 });
  if (!valueHuf || Number(valueHuf) <= 0) return Response.json({ error: 'Az összeg megadása kötelező!' }, { status: 400 });

  // Verify access to the project
  const { data: project } = await admin.from('projects').select('id, owner_id, created_by, collective_id, name, status').eq('id', projectId).is('deleted_at', null).single();
  if (!project) return Response.json({ error: 'Projekt nem található' }, { status: 404 });
  if (project.status === 'closed' || project.status === 'expired') return Response.json({ error: 'Lezárt projekthez nem lehet adatot hozzáadni.' }, { status: 423 });

  const isSuperAdmin = profile.role === 'superadmin';
  const isOwner = project.owner_id === user.id || project.created_by === user.id;
  let isMember = false;
  if (!isSuperAdmin && !isOwner) {
    const { data: membership } = await admin.from('project_members').select('user_id').eq('project_id', projectId).eq('user_id', user.id).maybeSingle();
    isMember = !!membership;

    if (!isMember && project.collective_id) {
      const { data: collectiveMembership } = await admin.from('collective_members')
        .select('user_id')
        .eq('collective_id', project.collective_id)
        .eq('user_id', user.id)
        .eq('status', 'active')
        .maybeSingle();
      isMember = !!collectiveMembership;
    }
  }
  if (!isSuperAdmin && !isOwner && !isMember)
    return Response.json({ error: 'Nincs hozzáférés' }, { status: 403 });

  if (!await rowBelongs(admin, 'project_rooms', roomId, 'project_id', projectId))
    return Response.json({ error: 'Not found' }, { status: 404 });

  const statusBlocked = await checkCollectiveStatus(admin, project.collective_id);
  if (statusBlocked) return statusBlocked;

  const readOnly = await checkReadOnly(admin, 'projects', projectId, profile.role);
  if (readOnly) return readOnly;

  const { data: callerProfile } = await admin.from('profiles').select('display_name').eq('id', user.id).single();

  // Owner/admin: auto-approved. Collective member: requires approval.
  const uploaderIsOwner = isSuperAdmin || isOwner;
  let kollektivOwner = false;
  if (!uploaderIsOwner && project.collective_id) {
    const { data: mem } = await admin.from('collective_members').select('role')
      .eq('collective_id', project.collective_id).eq('user_id', user.id).eq('status', 'active').maybeSingle();
    kollektivOwner = mem?.role === 'owner';
  }
  const autoApproved = uploaderIsOwner || kollektivOwner;

  const file = invoiceFileRef(imageUrl, { userId: user.id, isSuperAdmin });
  if (!file) return Response.json({ error: 'Ez a fájl nem csatolható.' }, { status: 403 });

  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  const VALID_PAYMENT_TYPES = new Set(['eloleg', 'vegszamla', 'reszlet', 'other']);

  const { data, error } = await admin.from('invoices').insert([{
    project_id:          projectId,
    uploaded_by:         user.id,
    uploader_name:       callerProfile?.display_name || user.email,
    value_huf:           Math.round(Number(valueHuf)),
    ocr_suggested_value: ocrSuggestedValue ? Math.round(Number(ocrSuggestedValue)) : null,
    category:            category || 'other',
    description:         description || '',
    image_url:           file.image_url,
    storage_path:        file.storage_path,
    room_id:             roomId || null,
    ai_line_items:       aiLineItems?.length > 0 ? aiLineItems : null,
    ai_total:            aiTotal ? Number(aiTotal) : null,
    quantity:            quantity != null ? Number(quantity) : null,
    unit:                unit || null,
    unit_price:          unitPrice != null ? Number(unitPrice) : null,
    invoice_number:      typeof invoiceNumber === 'string' && invoiceNumber.trim() ? invoiceNumber.trim().substring(0, 100) : null,
    keltes_datum:        typeof kelteDatum === 'string' && DATE_RE.test(kelteDatum) ? kelteDatum : null,
    teljesites_datum:    typeof teljesitesDatum === 'string' && DATE_RE.test(teljesitesDatum) ? teljesitesDatum : null,
    fizetesi_datum:      typeof fizetesiDatum === 'string' && DATE_RE.test(fizetesiDatum) ? fizetesiDatum : null,
    payment_type:        VALID_PAYMENT_TYPES.has(paymentType) ? paymentType : null,
    invoice_target:      invoiceTarget === 'client' ? 'client' : 'cost',
    invoice_status:      'unpaid',
    is_approved:         autoApproved,
  }]).select().single();

  if (error) {
    logAudit({ entityId: project.collective_id || user.id, userId: user.id, userName: callerProfile?.display_name || user.email, action: 'Invoice creation failed', targetType: 'project', targetId: projectId, details: { error: error.message } });
    return Response.json({ error: error.message }, { status: 400 });
  }

  logAudit({
    entityId:   project.collective_id || user.id,
    userId:     user.id,
    userName:   callerProfile?.display_name || user.email,
    action:     'invoice.added',
    targetType: 'project',
    targetId:   projectId,
    targetName: project.name,
    details:    { value_huf: Math.round(Number(valueHuf)), category, description: description || null },
  });

  // Notify owner when a contributor uploads (never self-notify)
  const ownerId = project.owner_id || project.created_by;
  if (ownerId && ownerId !== user.id) {
    (async () => {
      try {
        const { data: ownerProfile } = await admin.from('profiles').select('email, display_name, locale').eq('id', ownerId).single();
        const locale       = ownerProfile?.locale || 'hu';
        const uploaderName = callerProfile?.display_name || user.email;
        const amount       = new Intl.NumberFormat('hu-HU').format(Math.round(Number(valueHuf)));
        const projectUrl   = `${process.env.NEXT_PUBLIC_APP_URL}/projektek/${projectId}`;

        const TITLES = {
          hu: `Új számla: ${project.name}`,
          de: `Neue Rechnung: ${project.name}`,
          en: `New invoice: ${project.name}`,
        };
        const BODIES = {
          hu: `${uploaderName} hozzáadott egy ${amount} Ft-os számlát.`,
          de: `${uploaderName} hat eine Rechnung über ${amount} Ft hinzugefügt.`,
          en: `${uploaderName} uploaded an invoice of ${amount} Ft.`,
        };
        const SUBJECTS = {
          hu: `🧾 Új számla a(z) „${project.name}" projekthez`,
          de: `🧾 Neue Rechnung zum Projekt „${project.name}"`,
          en: `🧾 New invoice on project "${project.name}"`,
        };

        await createNotification(admin, {
          userId:     ownerId,
          type:       'invoice.added',
          title:      TITLES[locale] || TITLES.hu,
          body:       BODIES[locale] || BODIES.hu,
          link:       projectUrl,
          sourceType: 'project',
          sourceId:   projectId,
        });

        if (ownerProfile?.email) {
          const bodyHtml = `
            <p style="margin:0 0 12px">${escapeHtml(BODIES[locale] || BODIES.hu)}</p>
            <table style="width:100%;border-collapse:collapse;font-size:14px">
              <tr><td style="padding:6px 0;color:#5A5F68;width:120px">${locale === 'de' ? 'Projekt' : locale === 'en' ? 'Project' : 'Projekt'}</td><td style="padding:6px 0;font-weight:600">${escapeHtml(project.name)}</td></tr>
              <tr><td style="padding:6px 0;color:#5A5F68">${locale === 'de' ? 'Betrag' : locale === 'en' ? 'Amount' : 'Összeg'}</td><td style="padding:6px 0;font-weight:600">${amount} Ft</td></tr>
              <tr><td style="padding:6px 0;color:#5A5F68">${locale === 'de' ? 'Kategorie' : locale === 'en' ? 'Category' : 'Kategória'}</td><td style="padding:6px 0;font-weight:600">${escapeHtml(category || 'other')}</td></tr>
              ${description ? `<tr><td style="padding:6px 0;color:#5A5F68">${locale === 'de' ? 'Beschreibung' : locale === 'en' ? 'Description' : 'Leírás'}</td><td style="padding:6px 0;font-weight:600">${escapeHtml(description)}</td></tr>` : ''}
            </table>
            <p style="margin:16px 0 0"><a href="${projectUrl}" style="display:inline-block;padding:10px 20px;background:#263248;color:#fff;border-radius:20px;text-decoration:none;font-weight:700;font-size:14px">${locale === 'de' ? 'Projekt öffnen' : locale === 'en' ? 'Open project' : 'Projekt megnyitása'} →</a></p>
          `;
          await sendEmail({
            to:      [ownerProfile.email],
            subject: SUBJECTS[locale] || SUBJECTS.hu,
            html:    wrapEmail(bodyHtml, SUBJECTS[locale] || SUBJECTS.hu),
          });
        }
      } catch (err) {
        console.error('Invoice owner notification failed (non-fatal):', err.message);
      }
    })();
  }

  return Response.json({ invoice: data }, { status: 201 });
}
