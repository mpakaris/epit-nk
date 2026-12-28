import { isCronRequest } from '@/lib/cronAuth';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { purgeChecks } from '@/lib/businessProfile/saved';
import { purgeAuditLogs } from '@/lib/auditRetention';
import { withFailureAlert } from '@/lib/alertOwner';

// Daily: removes the addresses of deleted accounts once their 12 months are over,
// and saved business profile checks that are deleted or over a year old.
async function purge(request) {
  if (!isCronRequest(request)) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const admin = createAdminClient();
  // First, and without throwing: the privacy page's promise does not wait on the rest
  const audit = await purgeAuditLogs(admin);
  const { data, error } = await admin
    .from('trial_emails').delete().lt('expires_at', new Date().toISOString()).select('user_id');
  if (error) return Response.json({ error: error.message }, { status: 500 });

  if (data?.length) await logAudit({ userName: 'cron', action: 'Deleted accounts\' addresses purged', targetType: 'account', details: { count: data.length } });
  const checks = await purgeChecks(admin);
  if (checks) await logAudit({ userName: 'cron', action: 'Old business profile checks purged', targetType: 'business_profile', details: { count: checks } });
  if (audit.error) return Response.json({ error: audit.error }, { status: 500 });
  return Response.json({ purged: data?.length || 0, checks, auditLogs: audit.removed });
}

export const GET = withFailureAlert('Cron: purge expired data', purge);
