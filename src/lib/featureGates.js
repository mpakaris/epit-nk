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
  pre_check:              { minTier: 'premium' },
  client_portal:          { minTier: 'basic' },
  // Premium extras of the public website (images, no publish warning)
  website_premium:        { minTier: 'premium' },
  calendar:               { minTier: 'basic' },
  // Emails to a client after the work: review request, next project, bonus offer
  aftersales:             { minTier: 'basic' },

  // ── Templates ────────────────────────────────────────────────────
  // Every tier may apply the default templates in a survey or offer
  templates_default:      { minTier: 'free' },
  // Copies and own templates: Basic has a limit (lib/templateLimit.js), Premium has none
  templates_duplicate:    { minTier: 'basic' },
  // Basic+ can apply their own templates
  templates_manual:       { minTier: 'basic' },
  // Basic+ can create/approve own templates, up to the same limit
  templates_own:          { minTier: 'basic' },
  // AI generation from uploaded quotes: Premium unlimited, Basic once (profiles.ai_templates_generated)
  templates_ai:           { minTier: 'basic' },

  // ── Media ────────────────────────────────────────────────────────
  video_upload:           { minTier: 'premium' },

  // ── AI features (Premium only) ───────────────────────────────────
  ai_prompts:             { minTier: 'premium', limit: 20 },
  // Basic+: uploads feed templates_ai
  upload_quotes:          { minTier: 'basic' },

  // ── Data sources (Premium only) ──────────────────────────────────
  pricing_db:             { minTier: 'premium' },
  knowledge_db:           { minTier: 'premium' },

  // ── Collectives (Premium only) ───────────────────────────────────
  collective_access:      { minTier: 'premium' },
};

/** Photos per survey/quote section by tier; mirrors the defaults of getMediaLimits (API). */
export const PHOTOS_PER_SECTION = { free: 0, basic: 10, premium: 25 };
