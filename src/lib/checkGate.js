import { FEATURE_GATES, TIER_RANK, getEffectiveTier } from './featureGates';

/**
 * Backend feature gate. Call this in every API route before feature-specific logic.
 * Superadmins always pass.
 *
 * @param {object}  profile      — from Supabase profiles table
 * @param {string}  feature      — key from FEATURE_GATES
 * @param {object}  [opts]
 * @param {boolean} [opts.inCollective] — true when the document/action is in a collective workspace
 * @returns {{ allowed: boolean, upgradeTarget?: string, error?: string }}
 *
 * Usage:
 *   // Personal context:
 *   const gate = checkGate(profile, 'document_create');
 *
 *   // Collective context (e.g. document belongs to a collective):
 *   const gate = checkGate(profile, 'document_create', { inCollective: !!doc.collective_id });
 *
 *   if (!gate.allowed)
 *     return Response.json({ error: gate.error, upgrade_required: gate.upgradeTarget }, { status: 403 });
 */
export function checkGate(profile, feature, opts = {}) {
  const gate = FEATURE_GATES[feature];
  if (!gate) throw new Error(`Unknown feature gate: "${feature}". Add it to src/lib/featureGates.js`);
  if (profile?.role === 'superadmin') return { allowed: true };

  const effectiveTier = getEffectiveTier(profile);
  const minTier = (opts.inCollective && gate.collectiveMinTier) ? gate.collectiveMinTier : gate.minTier;
  const allowed = TIER_RANK[effectiveTier] >= TIER_RANK[minTier];

  if (!allowed) {
    const tierLabel = minTier === 'basic' ? 'Alap' : 'Prémium';
    return {
      allowed: false,
      upgradeTarget: minTier,
      error: `Ez a funkció ${tierLabel} előfizetést igényel.`,
    };
  }
  return { allowed: true };
}
