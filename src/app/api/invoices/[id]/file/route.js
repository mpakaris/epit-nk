import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { projectAccess } from '@/lib/projectAccess';
import { invoiceBucketPath } from '@/lib/invoiceFile';
import { isStoredFileUrl } from '@/lib/storedFile';

const redirect = url => new Response(null, {
  status: 302,
  // The signed link expires, so the redirect must not be remembered
  headers: { Location: url, 'Cache-Control': 'private, no-store' },
});
const notFound = () => Response.json({ error: 'Not found' }, { status: 404 });

// GET /api/invoices/[id]/file[?media=<id>][&download=1] — the file behind a receipt
export async function GET(request, { params }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const admin = createAdminClient();
  const { data: invoice } = await admin.from('invoices')
    .select('id, project_id, image_url').eq('id', id).is('deleted_at', null).maybeSingle();
  if (!invoice) return notFound();

  const { data: profile } = await admin.from('profiles').select('role').eq('id', user.id).single();
  const { canView } = await projectAccess(admin, invoice.project_id, user.id, profile?.role);
  if (!canView) return Response.json({ error: 'Nincs hozzáférés' }, { status: 403 });

  // The path comes from the stored row, never from the request
  const query = new URL(request.url).searchParams;
  let fileUrl = invoice.image_url;
  if (query.get('media')) {
    const { data: media } = await admin.from('invoice_media')
      .select('image_url').eq('id', query.get('media')).eq('invoice_id', id).maybeSingle();
    fileUrl = media?.image_url;
  }

  const path = invoiceBucketPath(fileUrl);
  if (!path) return isStoredFileUrl(fileUrl) ? redirect(fileUrl) : notFound();

  const { data: signed, error: signError } = await admin.storage.from('invoices')
    .createSignedUrl(path, 300, query.get('download') ? { download: true } : undefined);
  if (signError || !signed?.signedUrl) return notFound();
  return redirect(signed.signedUrl);
}
