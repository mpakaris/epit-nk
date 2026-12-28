import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail } from '@/lib/email';
import { getEmailContent, wrapEmail } from '@/lib/emailTemplates';
import { logAudit } from '@/lib/audit';

export async function POST(req, { params }) {
  const { token } = await params;

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: 'Az elfogadáshoz be kell jelentkezned.' }, { status: 401 });

  const admin = createAdminClient();

  const { data: inv, error: invErr } = await admin
    .from('collective_invitations')
    .select('id, email, status, collective_id, invited_by, user_id, collectives(name)')
    .eq('token', token)
    .single();

  if (invErr || !inv) return Response.json({ error: 'A meghívó nem található.' }, { status: 404 });
  if (inv.status === 'retracted') return Response.json({ error: 'RETRACTED' }, { status: 410 });
  if (inv.status === 'accepted')  return Response.json({ ok: true });
  if (inv.status !== 'pending')   return Response.json({ error: 'Ez a meghívó már nem érvényes: korábban elfogadták vagy elutasították.' }, { status: 409 });

  // Verify the logged-in user's email matches the invitation
  const { data: callerProfile } = await admin
    .from('profiles')
    .select('email')
    .eq('id', user.id)
    .single();

  if (callerProfile?.email?.toLowerCase() !== inv.email.toLowerCase()) {
    return Response.json({ error: 'Ez a meghívó egy másik e-mail-címre szól.' }, { status: 403 });
  }

  // Check not already a member
  const { data: existing } = await admin
    .from('collective_members')
    .select('status')
    .eq('collective_id', inv.collective_id)
    .eq('user_id', user.id)
    .single();

  if (existing?.status === 'active') {
    // Mark accepted anyway and return success
    await admin.from('collective_invitations')
      .update({ status: 'accepted', responded_at: new Date().toISOString() })
      .eq('id', inv.id);
    return Response.json({ ok: true });
  }

  // Add to collective
  const { error: memberErr } = await admin
    .from('collective_members')
    .upsert({ collective_id: inv.collective_id, user_id: user.id, role: 'contributor', status: 'active' },
             { onConflict: 'collective_id,user_id' });

  if (memberErr) return Response.json({ error: 'Nem sikerült csatlakozni. Próbáld újra.' }, { status: 500 });

  // Mark invitation accepted
  await admin.from('collective_invitations')
    .update({ status: 'accepted', user_id: user.id, responded_at: new Date().toISOString() })
    .eq('id', inv.id);

  // Notify owner — fetch email via direct query to avoid ambiguous FK join
  const { data: ownerProfile } = await admin
    .from('profiles')
    .select('email, locale')
    .eq('id', inv.invited_by)
    .single();
  const ownerEmail = ownerProfile?.email;
  if (ownerEmail) {
    const vars = { invitee_email: inv.email, collective_name: inv.collectives?.name ?? '', manage_url: `${process.env.NEXT_PUBLIC_APP_URL || 'https://okosszaki.hu'}/kollektivak` };
    const locale = ownerProfile.locale || 'hu';
    const content = getEmailContent('invitation_accepted', locale, vars);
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
    userId:     user.id,
    userName:   callerProfile?.email || inv.email,
    action:     'Meghívó elfogadva',
    targetType: 'collective',
    targetId:   inv.collective_id,
    targetName: inv.collectives?.name,
  });

  return Response.json({ ok: true, collective_id: inv.collective_id });
}
