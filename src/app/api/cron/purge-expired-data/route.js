import { isCronRequest } from '@/lib/cronAuth';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { withFailureAlert } from '@/lib/alertOwner';

// Daily: removes the addresses of deleted accounts once their 12 months are over.
async function purge(request) {
  if (!isCronRequest(request)) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const { data, error } = await createAdminClient()
    .from('trial_emails').delete().lt('expires_at', new Date().toISOString()).select('user_id');
  if (error) return Response.json({ error: error.message }, { status: 500 });

  if (data?.length) await logAudit({ userName: 'cron', action: 'Deleted accounts\' addresses purged', targetType: 'account', details: { count: data.length } });
  return Response.json({ purged: data?.length || 0 });
}

export const GET = withFailureAlert('Cron: purge expired data', purge);
