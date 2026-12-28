import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { notifyTransfer } from '@/lib/transferMail';
import { moveCard, requestGone } from '@/lib/moveCard';
import { isActiveMember } from '@/lib/docAccess';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';

const TABLE_MAP = { project: 'projects', quote: 'quotes', survey: 'surveys' };

export async function PATCH(request, { params }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const admin = createAdminClient();
  const { id } = await params;
  const { action } = await request.json();

  if (!['accept', 'reject', 'retract'].includes(action))
    return Response.json({ error: 'Érvénytelen művelet.' }, { status: 400 });

  // Fetch the pending request
  const { data: req } = await admin
    .from('transfer_requests')
    .select('*')
    .eq('id', id)
    .eq('status', 'pending')
    .maybeSingle();

  if (!req) return Response.json({ error: 'A kérelem nem található.' }, { status: 404 });

  // Retract — only the original requester
  if (action === 'retract') {
    if (req.from_user_id !== user.id)
      return Response.json({ error: 'Csak a kérelmező vonhatja vissza a kérelmet.' }, { status: 403 });
    const { data: changed, error } = await admin
      .from('transfer_requests')
      .update({ status: 'retracted', resolved_at: new Date().toISOString(), resolved_by: user.id })
      .eq('id', id).eq('status', 'pending').select('id');
    if (error) return Response.json({ error: 'Hiba a visszavonáskor.' }, { status: 500 });
    if (!changed?.length) return requestGone();

    const { data: prof } = await admin.from('profiles').select('display_name').eq('id', user.id).single();
    logAudit({
      entityId:   req.collective_id,
      userId:     user.id,
      userName:   prof?.display_name || user.email,
      action:     'Áthelyezési kérelem visszavonva',
      targetType: req.document_type,
      targetId:   req.document_id,
      targetName: req.document_title,
      details:    { request_id: id },
    });

    return Response.json({ ok: true });
  }

  // Accept / reject — only the collective owner
  const { data: membership } = await admin
    .from('collective_members')
    .select('role')
    .eq('user_id', user.id)
    .eq('collective_id', req.collective_id)
    .eq('status', 'active')
    .maybeSingle();

  if (!membership || membership.role !== 'owner')
    return Response.json({ error: 'Csak a kollektíva tulajdonosa dönthet a kérelemről.' }, { status: 403 });

  const table = TABLE_MAP[req.document_type];
  if (!table) return Response.json({ error: 'Ismeretlen dokumentumtípus.' }, { status: 400 });

  if (action === 'accept') {
    // The document may have become read-only since the request was sent
    const { data: doc } = await admin
      .from(table).select('owner_id, collective_id, is_seed, is_read_only')
      .eq('id', req.document_id).is('deleted_at', null).maybeSingle();
    if (!doc || doc.is_seed || doc.is_read_only)
      return Response.json({ error: 'A mintadokumentum és a csak olvasható dokumentum nem helyezhető át.' }, { status: 403 });

    // It must still be the requester's personal document
    if (doc.owner_id !== req.from_user_id || doc.collective_id)
      return Response.json({ error: 'A dokumentum már nem helyezhető át.' }, { status: 409 });

    const frozen = await checkCollectiveStatus(admin, req.collective_id);
    if (frozen) return frozen;

    // Somebody who has since been removed no longer hands anything over
    if (!await isActiveMember(admin, req.collective_id, req.from_user_id))
      return Response.json({ error: 'A kérelmező már nem tagja a kollektívának.' }, { status: 409 });

    // The team owner takes over the whole card; the request is answered in the same transaction
    const refused = await moveCard(admin, { table, documentId: req.document_id, from: req.from_user_id, to: user.id, collectiveId: req.collective_id, requestId: id });
    if (refused) return refused;
  }
  // A rejection leaves the document as it is: it stays the sender's, fully usable

  if (action === 'reject') {
    const { data: changed, error: reqErr } = await admin
      .from('transfer_requests')
      .update({ status: 'rejected', resolved_at: new Date().toISOString(), resolved_by: user.id })
      .eq('id', id).eq('status', 'pending').select('id');
    if (reqErr) return Response.json({ error: 'Hiba az állapot frissítésekor.' }, { status: 500 });
    if (!changed?.length) return requestGone();
  }

  const { data: prof } = await admin.from('profiles').select('display_name').eq('id', user.id).single();
  logAudit({
    entityId:   req.collective_id,
    userId:     user.id,
    userName:   prof?.display_name || user.email,
    action:     action === 'accept' ? 'Áthelyezés elfogadva' : 'Áthelyezés visszautasítva',
    targetType: req.document_type,
    targetId:   req.document_id,
    targetName: req.document_title,
    details:    { request_id: id, from_user_id: req.from_user_id },
  });

  await notifyTransfer(admin, action === 'accept' ? 'accepted' : 'rejected', req);

  return Response.json({ ok: true });
}
