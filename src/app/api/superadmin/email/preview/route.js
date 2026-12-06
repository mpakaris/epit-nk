import { createClient }      from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { generateEmailPreviewHtml } from '@/lib/emailTestData';

async function requireSuperadmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles').select('role').eq('id', user.id).single();
  return profile?.role === 'superadmin' ? user : null;
}

export async function GET(request) {
  const user = await requireSuperadmin();
  if (!user) return Response.json({ error: 'Forbidden' }, { status: 403 });

  const { searchParams } = new URL(request.url);
  const type   = searchParams.get('type')   || '';
  const locale = searchParams.get('locale') || 'hu';

  if (!type) return Response.json({ error: 'type is required' }, { status: 400 });

  const result = generateEmailPreviewHtml(type, locale);
  if (!result) return Response.json({ error: `Unknown template: ${type}` }, { status: 404 });

  return Response.json(result);
}
