'use client';
import { FEATURE_GATES, TIER_RANK, getEffectiveTier } from '@/lib/featureGates';
import { useApp } from '@/context/AppContext';

/**
 * Frontend feature gate hook. Use in every component instead of checking
 * subscription_tier, isEffectivePremium, or isSuperAdmin directly.
 * Mobile and desktop both use this — no separate versions.
 *
 * Automatically applies stricter collective rules when the active workspace
 * is a collective. Pass `inCollective` explicitly to override — useful in
 * create-document forms where the user selects a workspace before it activates.
 *
 * @param {string}   feature       — key from FEATURE_GATES
 * @param {object}   [opts]
 * @param {boolean}  [opts.inCollective] — override collective context detection
 * @returns {{ allowed: boolean, upgradeTarget: string|null, effectiveTier: string, limit: number|null }}
 *
 * Usage:
 *   // Auto-detects active workspace:
 *   const { allowed } = useFeatureGate('document_create');
 *
 *   // Form with workspace picker — pass selected context explicitly:
 *   const { allowed } = useFeatureGate('document_create', { inCollective: selectedWs !== 'personal' });
 */
export function useFeatureGate(feature, opts = {}) {
  const { currentUser, activeCollectiveId } = useApp();
  const gate = FEATURE_GATES[feature];
  if (!gate) throw new Error(`Unknown feature gate: "${feature}". Add it to src/lib/featureGates.js`);

  const effectiveTier = getEffectiveTier(currentUser);

  // Determine collective context: explicit override > active workspace
  const inCollective = opts.inCollective !== undefined
    ? opts.inCollective
    : !!activeCollectiveId;

  // Use collectiveMinTier when in collective context, fallback to minTier
  const minTier = (inCollective && gate.collectiveMinTier) ? gate.collectiveMinTier : gate.minTier;

  const allowed = TIER_RANK[effectiveTier] >= TIER_RANK[minTier];

  return {
    allowed,
    upgradeTarget: allowed ? null : minTier,
    effectiveTier,
    inCollective,
    limit: gate.limit ?? null,
  };
}
