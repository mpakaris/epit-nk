import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';

// PATCH /api/aftersales/reviews/[id] { status: 'published' | 'rejected' }
// The contractor decides whether a review shows on their website. Its text is never editable.
export async function PATCH(request, { params }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const { status } = await request.json().catch(() => ({}));
  if (!['published', 'rejected'].includes(status)) return Response.json({ error: 'Érvénytelen kérés' }, { status: 400 });

  const admin = createAdminClient();
  const { data: review } = await admin.from('client_reviews').select('id, status, publish_consent, display_name')
    .eq('id', id).eq('owner_id', user.id).is('deleted_at', null).maybeSingle();
  if (!review || review.status === 'requested') return Response.json({ error: 'A vélemény nem található.' }, { status: 404 });
  if (status === 'published' && !review.publish_consent)
    return Response.json({ error: 'Az ügyfél nem járult hozzá a közzétételhez.' }, { status: 403 });

  const { error } = await admin.from('client_reviews').update({ status }).eq('id', id);
  const audit = { entityId: user.id, userId: user.id, userName: user.email, targetType: 'client_review', targetId: id, targetName: review.display_name };
  if (error) {
    logAudit({ ...audit, action: 'Review change failed', details: { status, error: error.message } });
    return Response.json({ error: error.message }, { status: 500 });
  }
  logAudit({ ...audit, action: status === 'published' ? 'Review published' : 'Review hidden' });
  return Response.json({ review: { id, status } });
}
