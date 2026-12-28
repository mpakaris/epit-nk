import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { getClientIp } from '@/lib/rateLimit';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail } from '@/lib/email';
import { getEmailContent, wrapEmail } from '@/lib/emailTemplates';
import { logAudit } from '@/lib/audit';
import { deletedAccountId } from '@/lib/deletedAccounts';

// Creates a confirmed user account for an invitation without requiring email confirmation,
// and immediately accepts the invitation — all in one atomic server-side call.
// This avoids the race condition where the client must sign in before calling /accept,
// which can fail if the new session hasn't propagated to the SSR cookie layer yet.
export async function POST(req, { params }) {
  const { allowed } = await globalRateLimit(`invite-register:${getClientIp(req)}`, { limit: 10, windowSec: 3600 });
  if (!allowed) return Response.json({ error: 'Túl sok kérés. Kérjük, próbáld újra később.' }, { status: 429 });

  const { token } = await params;
  const admin = createAdminClient();

  const { data: inv, error: invErr } = await admin
    .from('collective_invitations')
    .select('id, email, status, collective_id, invited_by, collectives(name)')
    .eq('token', token)
    .single();

  if (invErr || !inv) return Response.json({ error: 'Invitation not found' }, { status: 404 });
  if (inv.status === 'retracted') return Response.json({ error: 'RETRACTED' }, { status: 410 });
  if (inv.status !== 'pending')   return Response.json({ error: `Invitation already ${inv.status}` }, { status: 409 });

  const { name, password } = await req.json();
  if (!name?.trim())    return Response.json({ error: 'Name is required' }, { status: 400 });
  if (!password || password.length < 8) return Response.json({ error: 'Password must be at least 8 characters' }, { status: 400 });

  // A deleted account's address may not register again
  if (await deletedAccountId(admin, inv.email)) return Response.json({ error: 'ACCOUNT_DELETED' }, { status: 403 });

  // Check if account already exists
  const { data: existing } = await admin
    .from('profiles')
    .select('id')
    .eq('email', inv.email)
    .single();

  if (existing) return Response.json({ error: 'ALREADY_EXISTS' }, { status: 409 });

  // Create confirmed user — no email confirmation needed since they clicked the link from their own inbox
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email: inv.email,
    password,
    email_confirm: true,
    user_metadata: {
      display_name: name.trim(),
      must_change_password: false,
      gdpr_consented_at: new Date().toISOString(),
    },
  });

  if (createErr) return Response.json({ error: 'Hiba a regisztráció során.' }, { status: 500 });

  const userId = created.user.id;

  // Accept the invitation immediately — no client session required (admin client).
  // This prevents the UX failure where sign-in doesn't propagate in time before /accept.
  await admin.from('collective_members').upsert(
    { collective_id: inv.collective_id, user_id: userId, role: 'contributor', status: 'active' },
    { onConflict: 'collective_id,user_id' },
  );

  await admin.from('collective_invitations')
    .update({ status: 'accepted', user_id: userId, responded_at: new Date().toISOString() })
    .eq('id', inv.id);

  // Notify the owner
  const { data: ownerProfile } = await admin
    .from('profiles').select('email, locale').eq('id', inv.invited_by).single();
  if (ownerProfile?.email) {
    const collectiveName = inv.collectives?.name ?? '';
    const locale = ownerProfile.locale || 'hu';
    const content = getEmailContent('invitation_accepted', locale, { invitee_email: inv.email, collective_name: collectiveName, manage_url: `${process.env.NEXT_PUBLIC_APP_URL || 'https://okosszaki.hu'}/kollektivak` });
    try {
      await sendEmail({
        to: ownerProfile.email,
        subject: content.subject,
        html: wrapEmail(content.bodyHtml, content.subject, locale),
      });
    } catch { /* non-critical */ }
  }

  logAudit({
    entityId: inv.collective_id,
    userId,
    userName: name.trim(),
    action: 'Account registered and invitation accepted',
    targetType: 'collective',
    targetId: inv.collective_id,
    targetName: inv.collectives?.name,
    details: { invitation_id: inv.id },
  });

  return Response.json({ ok: true, userId });
}
