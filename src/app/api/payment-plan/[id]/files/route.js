import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { uploadToR2, r2PublicUrl } from '@/lib/r2';
import { logAudit } from '@/lib/audit';
import { checkReadOnly } from '@/lib/readOnlyGuard';
import { ownerOnlyResponse } from '@/lib/docAccess';

const MAX_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB

function paymentFileKey(entityId, filename) {
  const ext = filename.includes('.') ? filename.split('.').pop().toLowerCase() : 'bin';
  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return `${entityId}/payments/${unique}.${ext}`;
}

export async function POST(request, { params }) {
  const { id: itemId } = await params;

  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles').select('role, display_name').eq('id', user.id).single();
  if (!profile) return Response.json({ error: 'Forbidden' }, { status: 403 });

  const { data: item } = await admin.from('payment_plan_items').select('project_id').eq('id', itemId).single();
  if (!item) return Response.json({ error: 'Tétel nem található' }, { status: 404 });

  if (profile.role !== 'superadmin') {
    const { data: project } = await admin.from('projects').select('owner_id, created_by, collective_id').eq('id', item.project_id).is('deleted_at', null).single();
    const isOwner = project?.owner_id === user.id || project?.created_by === user.id;
    let isKollektivOwner = false;
    if (!isOwner && project?.collective_id) {
      const { data: mem } = await admin.from('collective_members').select('role').eq('collective_id', project.collective_id).eq('user_id', user.id).eq('status', 'active').maybeSingle();
      isKollektivOwner = mem?.role === 'owner';
    }
    if (!isOwner && !isKollektivOwner) return ownerOnlyResponse();
  }

  const readOnly = await checkReadOnly(admin, 'projects', item.project_id, profile.role);
  if (readOnly) return readOnly;

  let formData;
  try { formData = await request.formData(); }
  catch { return Response.json({ error: 'Érvénytelen feltöltési kérés' }, { status: 400 }); }

  const file = formData.get('file');
  if (!file || !(file instanceof File)) return Response.json({ error: 'Nincs fájl' }, { status: 400 });
  if (file.size > MAX_SIZE_BYTES) return Response.json({ error: 'A fájl túl nagy (max 20 MB)' }, { status: 400 });

  const mimeType = file.type || 'application/octet-stream';
  // A file the browser would run as a page is never stored
  if (/html|svg|xml|javascript/i.test(mimeType) || /\.(html?|xhtml|svg|xml|m?js)$/i.test(file.name || ''))
    return Response.json({ error: 'Ez a fájltípus nem tölthető fel' }, { status: 400 });
  const key = paymentFileKey(user.id, file.name);
  const buffer = Buffer.from(await file.arrayBuffer());

  try { await uploadToR2(key, buffer, mimeType); }
  catch (err) { return Response.json({ error: `Feltöltési hiba: ${err.message}` }, { status: 500 }); }

  const publicUrl = r2PublicUrl(key);

  const { data: record, error: dbErr } = await admin.from('payment_item_files').insert([{
    item_id: itemId,
    uploaded_by: user.id,
    file_url: publicUrl,
    storage_path: key,
    file_name: file.name,
    mime_type: mimeType,
  }]).select().single();

  if (dbErr) return Response.json({ error: `DB hiba: ${dbErr.message}` }, { status: 500 });
  logAudit({ entityId: user.id, userId: user.id, userName: profile.display_name || '', action: 'Payment file uploaded', targetType: 'payment_file', targetId: record.id, targetName: file.name, details: { item_id: itemId } });
  return Response.json({ file: record });
}
