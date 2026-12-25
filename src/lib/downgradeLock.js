import { logAudit } from '@/lib/audit';
import { seedPersonalDocs } from '@/lib/seedPersonalDocs';

/**
 * Applies the downgrade write-lock when a user's access drops to Free.
 * - Makes sure the seed documents exist first.
 * - Locks every non-seed personal document (is_read_only = true). Seeds stay writable.
 *   A type whose seed could not be created is left untouched.
 * - Freezes the user's inclusive collective (if any).
 *
 * Does NOT set subscription_tier — the caller is responsible for writing the
 * correct tier before calling this function. Superadmins are never locked.
 *
 * Safe to call multiple times — idempotent.
 */
export async function applyDowngradeLock(userId, admin) {
  const { data: profile } = await admin.from('profiles').select('role').eq('id', userId).maybeSingle();
  if (profile?.role === 'superadmin') return;

  const { failed } = await seedPersonalDocs(admin, userId);

  for (const table of ['surveys', 'quotes', 'projects']) {
    if (failed.includes(table)) {
      console.error(`[applyDowngradeLock] no seed in ${table} for user ${userId}; not locking this type`);
      continue;
    }
    const { error } = await admin.from(table)
      .update({ is_read_only: true })
      .eq('owner_id', userId)
      .is('collective_id', null)
      .is('deleted_at', null)
      .eq('is_seed', false);
    if (error) console.error(`[applyDowngradeLock] ${table} update failed for user ${userId}:`, error.message);
  }

  await freezeInclusiveCollective(userId, admin);

  logAudit({ userId, action: 'Downgrade lock applied', targetType: 'user', targetId: userId, details: { reason: 'trial_expired_or_premium_revoked' } });
}

/**
 * Retracts the open invitations of frozen collectives. Invitations live in
 * collective_invitations; 'invited' member rows are legacy and need migration 213.
 */
export async function retractPendingInvitations(admin, collectiveIds) {
  for (const [table, open] of [['collective_invitations', 'pending'], ['collective_members', 'invited']]) {
    const { error } = await admin.from(table)
      .update({ status: 'retracted' })
      .in('collective_id', collectiveIds)
      .eq('status', open);
    if (error) console.error(`[retractPendingInvitations] ${table} update failed:`, error.message);
  }
}

/**
 * Freezes the user's active inclusive collective and retracts its pending invitations.
 * The inclusive collective is part of Premium, so it applies to Free and Basic alike.
 * Paid collectives are not touched. No-op when there is nothing to freeze.
 */
export async function freezeInclusiveCollective(userId, admin) {
  const { data: memberships } = await admin.from('collective_members')
    .select('collective_id')
    .eq('user_id', userId)
    .eq('role', 'owner')
    .eq('status', 'active');

  const ownedIds = (memberships || []).map(m => m.collective_id);
  if (!ownedIds.length) return;

  const { data: collectives } = await admin.from('collectives')
    .select('id, is_inclusive, status')
    .in('id', ownedIds)
    .is('deleted_at', null);

  const inclusiveIds = (collectives || [])
    .filter(c => c.is_inclusive && c.status === 'active')
    .map(c => c.id);
  if (!inclusiveIds.length) return;

  const { error } = await admin.from('collectives')
    .update({ status: 'frozen', subscription_status: 'canceled' })
    .in('id', inclusiveIds);
  if (error) console.error(`[freezeInclusiveCollective] freeze failed for user ${userId}:`, error.message);

  await retractPendingInvitations(admin, inclusiveIds);

  for (const id of inclusiveIds) {
    logAudit({ userId, action: 'Inclusive collective frozen', targetType: 'collective', targetId: id, details: { reason: 'premium_access_ended' } });
  }
}

/**
 * Clears the downgrade write-lock when the user gets Basic or Premium access.
 * Sets is_read_only = false on all personal docs.
 * Does NOT unfreeze paid collectives — owner must reactivate those via Creem.
 * The inclusive collective is unfrozen by grantPremium() separately.
 */
export async function clearDowngradeLock(userId, admin, reason = 'premium_granted') {
  for (const table of ['surveys', 'quotes', 'projects']) {
    const { error } = await admin.from(table)
      .update({ is_read_only: false })
      .eq('owner_id', userId)
      .is('collective_id', null)
      .is('deleted_at', null)
      .eq('is_read_only', true);
    if (error) console.error(`[clearDowngradeLock] ${table} update failed for user ${userId}:`, error.message);
  }

  logAudit({ userId, action: 'Downgrade lock cleared', targetType: 'user', targetId: userId, details: { reason } });
}

/**
 * Unfreezes the user's inclusive collective when Premium/Trial is re-granted
 * via a direct admin action (not via Creem webhook — that path uses grantPremium()).
 * Paid collectives stay frozen; owner must reactivate those via Creem.
 * Safe to call when no inclusive collective exists (no-op).
 */
export async function unfreezeInclusiveCollective(userId, admin) {
  const { data: memberships } = await admin.from('collective_members')
    .select('collective_id')
    .eq('user_id', userId)
    .eq('role', 'owner')
    .eq('status', 'active');

  const ownedIds = (memberships || []).map(m => m.collective_id);
  if (!ownedIds.length) return;

  const { data: collectives } = await admin.from('collectives')
    .select('id, is_inclusive, status')
    .in('id', ownedIds)
    .is('deleted_at', null);

  const inclusive = (collectives || []).find(c => c.is_inclusive);
  if (!inclusive) return;

  if (inclusive.status !== 'active') {
    await admin.from('collectives')
      .update({ status: 'active', subscription_status: 'active' })
      .eq('id', inclusive.id);
    logAudit({ userId, action: 'Inclusive collective unfrozen (admin tier upgrade)', targetType: 'collective', targetId: inclusive.id, details: { reason: 'admin_tier_upgrade' } });
  }
}
