// The audit log is kept for 12 months (privacy page). A deleted account's rows lose
// its personal data at once; the daily cron removes every row once its year is over.
import { logAudit } from '@/lib/audit';

export const AUDIT_KEEP_MONTHS = 12;
const GONE = 'Törölt felhasználó';

async function run(query) {
  const { error } = await query;
  if (error) throw new Error(`The account was not deleted: ${error.message}`);
}

export async function anonymizeAuditTrail(admin, userId, email) {
  const logs = () => admin.from('audit_logs');
  await run(logs().update({ user_name: GONE, target_name: null }).eq('user_id', userId));
  // A team's offers and projects stay, and so does what their history screen shows
  await run(logs().update({ details: null }).eq('user_id', userId)
    .or(`target_type.is.null,target_type.not.in.(quote,project),details->>workspace_id.eq.${userId}`));
  await run(logs().update({ target_name: null, details: null }).eq('target_id', userId));
  // Invitations and removals written by others name the person by address
  if (email?.includes('@')) {
    await run(logs().update({ target_name: null }).in('target_name', [...new Set([email, email.trim().toLowerCase()])]));
  }
}

/** Never throws, so one failed clean-up does not stop the others. */
export async function purgeAuditLogs(admin, now = new Date()) {
  const cutoff = new Date(now);
  cutoff.setMonth(cutoff.getMonth() - AUDIT_KEEP_MONTHS);
  const { count, error } = await admin.from('audit_logs').delete({ count: 'exact' }).lt('created_at', cutoff.toISOString());
  if (error) return { removed: 0, error: error.message };
  if (count) await logAudit({ userName: 'cron', action: 'Old audit logs purged', targetType: 'account', details: { count } });
  return { removed: count || 0, error: null };
}
