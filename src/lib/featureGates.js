// NEVER check subscription_tier directly in routes or components.
// Always use checkGate() (backend) or useFeatureGate() (frontend).
// To change a tier rule: edit FEATURE_GATES here, nowhere else.

export const TIER_RANK = { free: 0, basic: 1, premium: 2 };

/**
 * Pure tier resolver — no server deps, safe for client and server.
 * @returns {'free' | 'basic' | 'premium'}
 */
export function getEffectiveTier(profile) {
  if (!profile) return 'free';
  if (profile.role === 'superadmin') return 'premium';
  if (profile.subscription_tier === 'premium' || profile.is_subscription_premium) return 'premium';
  if (profile.trial_ends_at && new Date(profile.trial_ends_at) > new Date()) return 'premium';
  if (profile.subscription_tier === 'basic') return 'basic';
  return 'free';
}

export const FEATURE_GATES = {
  // ── Document creation ────────────────────────────────────────────
  // Personal workspace: Basic+. Collective workspace: Premium only.
  document_create:        { minTier: 'basic', collectiveMinTier: 'premium' },

  // ── Core features (Basic+) ───────────────────────────────────────
  pre_check:              { minTier: 'basic' },
  client_portal:          { minTier: 'basic' },
  website:                { minTier: 'basic' },
  calendar:               { minTier: 'basic' },

  // ── Templates ────────────────────────────────────────────────────
  // Basic+ can duplicate platform templates (up to 5)
  templates_duplicate:    { minTier: 'basic', limit: 5 },
  // Basic+ can apply templates in survey/quote UI (no limit on apply)
  templates_manual:       { minTier: 'basic' },
  // Basic+ can create/approve own templates, limit 5
  templates_own:          { minTier: 'basic', limit: 5 },
  // Basic+ can run AI generation from uploaded quotes
  templates_ai:           { minTier: 'basic' },

  // ── Media ────────────────────────────────────────────────────────
  video_upload:           { minTier: 'premium' },

  // ── AI features (Premium only) ───────────────────────────────────
  ai_prompts:             { minTier: 'premium', limit: 20 },
  upload_quotes:          { minTier: 'premium' },

  // ── Data sources (Premium only) ──────────────────────────────────
  pricing_db:             { minTier: 'premium' },
  knowledge_db:           { minTier: 'premium' },

  // ── Collectives (Premium only) ───────────────────────────────────
  collective_access:      { minTier: 'premium' },
};
