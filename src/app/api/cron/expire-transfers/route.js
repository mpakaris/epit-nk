import { isCronRequest } from '@/lib/cronAuth';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { withFailureAlert } from '@/lib/alertOwner';

const TABLE_MAP = { project: 'projects', quote: 'quotes', survey: 'surveys' };

// Called by Vercel Cron (daily). Auto-rejects pending transfer requests
// older than 7 days and locks the associated document.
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
    const table = TABLE_MAP[req.document_type];
    if (!table) continue;

    // Lock the document
    const { error: lockError } = await admin.from(table)
      .update({ locked_reason: 'transfer_expired', locked_at: new Date().toISOString() })
      .eq('id', req.document_id);

    // Mark request as expired (reuse 'rejected' status, distinguish via locked_reason on doc)
    // Left pending, so that the next run tries again
    if (lockError) { failed++; continue; }

    const { error: markError } = await admin.from('transfer_requests')
      .update({ status: 'transfer_expired', resolved_at: new Date().toISOString() })
      .eq('id', req.id);
    if (markError) { failed++; continue; }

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

    count++;
  }

  return Response.json({ expired: count, failed }, { status: failed ? 500 : 200 });
}

export const GET = withFailureAlert('Cron: expire transfers', expireTransfers);
