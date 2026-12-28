import { escapeHtml } from '@/lib/escapeHtml';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { clientBlock } from '@/lib/clientAccess';
import { sendEmail } from '@/lib/email';
import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { checkGate } from '@/lib/checkGate';
import { logAudit } from '@/lib/audit';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';

export async function POST(request) {
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const { allowed } = await globalRateLimit(`pre-check-email:${user.id}`, { limit: 10, windowSec: 3600 });
  if (!allowed) return Response.json({ error: 'Túl sok kérés.' }, { status: 429 });

  const admin = createAdminClient();
  const { data: tierProfile } = await admin.from('profiles').select('role, subscription_tier, is_subscription_premium, trial_ends_at').eq('id', user.id).single();
  const gate = checkGate(tierProfile, 'pre_check');
  if (!gate.allowed) return Response.json({ error: gate.error, upgrade_required: gate.upgradeTarget }, { status: 403 });
  const body = await request.json().catch(() => ({}));
  const { id, email: emailOverride, clientId } = body;
  if (!id) return Response.json({ error: 'Hiányzó adatok.' }, { status: 400 });

  const { data: preCheck } = await admin
    .from('pre_checks')
    .select('*')
    .eq('id', id)
    .eq('owner_id', user.id)
    .is('deleted_at', null)
    .single();

  if (!preCheck) return Response.json({ error: 'Not found' }, { status: 404 });
  const frozen = await checkCollectiveStatus(admin, preCheck.collective_id);
  if (frozen) return frozen;
  const badClient = await clientBlock(admin, { clientId: clientId || undefined, userId: user.id, collectiveId: preCheck.collective_id });
  if (badClient) return badClient;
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

  // Built here: a link from the request could point anywhere
  const link = `${process.env.NEXT_PUBLIC_APP_URL || 'https://okosszaki.hu'}/precheck/${preCheck.token}`;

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
        <p style="font-size:15px;color:#4A4F57;margin:0 0 8px;line-height:1.6;">${escapeHtml(clientName)},</p>
        <p style="font-size:15px;color:#4A4F57;margin:0 0 24px;line-height:1.6;">
          <strong style="color:#0E1116;">${escapeHtml(contractorName)}</strong> ${questionCount} rövid kérdést küldött neked a következő munkával kapcsolatban:<br/>
          <strong style="color:#0E1116;">${escapeHtml(preCheck.title)}</strong>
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

  // Remember where it went, and give the project its client if one was chosen
  await admin.from('pre_checks').update({ contact_email: toEmail }).eq('id', id);
  if (clientId && preCheck.job_id) {
    const { data: client } = await admin.from('clients').select('id')
      .eq('id', clientId).eq('owner_id', user.id).is('deleted_at', null).maybeSingle();
    // Never replaces a client the project already has
    if (client) await admin.from('jobs').update({ client_id: client.id }).eq('id', preCheck.job_id).is('client_id', null);
  }
  logAudit({ entityId: user.id, userId: user.id, userName: ownerProfile?.display_name || '', action: 'Pre-check email sent', targetType: 'pre_check', targetId: id, details: { client_id: clientId || null } });

  return Response.json({ ok: true });
}
