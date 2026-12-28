import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { findWebsite, websiteContent } from '@/lib/publicWebsite';

export async function GET(request, { params }) {
  const { slug } = await params;
  const { searchParams } = new URL(request.url);
  const isPreview = searchParams.get('preview') === '1';

  const admin = createAdminClient();
  const website = await findWebsite(admin, slug, { includeDraft: isPreview });
  if (!website) return Response.json({ error: 'Nem található' }, { status: 404 });

  if (isPreview) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ error: 'Forbidden' }, { status: 403 });
    const { data: profile } = await admin.from('profiles').select('role').eq('id', user.id).single();
    const isSA = profile?.role === 'superadmin';
    if (!isSA && user.id !== website.user_id) {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }
  }

  return Response.json(await websiteContent(admin, website, { isPreview }));
}
