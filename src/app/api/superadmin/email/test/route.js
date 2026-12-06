import { createClient }      from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail }         from '@/lib/email';
import { generateEmailPreviewHtml } from '@/lib/emailTestData';

async function requireSuperadmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles').select('role').eq('id', user.id).single();
  return profile?.role === 'superadmin' ? user : null;
}

export async function POST(req) {
  const user = await requireSuperadmin();
  if (!user) return Response.json({ error: 'Forbidden' }, { status: 403 });

  const { type, to, locale = 'hu' } = await req.json().catch(() => ({}));
  if (!type || !to) return Response.json({ error: 'type and to are required' }, { status: 400 });

  const result = generateEmailPreviewHtml(type, locale);
  if (!result) return Response.json({ error: `Unknown template: ${type}` }, { status: 404 });

  try {
    await sendEmail({
      to,
      subject:     `[TESZT] ${result.subject}`,
      html:        result.html,
      templateKey: type,
      locale,
      metadata:    { test: true, sent_by: user.id },
    });
    return Response.json({ ok: true });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
