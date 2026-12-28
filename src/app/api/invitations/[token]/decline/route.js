import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail } from '@/lib/email';
import { getEmailContent, wrapEmail } from '@/lib/emailTemplates';
import { logAudit } from '@/lib/audit';

// No auth required — token is the proof of identity for declining
export async function POST(req, { params }) {
  const { token } = await params;
  const admin = createAdminClient();

  const { data: inv, error: invErr } = await admin
    .from('collective_invitations')
    .select('id, email, status, invited_by, collective_id, collectives(name)')
    .eq('token', token)
    .single();

  if (invErr || !inv) return Response.json({ error: 'A meghívó nem található.' }, { status: 404 });
  if (inv.status !== 'pending') return Response.json({ error: 'Ez a meghívó már nem érvényes: korábban elfogadták vagy elutasították.' }, { status: 409 });

  await admin.from('collective_invitations')
    .update({ status: 'declined', responded_at: new Date().toISOString() })
    .eq('id', inv.id);

  // Notify owner — direct query avoids ambiguous FK join
  const { data: ownerProfile } = await admin
    .from('profiles')
    .select('email, locale')
    .eq('id', inv.invited_by)
    .single();
  const ownerEmail = ownerProfile?.email;
  if (ownerEmail) {
    const vars = { invitee_email: inv.email, collective_name: inv.collectives?.name ?? '' };
    const locale = ownerProfile.locale || 'hu';
    const content = getEmailContent('invitation_declined', locale, vars);
    try {
      await sendEmail({
        to: ownerEmail,
        subject: content.subject,
        html: wrapEmail(content.bodyHtml, content.subject, locale),
      });
    } catch { /* non-critical */ }
  }

  logAudit({
    entityId:   inv.collective_id,
    userId:     null,
    userName:   inv.email,
    action:     'Meghívó elutasítva',
    targetType: 'collective',
    targetId:   inv.collective_id,
    targetName: inv.collectives?.name,
  });

  return Response.json({ ok: true });
}
