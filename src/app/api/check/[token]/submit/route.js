import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail } from '@/lib/email';
import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { logAudit } from '@/lib/audit';

export async function POST(request, { params }) {
  const { token } = await params;
  if (!token) return Response.json({ error: 'invalid_token' }, { status: 400 });

  const ip = request.headers.get('x-forwarded-for') || 'unknown';
  const { allowed } = await globalRateLimit(`precheck-submit:${token}`, { limit: 3, windowSec: 3600 });
  if (!allowed) return Response.json({ error: 'Túl sok kérés.' }, { status: 429 });

  const admin = createAdminClient();
  const { data: preCheck } = await admin
    .from('pre_checks')
    .select('id, owner_id, title, questions, status, contact_email, contact_phone, collective_id')
    .eq('token', token)
    .is('deleted_at', null)
    .single();

  if (!preCheck) return Response.json({ error: 'invalid_token' }, { status: 404 });
  if (preCheck.status !== 'pending')
    return Response.json({ error: 'already_submitted' }, { status: 410 });

  const body = await request.json().catch(() => ({}));
  const { answers, client_note } = body;

  if (!Array.isArray(answers))
    return Response.json({ error: 'Érvénytelen válaszok.' }, { status: 400 });

  const { error: updateErr } = await admin
    .from('pre_checks')
    .update({
      status:       'submitted',
      answers,
      client_note:  client_note?.trim() || null,
      submitted_at: new Date().toISOString(),
    })
    .eq('id', preCheck.id);

  if (updateErr) return Response.json({ error: updateErr.message }, { status: 500 });

  // ── Notify owner via in-app notification ─────────────────────────────────
  await admin.from('notifications').insert({
    user_id:     preCheck.owner_id,
    type:        'pre_check_submitted',
    title:       'Új előzetes válasz érkezett',
    body:        `Az ügyfél kitöltötte a kérdőívet: "${preCheck.title}"`,
    link:        `/felmeres?precheck=${preCheck.id}`,
    source_type: 'pre_check',
    source_id:   preCheck.id,
  }).then(() => {}).catch(() => {});

  // ── Notify owner via email ────────────────────────────────────────────────
  const [{ data: ownerProfile }, { data: ownerAuth }] = await Promise.all([
    admin.from('profiles').select('display_name').eq('id', preCheck.owner_id).single(),
    admin.auth.admin.getUserById(preCheck.owner_id),
  ]);

  const ownerEmail = ownerAuth?.user?.email;
  if (!ownerEmail) {
    logAudit({ entityId: preCheck.owner_id, userId: preCheck.owner_id, userName: 'system', action: 'Pre-check submitted — owner email missing', targetType: 'pre_check', targetId: preCheck.id });
    return Response.json({ ok: true });
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://okosszaki.hu';
  const reviewUrl = `${appUrl}/felmeres?precheck=${preCheck.id}`;

  await sendEmail({
    to:          `${ownerProfile?.display_name || 'Szakember'} <${ownerEmail}>`,
    subject:     `OkosSzaki — Kitöltött kérdőív: ${preCheck.title}`,
    templateKey: 'pre_check_submitted',
    userId:      preCheck.owner_id,
    html: `
      <div style="font-family:'Plus Jakarta Sans',sans-serif;max-width:560px;margin:0 auto;padding:32px 24px;color:#0E1116;">
        <div style="margin-bottom:24px;">
          <span style="font-size:13px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#5A5F68;">OkosSzaki</span>
        </div>
        <h1 style="font-size:24px;font-weight:700;margin:0 0 12px;">Kitöltött kérdőív érkezett</h1>
        <p style="font-size:15px;color:#4A4F57;margin:0 0 24px;line-height:1.6;">
          Az ügyfél kitöltötte az előzetes kérdőívet a következő munkához:<br/>
          <strong style="color:#0E1116;">${preCheck.title}</strong>
        </p>
        <a href="${reviewUrl}" style="display:inline-block;padding:14px 28px;background:#0A7F72;color:#fff;border-radius:30px;text-decoration:none;font-size:15px;font-weight:700;">
          Válaszok megtekintése
        </a>
        <p style="font-size:13px;color:#8A8E95;margin-top:32px;">OkosSzaki · okosszaki.hu</p>
      </div>
    `,
  }).catch(() => {});

  logAudit({

    entityId:   preCheck.collective_id || preCheck.owner_id,
    userId:     preCheck.owner_id,
    userName:   'client',
    action:     'Pre-check submitted by client',
    targetType: 'pre_check',
    targetId:   preCheck.id,
    details:    { answer_count: answers.length, ip },
  });

  return Response.json({ ok: true });
}
