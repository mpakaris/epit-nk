import { createAdminClient } from '@/lib/supabase/admin';
import { getEffectiveTier } from '@/lib/featureGates';


export async function hasPendingTransfer(documentType, documentId) {
  const admin = createAdminClient();
  const { data } = await admin
    .from('transfer_requests')
    .select('id')
    .eq('document_type', documentType)
    .eq('document_id', documentId)
    .eq('status', 'pending')
    .maybeSingle();
  return !!data;
}

// Returns { allowed, reason } — whether the user can unlock a locked document to personal space.
// Basic and Premium have no document limit; on Free only the seed documents stay usable.
export function canUnlockToPersonal(profile, doc) {
  if (profile?.role === 'superadmin') return { allowed: true };
  if (getEffectiveTier(profile) !== 'free') return { allowed: true };
  if (doc?.is_seed) return { allowed: true };
  return { allowed: false, reason: 'subscription_required' };
}
