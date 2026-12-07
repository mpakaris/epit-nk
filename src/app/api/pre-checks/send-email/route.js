import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail } from '@/lib/email';
import { globalRateLimit } from '@/lib/rateLimitGlobal';

export async function POST(request) {
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const { allowed } = await globalRateLimit(`pre-check-email:${user.id}`, { limit: 10, windowSec: 3600 });
  if (!allowed) return Response.json({ error: 'Túl sok kérés.' }, { status: 429 });

  const admin = createAdminClient();
  const body = await request.json().catch(() => ({}));
  const { id, link, email: emailOverride } = body;
  if (!id || !link) return Response.json({ error: 'Hiányzó adatok.' }, { status: 400 });

  const { data: preCheck } = await admin
    .from('pre_checks')
    .select('id, owner_id, title, contact_email, contact_name, questions')
    .eq('id', id)
    .eq('owner_id', user.id)
    .is('deleted_at', null)
    .single();

  if (!preCheck) return Response.json({ error: 'Not found' }, { status: 404 });
  const toEmail = emailOverride?.trim() || preCheck.contact_email;
  if (!toEmail) return Response.json({ error: 'Nincs e-mail cím.' }, { status: 400 });

  const { data: ownerProfile } = await admin
    .from('profiles')
    .select('display_name')
    .eq('id', user.id)
    .single();

  const questionCount = (preCheck.questions || []).length;
  const clientName = preCheck.contact_name || 'Kedves Érdeklődő';
  const contractorName = ownerProfile?.display_name || 'A szakember';

  await sendEmail({
    to:          toEmail,
    subject:     `OkosSzaki — Előzetes kérdőív: ${preCheck.title}`,
    templateKey: 'pre_check_invite',
    userId:      user.id,
    metadata:    { pre_check_id: id },
    html: `
      <div style="font-family:'Plus Jakarta Sans',sans-serif;max-width:560px;margin:0 auto;padding:32px 24px;color:#0E1116;">
        <div style="margin-bottom:24px;">
          <span style="font-size:13px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#5A5F68;">OkosSzaki</span>
        </div>
        <h1 style="font-size:24px;font-weight:700;margin:0 0 12px;">Rövid előzetes kérdőív</h1>
        <p style="font-size:15px;color:#4A4F57;margin:0 0 8px;line-height:1.6;">${clientName},</p>
        <p style="font-size:15px;color:#4A4F57;margin:0 0 24px;line-height:1.6;">
          <strong style="color:#0E1116;">${contractorName}</strong> ${questionCount} rövid kérdést küldött neked a következő munkával kapcsolatban:<br/>
          <strong style="color:#0E1116;">${preCheck.title}</strong>
        </p>
        <p style="font-size:15px;color:#4A4F57;margin:0 0 24px;line-height:1.6;">
          A kitöltés mindössze néhány percet vesz igénybe, és segít a szakembernek felkészülni a kiszállásra.
        </p>
        <a href="${link}" style="display:inline-block;padding:14px 28px;background:#0284C7;color:#fff;border-radius:30px;text-decoration:none;font-size:15px;font-weight:700;">
          Kérdőív kitöltése →
        </a>
        <p style="font-size:12px;color:#8A8E95;margin-top:16px;">Vagy másold be ezt a linket a böngésződbe:<br/><span style="color:#0284C7;">${link}</span></p>
        <p style="font-size:13px;color:#8A8E95;margin-top:32px;">OkosSzaki · okosszaki.hu</p>
      </div>
    `,
  });

  return Response.json({ ok: true });
}
