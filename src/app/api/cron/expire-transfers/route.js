import { isCronRequest } from '@/lib/cronAuth';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { notifyTransfer } from '@/lib/transferMail';
import { withFailureAlert } from '@/lib/alertOwner';

// Called by Vercel Cron (daily). Auto-rejects pending transfer requests
// older than 7 days. The document stays as it is.
async function expireTransfers(request) {
  if (!isCronRequest(request))
    return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const admin = createAdminClient();
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 7);

  const { data: expired, error } = await admin
    .from('transfer_requests')
    .select('id, document_type, document_id, document_title, from_user_id, collective_id')
    .eq('status', 'pending')
    .lt('created_at', cutoff.toISOString());

  if (error) return Response.json({ error: error.message }, { status: 500 });
  if (!expired || expired.length === 0) return Response.json({ expired: 0 });

  let count = 0;
  let failed = 0;
  for (const req of expired) {
    // Left pending on failure, so that the next run tries again
    const { data: changed, error: markError } = await admin.from('transfer_requests')
      .update({ status: 'transfer_expired', resolved_at: new Date().toISOString() })
      .eq('id', req.id).eq('status', 'pending').select('id');
    if (markError) { failed++; continue; }
    if (!changed?.length) continue; // answered while this ran

    logAudit({
      entityId:   req.collective_id,
      userId:     req.from_user_id,
      userName:   'cron',
      action:     'Áthelyezési kérelem lejárt (automatikus)',
      targetType: req.document_type,
      targetId:   req.document_id,
      targetName: req.document_title,
      details:    { request_id: req.id },
    });

    await notifyTransfer(admin, 'expired', req);
    count++;
  }

  return Response.json({ expired: count, failed }, { status: failed ? 500 : 200 });
}

export const GET = withFailureAlert('Cron: expire transfers', expireTransfers);
