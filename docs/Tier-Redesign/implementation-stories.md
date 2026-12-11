# Tier Redesign — Implementation Stories

> **Status: COMPLETE** — All phases shipped 2026-12-11.
> **Project:** OkosSzaki — 3-tier subscription model (Free / Basic / Premium)
> **Created:** 2026-12-10
> **Source of truth for rules:** `PRICING.md` in repo root (fully updated)
> **Execution order:** Phase 1 → (Phase 2 + Phase 3 + Phase 4 in parallel) → Phase 5

## Implementation deviations from original plan

| Story | Deviation |
|---|---|
| US-F-04 | `getEffectiveTier` moved to `featureGates.js` (not `subscriptionLimits.js`) — client components can't import server modules. `subscriptionLimits.js` re-exports it. |
| US-F-02/F-03 | `useFeatureGate` and `checkGate` gained `opts.inCollective` parameter. `document_create` has `collectiveMinTier: 'premium'` — Basic users cannot create documents in collective workspaces. |
| US-B-01 | No route change needed — `/api/checkout` already accepts `productId` from client. |
| US-UI-01 | `UpgradePrompt` gained a controlled mode (`isOpen`/`onClose`) so existing buttons can open the upgrade overlay without rendering a separate trigger. |
| Bug fix | `revokePremium` was writing `'basic'` — corrected to `'free'`. |
| Bug fix | SA console was calling `applyDowngradeLock` for Basic tier — corrected to `clearDowngradeLock`. |
| Post-ship | Dashboard workspace status banners removed (mobile + desktop). Banners now only inside pods. |
| Post-ship | Profile pages updated for 4-tier badge display. |
| Post-ship | `CollectiveSubscriptionModal` updated: Sheet on mobile, Modal on desktop. |

---

## Codebase Context (read this once — applies to all stories)

**Stack:** Next.js App Router + Supabase (Postgres + Auth). `src/app/[locale]/` = all pages. API routes = `src/app/api/`. `proxy.js` = middleware (NOT `middleware.js`).

**Supabase clients:**
- `createClient()` from `@/lib/supabase/server` — verifies JWT, use in API routes
- `createAdminClient()` from `@/lib/supabase/admin` — bypasses RLS, all API routes use this for data

**AppContext** (`src/context/AppContext.jsx`) exports: `currentUser`, `activeCollectiveId`, `isSuperAdmin`, `isAdmin`, `isDemoMode`, and data arrays. `currentUser` has `subscription_tier`, `is_subscription_premium`, `trial_ends_at`.

**Two UI trees — NEVER mix:**
- Mobile (≤767px): `src/components/mobile/`, `src/app/[locale]/*/mobile/`
- Desktop (≥768px): `src/components/desktop/`, `src/app/[locale]/*/desktop/`
- Shared: `src/lib/`, `src/hooks/`, `src/context/`, API routes, `messages/*.json`

**Translations:** Every visible string must be in `messages/hu.json`, `messages/de.json`, `messages/en.json`. Validate after edits: `node -e "JSON.parse(require('fs').readFileSync('messages/hu.json','utf8'))"`. Run after every locale change: `npx vitest run tests/i18n.test.js`.

**Lint:** `npm run lint` must pass before every story is marked done.

**Current tier DB values (BEFORE this migration):**
- `'basic'` = old free tier (no payment required) — will become `'free'`
- `'trial'` = 14-day trial
- `'premium'` = paid premium

**New tier DB values (AFTER this migration):**
- `'free'` = no payment, seed docs only (replaces old `'basic'`)
- `'basic'` = paid 3.999 Ft/hó, unlimited docs, no AI, no collectives
- `'trial'` = 14-day trial, same as premium (20 AI calls/month)
- `'premium'` = paid 7.999 Ft/hó, full product

---

## PHASE 1 — Foundation
> All Phase 1 stories MUST be complete before any Phase 2/3/4 work begins.
> Within Phase 1: US-F-01, US-F-02, US-F-03 can run in parallel. US-F-04 depends on US-F-01. US-DB-01 is independent.

---

### US-F-01: Create featureGates.js — single source of truth

**Epic:** Foundation
**Priority:** P0 — Everything depends on this
**Depends on:** Nothing
**Parallel-safe with:** US-F-02, US-F-03, US-DB-01

#### Background
Currently permission logic is scattered across individual API routes and UI components. This story creates the one file that defines ALL feature-to-tier mappings. Future tier changes = edit this file only.

#### What to build

Create `src/lib/featureGates.js`:

```js
// NEVER check subscription_tier directly in routes or components.
// Always use checkGate() (backend) or useFeatureGate() (frontend).
// To change a tier rule: edit FEATURE_GATES here, nowhere else.

export const TIER_RANK = { free: 0, basic: 1, premium: 2 };

export const FEATURE_GATES = {
  // ── Document creation ────────────────────────────────────────────
  document_create:        { minTier: 'basic' },

  // ── Core features (Basic+) ───────────────────────────────────────
  pre_check:              { minTier: 'basic' },
  client_portal:          { minTier: 'basic' },
  website:                { minTier: 'basic' },
  calendar:               { minTier: 'basic' },

  // ── Templates ────────────────────────────────────────────────────
  templates_manual:       { minTier: 'basic', limit: 5 },
  templates_ai:           { minTier: 'premium' },

  // ── Media ─────────────────────────────────────────────────────────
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
```

#### Files to create
- `src/lib/featureGates.js` — new file, content above

#### Acceptance Criteria
- [ ] File exists at `src/lib/featureGates.js`
- [ ] `FEATURE_GATES` and `TIER_RANK` are named exports
- [ ] All 14 feature keys are present
- [ ] `npm run lint` passes

---

### US-F-02: Create useFeatureGate hook — frontend gate

**Epic:** Foundation
**Priority:** P0
**Depends on:** US-F-01 (featureGates.js must exist)
**Parallel-safe with:** US-F-03, US-DB-01

#### Background
Components currently check `isSuperAdmin`, `isEffectivePremium`, or `subscription_tier` directly. This hook replaces all of that with a single call. Mobile and desktop both use it — no separate logic.

#### What to build

Create `src/hooks/useFeatureGate.js`:

```js
'use client';
import { FEATURE_GATES, TIER_RANK } from '@/lib/featureGates';
import { getEffectiveTier } from '@/lib/subscriptionLimits';
import { useApp } from '@/context/AppContext';

/**
 * Returns gate status for a named feature.
 * @param {string} feature — key from FEATURE_GATES
 * @returns {{ allowed: boolean, upgradeTarget: string|null, effectiveTier: string }}
 */
export function useFeatureGate(feature) {
  const { currentUser } = useApp();
  const gate = FEATURE_GATES[feature];
  if (!gate) throw new Error(`Unknown feature gate: "${feature}". Add it to src/lib/featureGates.js`);
  const effectiveTier = getEffectiveTier(currentUser);
  const allowed = TIER_RANK[effectiveTier] >= TIER_RANK[gate.minTier];
  return {
    allowed,
    upgradeTarget: allowed ? null : gate.minTier,
    effectiveTier,
    limit: gate.limit ?? null,
  };
}
```

**Note:** `getEffectiveTier` must exist in `src/lib/subscriptionLimits.js` before this hook works. It is added in US-F-04. If running this story in parallel, stub the import.

#### Files to create
- `src/hooks/useFeatureGate.js` — new file, content above

#### Acceptance Criteria
- [ ] File exists at `src/hooks/useFeatureGate.js`
- [ ] Hook reads `currentUser` from AppContext
- [ ] Returns `{ allowed, upgradeTarget, effectiveTier, limit }`
- [ ] Throws a named error for unknown features (dev safety)
- [ ] `npm run lint` passes

---

### US-F-03: Create checkGate.js — backend gate

**Epic:** Foundation
**Priority:** P0
**Depends on:** US-F-01 (featureGates.js must exist)
**Parallel-safe with:** US-F-02, US-DB-01

#### Background
API routes currently do ad-hoc permission checks (`if (!isEffectivePremium(profile)) return 403`). This utility replaces all of that. Every API route calls `checkGate(profile, 'feature_name')` and gets a consistent result.

#### What to build

Create `src/lib/checkGate.js`:

```js
import { FEATURE_GATES, TIER_RANK } from './featureGates';
import { getEffectiveTier } from './subscriptionLimits';

/**
 * Backend feature gate. Call this in every API route before feature-specific logic.
 * Superadmins always pass.
 *
 * @param {object} profile — from Supabase profiles table
 * @param {string} feature — key from FEATURE_GATES
 * @returns {{ allowed: boolean, upgradeTarget?: string, error?: string }}
 */
export function checkGate(profile, feature) {
  const gate = FEATURE_GATES[feature];
  if (!gate) throw new Error(`Unknown feature gate: "${feature}". Add it to src/lib/featureGates.js`);
  if (profile?.role === 'superadmin') return { allowed: true };
  const effectiveTier = getEffectiveTier(profile);
  const allowed = TIER_RANK[effectiveTier] >= TIER_RANK[gate.minTier];
  if (!allowed) {
    const tierLabel = gate.minTier === 'basic' ? 'Alap' : 'Prémium';
    return {
      allowed: false,
      upgradeTarget: gate.minTier,
      error: `Ez a funkció ${tierLabel} előfizetést igényel.`,
    };
  }
  return { allowed: true };
}
```

Usage pattern in every API route:
```js
import { checkGate } from '@/lib/checkGate';
// ...
const gate = checkGate(profile, 'ai_prompts');
if (!gate.allowed)
  return Response.json({ error: gate.error, upgrade_required: gate.upgradeTarget }, { status: 403 });
```

#### Files to create
- `src/lib/checkGate.js` — new file, content above

#### Acceptance Criteria
- [ ] File exists at `src/lib/checkGate.js`
- [ ] Superadmins always return `{ allowed: true }`
- [ ] Unknown feature throws named error
- [ ] Returns `upgrade_required`-compatible `upgradeTarget` field
- [ ] `npm run lint` passes

---

### US-F-04: Update subscriptionLimits.js — add getEffectiveTier

**Epic:** Foundation
**Priority:** P0
**Depends on:** US-F-01 (featureGates.js — for TIER_RANK reference), but can be done without it
**Parallel-safe with:** US-DB-01

#### Background
`src/lib/subscriptionLimits.js` currently has `isEffectivePremium(profile)` which only distinguishes premium vs non-premium. With 3 tiers, we need `getEffectiveTier(profile)` returning `'free' | 'basic' | 'premium'`. The old `isEffectivePremium` must remain for backwards compatibility — it now delegates to `getEffectiveTier`.

#### Current file
`src/lib/subscriptionLimits.js` — read this file before editing.

#### Changes

Add `getEffectiveTier` above `isEffectivePremium`, then update `isEffectivePremium` to delegate:

```js
/**
 * Returns the effective tier for a profile.
 * - Superadmins always return 'premium'
 * - Trial resolves to 'premium' if unexpired, 'free' if expired
 * - 'basic' = paid Basic tier (3.999 Ft/hó)
 * - 'free' = no payment (was 'basic' before 2026-12-10 migration)
 *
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

export function isEffectivePremium(profile) {
  return getEffectiveTier(profile) === 'premium';
}
```

Also update `checkSectionLimit` and `getMediaLimits` — they currently call `isEffectivePremium()` which is still correct. Leave them as-is; they will get new limit values via updated `pricing_config` keys (see US-DB-01).

#### Files to touch
- `src/lib/subscriptionLimits.js` — add `getEffectiveTier`, update `isEffectivePremium`

#### Acceptance Criteria
- [ ] `getEffectiveTier` is a named export
- [ ] `isEffectivePremium` still works and delegates to `getEffectiveTier`
- [ ] `getEffectiveTier('free user')` → `'free'`
- [ ] `getEffectiveTier('basic user')` → `'basic'`
- [ ] `getEffectiveTier('active trial')` → `'premium'`
- [ ] `getEffectiveTier('expired trial')` → `'free'`
- [ ] `getEffectiveTier('superadmin')` → `'premium'`
- [ ] `npm run lint` passes

---

### US-DB-01: DB Migration — 3-tier schema

**Epic:** Foundation
**Priority:** P0
**Depends on:** Nothing (pure SQL, can run in parallel with all other Phase 1 stories)
**Parallel-safe with:** All Phase 1 stories

#### Background
The DB `subscription_tier` CHECK constraint only allows `('basic', 'trial', 'premium')`. We need to add `'free'` and backfill all existing `'basic'` rows to `'free'`. We also need a new `ai_usage` table and updated `pricing_config` values.

**IMPORTANT:** Apply this migration BEFORE deploying any code that writes the new tier values.

#### What to build

Create `supabase/migrations/<NNN>_three_tier_subscription.sql` where NNN is the next sequential number after the highest existing migration file. Find the highest number with: `ls supabase/migrations/ | sort | tail -5`.

```sql
-- Migration: Three-tier subscription model
-- Applied: manually via Supabase SQL Editor
-- See PRICING.md §9 for full schema reference

-- 1. Add 'free' to the subscription_tier CHECK constraint
--    Drop old constraint, add new one with all 4 values
ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_subscription_tier_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_subscription_tier_check
  CHECK (subscription_tier IN ('free', 'basic', 'trial', 'premium'));

-- 2. Backfill: old 'basic' (unpaid) → new 'free'
UPDATE public.profiles
SET subscription_tier = 'free'
WHERE subscription_tier = 'basic';

-- 3. Update default for new registrations
ALTER TABLE public.profiles
  ALTER COLUMN subscription_tier SET DEFAULT 'free';

-- 4. Create ai_usage table
CREATE TABLE IF NOT EXISTS public.ai_usage (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  year_month TEXT NOT NULL,  -- 'YYYY-MM' e.g. '2026-12'
  call_count INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, year_month)
);

ALTER TABLE public.ai_usage ENABLE ROW LEVEL SECURITY;
CREATE POLICY "deny_all_direct_access" ON public.ai_usage
  AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false);

CREATE INDEX IF NOT EXISTS ai_usage_user_month_idx ON public.ai_usage (user_id, year_month);

-- 5. Update pricing_config — replace old keys with new ones
-- Remove deprecated keys
DELETE FROM public.pricing_config WHERE key IN (
  'basic_max_surveys', 'basic_max_quotes', 'basic_max_projects',
  'basic_max_photos', 'premium_max_photos', 'premium_max_videos',
  'basic_photo_size_mb', 'premium_photo_size_mb', 'premium_video_size_mb',
  'collective_s_huf', 'collective_m_huf', 'collective_l_huf',
  'collective_s_seats', 'collective_m_seats', 'collective_l_seats',
  'premium_monthly_huf', 'seat_monthly_huf'
);

-- Insert new config values
INSERT INTO public.pricing_config (key, value, label) VALUES
  ('premium_monthly_huf',              '7999',  'Prémium előfizetés (Ft/hó)'),
  ('basic_monthly_huf',                '3999',  'Alap előfizetés (Ft/hó)'),
  ('extra_seat_huf',                   '1500',  'Extra kollektíva szék (Ft/szék/hó)'),
  ('basic_max_sections',               '10',    'Alap: max szekció/dokumentum'),
  ('max_items_per_section',            '100',   'Minden csomag: max tétel/szekció'),
  ('basic_max_photos_per_section',     '10',    'Alap: max fotó/szekció'),
  ('basic_max_photos_per_document',    '20',    'Alap: max fotó/dokumentum összesen'),
  ('premium_max_photos_per_section',   '25',    'Prémium: max fotó/szekció'),
  ('premium_max_photos_per_document',  '100',   'Prémium: max fotó/dokumentum összesen'),
  ('premium_max_videos',               '5',     'Prémium: max videó/dokumentum'),
  ('basic_photo_size_mb',              '20',    'Fotó max bemeneti méret (MB)'),
  ('premium_video_size_mb',            '10',    'Prémium: max videó mérete (MB)'),
  ('basic_max_templates',              '5',     'Alap: max saját sablon'),
  ('ai_monthly_prompts',               '20',    'Prémium/Trial: AI hívások/hó'),
  ('trial_days',                       '14',    'Ingyenes próbaidő (nap)'),
  ('payment_grace_days',               '5',     'Fizetési hiba türelmi idő (nap)')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, label = EXCLUDED.label;

-- 6. Update DB trigger for is_subscription_premium sync
--    The trigger checks subscription_tier = 'premium', which is still correct.
--    'basic' and 'free' both → is_subscription_premium = false. No trigger change needed.

-- Verify: should return 0 rows (no remaining old 'basic' values)
-- SELECT COUNT(*) FROM profiles WHERE subscription_tier = 'basic' AND trial_ends_at IS NULL AND is_subscription_premium = false;
```

Apply this in Supabase SQL Editor. No automated runner.

#### Files to create
- `supabase/migrations/<NNN>_three_tier_subscription.sql`

#### Acceptance Criteria
- [ ] Migration applied successfully in Supabase SQL Editor (no errors)
- [ ] `SELECT DISTINCT subscription_tier FROM profiles` returns only values from `('free', 'basic', 'trial', 'premium')`
- [ ] `SELECT COUNT(*) FROM profiles WHERE subscription_tier = 'basic' AND is_subscription_premium = false AND trial_ends_at IS NULL` returns 0 (old basic all backfilled)
- [ ] `ai_usage` table exists with correct columns and RLS enabled
- [ ] `pricing_config` has all new keys with correct values
- [ ] Old S/M/L collective pricing keys are removed

---

## PHASE 2 — Billing
> Depends on: Phase 1 complete (all 5 stories done and deployed)
> Within Phase 2: US-B-01 and US-B-02 can run in parallel. US-B-03 depends on US-B-01 and US-B-02.

---

### US-B-01: Update /api/checkout for Basic tier

**Epic:** Billing
**Priority:** P1
**Depends on:** Phase 1 complete
**Parallel-safe with:** US-B-02

#### Background
`src/app/api/checkout/route.js` currently only creates Premium checkout sessions. It needs to handle a `tier` parameter (`'basic'` or `'premium'`) and select the correct Creem product ID.

New Creem product IDs (must be created in Creem dashboard first):
- `okosszaki_basic` — 3.999 Ft/hó
- `okosszaki_premium` — 7.999 Ft/hó (existing)

#### What to change

Read `src/app/api/checkout/route.js` first. Then:

1. Accept `tier` from request body (`'basic'` or `'premium'`; default `'premium'` for backwards compat)
2. Map tier to Creem product ID:
```js
const PRODUCT_IDS = {
  basic:   process.env.CREEM_BASIC_PRODUCT_ID,
  premium: process.env.CREEM_PREMIUM_PRODUCT_ID,
};
const productId = PRODUCT_IDS[tier] || PRODUCT_IDS.premium;
if (!productId) return Response.json({ error: 'Érvénytelen csomag.' }, { status: 400 });
```
3. Pass `checkout_type: tier` to the success URL so the popup page knows which tier activated.
4. Add `CREEM_BASIC_PRODUCT_ID` to env var references (not values — those go in .env.local and Vercel).

#### Files to touch
- `src/app/api/checkout/route.js` — add tier parameter handling

#### Env vars needed
- `CREEM_BASIC_PRODUCT_ID` — set in .env.local and Vercel after creating in Creem dashboard

#### Acceptance Criteria
- [ ] `POST /api/checkout` with `{ tier: 'basic' }` creates a Basic checkout session
- [ ] `POST /api/checkout` with `{ tier: 'premium' }` or no `tier` creates a Premium session
- [ ] Missing `CREEM_BASIC_PRODUCT_ID` env var returns 500 (fail-closed, see CLAUDE.md R14)
- [ ] Rate limiting still applied (see CLAUDE.md R16)
- [ ] Audit log still fired (see CLAUDE.md R17)
- [ ] `npm run lint` passes

---

### US-B-02: Update /api/webhooks/creem for new tiers

**Epic:** Billing
**Priority:** P1
**Depends on:** Phase 1 complete (specifically US-DB-01 — 'free' must be a valid tier value)
**Parallel-safe with:** US-B-01

#### Background
`src/app/api/webhooks/creem/route.js` currently sets `subscription_tier = 'premium'` on successful checkout. It now needs to set `'basic'` or `'premium'` based on which Creem product triggered the event.

Also: `subscription.expired` and `subscription.canceled` (at period end) must now set tier to `'free'` (not `'basic'`).

#### What to change

Read `src/app/api/webhooks/creem/route.js` first. Then:

1. On `checkout.completed` / `subscription.active`:
```js
const productId = event.data?.product_id ?? event.data?.subscription?.product_id;
const isBasic = productId === process.env.CREEM_BASIC_PRODUCT_ID;
const newTier = isBasic ? 'basic' : 'premium';
await admin.from('profiles').update({ subscription_tier: newTier }).eq('id', userId);
```

2. On `subscription.expired` / `subscription.paused` (immediate downgrade):
```js
await admin.from('profiles').update({
  subscription_tier: 'free',
  trial_ends_at: null,
  is_subscription_premium: false,
}).eq('id', userId);
// If was premium: apply downgrade lock, freeze inclusive collective
```

3. On `subscription.canceled` (freeze at period end — keep tier active until `subscription.expired`):
No change to `subscription_tier` yet. Just set a flag or note; tier changes happen on `expired`.

4. `grantPremium()` and `revokePremium()` helper calls — verify they write `subscription_tier` correctly with new values.

#### Files to touch
- `src/app/api/webhooks/creem/route.js`
- Possibly `src/lib/downgradeLock.js` — verify `revokePremium` writes `'free'` not `'basic'`

#### Acceptance Criteria
- [ ] Basic product webhook → `profiles.subscription_tier = 'basic'`
- [ ] Premium product webhook → `profiles.subscription_tier = 'premium'`
- [ ] `subscription.expired` on Basic plan → `subscription_tier = 'free'`
- [ ] `subscription.expired` on Premium plan → `subscription_tier = 'free'` + downgrade lock + collective freeze
- [ ] HMAC signature verification still applied (fail-closed)
- [ ] Audit log still fired
- [ ] `npm run lint` passes

---

### US-B-03: Update /elofizetes pricing UI — 3 tier cards

**Epic:** Billing
**Priority:** P1
**Depends on:** US-B-01 + US-B-02 complete
**Parallel-safe with:** Nothing in Phase 2

#### Background
The `/elofizetes` page currently shows a Premium subscription card and collective management. It needs a 3-tier pricing section: Free / Basic / Premium. The user's current tier is highlighted.

Existing mobile component: check `src/app/[locale]/elofizetes/mobile/ElofizetesPageMobile.jsx`
Existing desktop component: check `src/app/[locale]/elofizetes/desktop/ElofizetesDesktop.jsx`

#### What to build

Add a tier comparison section at the top of both components. Show 3 cards:

**Free card:**
- "Ingyenes" label
- 3 seed documents
- Grayed out / "Jelenlegi csomag" badge if user is Free
- No CTA if already Free

**Basic card (3.999 Ft + ÁFA):**
- Unlimited documents, website, client portal, 5 templates, 10 img/section
- "Alap választása" CTA → `POST /api/checkout { tier: 'basic' }` → open iframe
- Highlighted if user is currently Basic

**Premium card (7.999 Ft + ÁFA):**
- Everything in Basic + AI (20/hó), Pricing DB, Knowledge DB, templates AI, videos, 1 kollektíva
- "Prémium választása" CTA → `POST /api/checkout { tier: 'premium' }` → open iframe
- Highlighted if user is currently Premium or Trial
- "Ajánlott" badge

Upgrade/downgrade rules:
- If user is on Basic and clicks Premium → upgrade (new Creem checkout)
- If user is on Premium and clicks Basic → DO NOT implement downgrade for now. Show: "Lemondáshoz lépj kapcsolatba velünk."

Translation keys: add to all 3 locale files under `'Elofizetes'` namespace.

#### Files to touch
- `src/app/[locale]/elofizetes/mobile/ElofizetesPageMobile.jsx`
- `src/app/[locale]/elofizetes/desktop/ElofizetesDesktop.jsx`
- `messages/hu.json`, `messages/de.json`, `messages/en.json`

#### Acceptance Criteria
- [ ] 3 tier cards visible on both mobile and desktop
- [ ] Current tier card is visually highlighted
- [ ] Free user sees Basic + Premium CTAs
- [ ] Basic user sees Premium CTA, Free card disabled
- [ ] Premium/Trial user sees no upgrade CTA, all cards shown
- [ ] Clicking a CTA opens the Creem iframe correctly
- [ ] All strings translated in all 3 locale files
- [ ] `npx vitest run tests/i18n.test.js` passes
- [ ] `npm run lint` passes

---

## PHASE 3 — API Sweep
> Depends on: Phase 1 complete
> All stories in Phase 3 can run in parallel with each other and with Phase 4.

---

### US-A-01: Survey API routes — replace ad-hoc checks with checkGate

**Epic:** API Sweep
**Priority:** P1
**Depends on:** Phase 1 complete (US-F-03 checkGate.js + US-DB-01 migration)
**Parallel-safe with:** US-A-02 through US-A-08, all of Phase 4

#### Background
Survey creation currently checks `checkPersonalLimit()` for old Basic limits. With 3 tiers, Free users cannot create any new surveys (seed docs only). Basic+ users have unlimited surveys. Remove the old `checkPersonalLimit` call for surveys and replace with `checkGate(profile, 'document_create')`.

#### Files to read first
- `src/app/api/surveys/route.js` — POST handler (survey creation)
- `src/app/api/surveys/[id]/route.js` — PATCH/DELETE handlers
- `src/app/api/surveys/[id]/entries/route.js` — sub-resource mutations
- Any other survey sub-routes

#### What to change

In every POST handler for surveys (new survey creation):
```js
import { checkGate } from '@/lib/checkGate';
// Replace checkPersonalLimit logic with:
const gate = checkGate(profile, 'document_create');
if (!gate.allowed)
  return Response.json({ error: gate.error, upgrade_required: gate.upgradeTarget }, { status: 403 });
```

In PATCH/DELETE: verify `is_read_only` guard still present. No change needed there.

Also check: does the survey creation check `is_seed` to block deletion? Keep that check as-is.

#### Acceptance Criteria
- [ ] Free user: `POST /api/surveys` → 403 with `upgrade_required: 'basic'`
- [ ] Basic user: `POST /api/surveys` → 201 (unlimited)
- [ ] Premium user: `POST /api/surveys` → 201
- [ ] Superadmin: `POST /api/surveys` → 201 (bypasses gate)
- [ ] Old `checkPersonalLimit` for surveys removed
- [ ] `is_read_only` guard still present on PATCH handlers
- [ ] Audit log still fires on success
- [ ] `npm run lint` passes

---

### US-A-02: Quote API routes — replace ad-hoc checks with checkGate

**Epic:** API Sweep
**Priority:** P1
**Depends on:** Phase 1 complete
**Parallel-safe with:** US-A-01, US-A-03 through US-A-08

#### Same pattern as US-A-01 but for quotes.

#### Files to read first
- `src/app/api/quotes/route.js`
- `src/app/api/quotes/[id]/route.js`
- `src/app/api/quotes/[id]/entries/route.js`
- Other quote sub-routes

#### What to change

Same pattern as US-A-01: replace `checkPersonalLimit` for quotes with `checkGate(profile, 'document_create')`.

For quote-specific AI routes (if any exist under quotes): also add `checkGate(profile, 'ai_prompts')`.

#### Acceptance Criteria
- [ ] Free user: `POST /api/quotes` → 403 with `upgrade_required: 'basic'`
- [ ] Basic user: `POST /api/quotes` → 201 (unlimited)
- [ ] `is_read_only` guard still present on PATCH
- [ ] `npm run lint` passes

---

### US-A-03: Project API routes — replace ad-hoc checks with checkGate

**Epic:** API Sweep
**Priority:** P1
**Depends on:** Phase 1 complete
**Parallel-safe with:** US-A-01, US-A-02, US-A-04 through US-A-08

#### Same pattern as US-A-01 but for projects.

#### Files to read first
- `src/app/api/projects/route.js`
- `src/app/api/projects/[id]/route.js`
- Sub-routes under projects

#### Acceptance Criteria
- [ ] Free user: `POST /api/projects` → 403 with `upgrade_required: 'basic'`
- [ ] Basic user: `POST /api/projects` → 201
- [ ] `is_read_only` guard still present on PATCH
- [ ] `npm run lint` passes

---

### US-A-04: Media upload routes — new per-section + per-document limits

**Epic:** API Sweep
**Priority:** P1
**Depends on:** Phase 1 complete (specifically US-DB-01 — new pricing_config keys must exist)
**Parallel-safe with:** All other Phase 3 stories

#### Background
Media upload routes currently enforce only per-section photo limits (3 for old Basic, 20 for Premium). New limits:
- Basic: 10/section, 20/document total, no videos
- Premium/Trial: 25/section, 100/document total, videos allowed

The new `pricing_config` keys are `basic_max_photos_per_section`, `basic_max_photos_per_document`, `premium_max_photos_per_section`, `premium_max_photos_per_document`.

The old keys were `basic_max_photos` (per section) and `premium_max_photos` (per section).

#### Files to read first
Find all media upload API routes:
```
grep -r "upload" src/app/api --include="*.js" -l
```
Key candidates: survey upload route, quotes media route, projects media route.

Also read `src/lib/subscriptionLimits.js` → `getMediaLimits()` function.

#### What to change

1. Update `getMediaLimits()` in `subscriptionLimits.js` to use new config keys and return both per-section and per-document limits:
```js
return {
  maxPhotosPerSection: cfg.premium_max_photos_per_section ?? 25,
  maxPhotosPerDocument: cfg.premium_max_photos_per_document ?? 100,
  maxVideos: cfg.premium_max_videos ?? 5,
  maxPhotoInputMB: cfg.basic_photo_size_mb ?? 20,
  maxVideoSizeMB: cfg.premium_video_size_mb ?? 10,
};
// Basic:
return {
  maxPhotosPerSection: cfg.basic_max_photos_per_section ?? 10,
  maxPhotosPerDocument: cfg.basic_max_photos_per_document ?? 20,
  maxVideos: 0,
  maxPhotoInputMB: cfg.basic_photo_size_mb ?? 20,
  maxVideoSizeMB: 0,
};
```

2. In each upload route: after getting limits, check BOTH section count AND document total count before accepting the upload.

3. For Free users: `checkGate(profile, 'document_create')` failing means no uploads at all (they can't create docs, so they can't upload).

4. Video upload: check `checkGate(profile, 'video_upload')` before accepting any video MIME type.

#### Acceptance Criteria
- [ ] Basic user uploading 11th photo to a section → 403
- [ ] Basic user uploading 21st photo to a document (across sections) → 403
- [ ] Basic user uploading a video → 403 with `upgrade_required: 'premium'`
- [ ] Premium user uploading 26th photo to a section → 403
- [ ] Premium user uploading 101st photo to a document → 403
- [ ] Premium user uploading a video ≤ 10MB → 200
- [ ] `getMediaLimits()` returns new field names
- [ ] `npm run lint` passes

---

### US-A-05: Template API routes — gate + 5-template limit for Basic

**Epic:** API Sweep
**Priority:** P1
**Depends on:** Phase 1 complete
**Parallel-safe with:** All other Phase 3 stories

#### Background
Find template API routes:
```
grep -r "template" src/app/api --include="*.js" -l | head -10
```

Basic users can create max 5 manual templates. Free users cannot create templates at all. AI-generated templates are Premium only.

#### What to change

In POST handler for manual template creation:
```js
// 1. Gate: must be Basic+ to create templates
const gate = checkGate(profile, 'templates_manual');
if (!gate.allowed)
  return Response.json({ error: gate.error, upgrade_required: gate.upgradeTarget }, { status: 403 });

// 2. If Basic: enforce 5-template limit
if (getEffectiveTier(profile) === 'basic') {
  const { data: cfg } = await admin.from('pricing_config')
    .select('value').eq('key', 'basic_max_templates').single();
  const limit = Number(cfg?.value ?? 5);
  const { count } = await admin.from('templates')
    .select('id', { count: 'exact', head: true })
    .eq('owner_id', userId)
    .is('deleted_at', null);
  if (count >= limit)
    return Response.json({
      error: `Alap csomagban maximum ${limit} sablon hozható létre. Váltj Prémiumra a korlátlan használathoz.`,
      upgrade_required: 'premium',
    }, { status: 403 });
}
```

In POST handler for AI-generated templates:
```js
const gate = checkGate(profile, 'templates_ai');
if (!gate.allowed)
  return Response.json({ error: gate.error, upgrade_required: gate.upgradeTarget }, { status: 403 });
```

#### Acceptance Criteria
- [ ] Free user: `POST /api/templates` → 403 `upgrade_required: 'basic'`
- [ ] Basic user: 1st–5th template → 201
- [ ] Basic user: 6th template → 403 `upgrade_required: 'premium'`
- [ ] Premium user: unlimited templates → 201
- [ ] AI template endpoint: Free/Basic → 403 `upgrade_required: 'premium'`
- [ ] `npm run lint` passes

---

### US-A-06: AI routes — add ai_usage tracking + monthly limit

**Epic:** API Sweep
**Priority:** P1
**Depends on:** Phase 1 complete (US-DB-01 — ai_usage table must exist)
**Parallel-safe with:** All other Phase 3 stories

#### Background
Find AI route files:
```
grep -r "ai\|jarvis\|openai\|dictate\|transcribe\|ocr" src/app/api --include="*.js" -l
```

Every AI call (dictation, transcription, OCR, quote AI, survey AI) must:
1. Gate: `checkGate(profile, 'ai_prompts')` — Premium/Trial only
2. Check monthly usage: `SELECT call_count FROM ai_usage WHERE user_id = ? AND year_month = 'YYYY-MM'`
3. If `call_count >= 20` → 403
4. On success: `INSERT INTO ai_usage ... ON CONFLICT DO UPDATE SET call_count = call_count + 1, updated_at = NOW()`

#### What to build

Create a reusable helper `src/lib/aiUsage.js`:
```js
import { createAdminClient } from '@/lib/supabase/admin';

export async function checkAndIncrementAiUsage(userId) {
  const admin = createAdminClient();
  const yearMonth = new Date().toISOString().slice(0, 7); // 'YYYY-MM'

  const { data: cfg } = await admin.from('pricing_config')
    .select('value').eq('key', 'ai_monthly_prompts').single();
  const limit = Number(cfg?.value ?? 20);

  const { data: usage } = await admin.from('ai_usage')
    .select('call_count')
    .eq('user_id', userId)
    .eq('year_month', yearMonth)
    .single();

  const currentCount = usage?.call_count ?? 0;
  if (currentCount >= limit) {
    return { allowed: false, currentCount, limit };
  }

  await admin.from('ai_usage')
    .upsert({ user_id: userId, year_month: yearMonth, call_count: currentCount + 1, updated_at: new Date().toISOString() },
      { onConflict: 'user_id,year_month' });

  return { allowed: true, currentCount: currentCount + 1, limit };
}
```

In each AI route:
```js
import { checkGate } from '@/lib/checkGate';
import { checkAndIncrementAiUsage } from '@/lib/aiUsage';

// 1. Gate check
const gate = checkGate(profile, 'ai_prompts');
if (!gate.allowed)
  return Response.json({ error: gate.error, upgrade_required: 'premium' }, { status: 403 });

// 2. Usage check (increment BEFORE the AI call to prevent concurrent abuse)
const usage = await checkAndIncrementAiUsage(profile.id);
if (!usage.allowed)
  return Response.json({
    error: `Elérted a havi ${usage.limit} AI hívás korlátot. Legközelebb ${new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1).toLocaleDateString('hu-HU')} -tól használhatod újra.`,
    upgrade_required: 'premium',
  }, { status: 429 });
```

#### Files to create
- `src/lib/aiUsage.js`

#### Files to touch
- All AI route handlers (find with grep above)

#### Acceptance Criteria
- [ ] Free/Basic user: any AI route → 403 `upgrade_required: 'premium'`
- [ ] Premium user: 1st–20th call in month → 200
- [ ] Premium user: 21st call in month → 429 with friendly message
- [ ] `ai_usage` row incremented on each successful call
- [ ] New month → `call_count` starts at 0 (new row)
- [ ] Superadmin: bypasses limit entirely
- [ ] `npm run lint` passes

---

### US-A-07: Collective routes — gate with checkGate

**Epic:** API Sweep
**Priority:** P1
**Depends on:** Phase 1 complete
**Parallel-safe with:** All other Phase 3 stories

#### Background
Find collective routes:
```
grep -r "collective" src/app/api --include="*.js" -l | head -10
```

Collective creation and collective access require Premium. Free and Basic users cannot create or access collective workspaces.

#### What to change

In collective creation POST:
```js
const gate = checkGate(profile, 'collective_access');
if (!gate.allowed)
  return Response.json({ error: gate.error, upgrade_required: 'premium' }, { status: 403 });
```

Also verify that the existing `collectiveGuard.js` (`src/lib/collectiveGuard.js`) does NOT rely on the old `'basic'` tier value. Read it and update any hardcoded tier comparisons to use `getEffectiveTier`.

#### Acceptance Criteria
- [ ] Free user: `POST /api/collectives` → 403
- [ ] Basic user: `POST /api/collectives` → 403
- [ ] Premium user: `POST /api/collectives` → 201
- [ ] `collectiveGuard.js` uses `getEffectiveTier` or `checkGate`, not raw tier string
- [ ] `npm run lint` passes

---

### US-A-08: Website, Pricing DB, Knowledge DB routes — gate

**Epic:** API Sweep
**Priority:** P1
**Depends on:** Phase 1 complete
**Parallel-safe with:** All other Phase 3 stories

#### Background
Find routes for website builder, pricing DB, and knowledge DB:
```
grep -r "weboldal\|website\|pricing\|knowledge" src/app/api --include="*.js" -l | head -10
```

Website builder: Basic+ (`checkGate(profile, 'website')`)
Pricing DB search: Premium only (`checkGate(profile, 'pricing_db')`)
Knowledge DB search: Premium only (`checkGate(profile, 'knowledge_db')`)

#### What to change

Add `checkGate` calls at the top of each route's mutation/read handlers. Free users should be blocked from website builder routes. Basic users should be blocked from Pricing DB and Knowledge DB routes.

#### Acceptance Criteria
- [ ] Free user: website API mutation → 403 `upgrade_required: 'basic'`
- [ ] Basic user: website API → 200 (allowed)
- [ ] Basic user: pricing DB search → 403 `upgrade_required: 'premium'`
- [ ] Basic user: knowledge DB search → 403 `upgrade_required: 'premium'`
- [ ] Premium user: all routes → 200
- [ ] `npm run lint` passes

---

## PHASE 4 — Frontend Sweep
> Depends on: Phase 1 complete
> All stories in Phase 4 can run in parallel with each other and with Phase 3.
> US-UI-01 (UpgradePrompt component) should be done first; others depend on it.

---

### US-UI-01: Create UpgradePrompt shared component

**Epic:** Frontend Sweep
**Priority:** P1 — other UI stories depend on this
**Depends on:** Phase 1 complete (US-F-02 useFeatureGate hook)
**Parallel-safe with:** Phase 3 stories

#### Background
When a user hits a tier wall, they currently see generic modals or nothing. We need a single shared component used by both mobile and desktop — no two separate versions.

#### What to build

Create `src/components/UpgradePrompt.jsx`:

```jsx
'use client';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';

/**
 * Inline or modal upgrade prompt. Used by mobile and desktop.
 * @param {'basic' | 'premium'} target — required tier
 * @param {'inline' | 'banner'} variant — 'inline' shows inside the blocked area, 'banner' floats above
 */
export default function UpgradePrompt({ target = 'premium', variant = 'inline', featureName }) {
  const t = useTranslations('UpgradePrompt');
  const { isDemoMode } = useApp();
  const router = useRouter();
  const navPrefix = isDemoMode ? '/demo' : '';

  const tierLabel = target === 'basic' ? t('basicLabel') : t('premiumLabel');

  return (
    <div style={{ /* use CSS vars only, no hardcoded colors */ }}>
      <p>{t('message', { tier: tierLabel })}</p>
      <button onClick={() => router.push(`${navPrefix}/elofizetes`)}>
        {t('cta', { tier: tierLabel })}
      </button>
    </div>
  );
}
```

Add translation keys to all 3 locale files under `'UpgradePrompt'` namespace:
```json
"UpgradePrompt": {
  "basicLabel": "Alap",
  "premiumLabel": "Prémium",
  "message": "Ez a funkció {tier} előfizetést igényel.",
  "cta": "{tier} aktiválása"
}
```

#### Files to create
- `src/components/UpgradePrompt.jsx`

#### Files to touch
- `messages/hu.json`, `messages/de.json`, `messages/en.json`

#### Acceptance Criteria
- [ ] Component renders in both mobile and desktop contexts
- [ ] Clicking CTA navigates to `/elofizetes` (or `/demo/elofizetes` in demo mode)
- [ ] `variant` prop accepted (style difference, same logic)
- [ ] All strings translated
- [ ] No hardcoded hex colors in JSX style
- [ ] `npm run lint` passes

---

### US-UI-02: Survey list pages — gate creation button (mobile + desktop)

**Epic:** Frontend Sweep
**Priority:** P1
**Depends on:** US-UI-01 (UpgradePrompt), Phase 1 (useFeatureGate)
**Parallel-safe with:** US-UI-03, US-UI-04 through US-UI-09

#### Background
Both mobile and desktop survey list pages have a "Új felmérés" / "New Survey" button. Free users should see this button disabled with an UpgradePrompt. Basic+ users see it enabled.

#### Files to read first
- `src/app/[locale]/felmeres/mobile/` — find the survey list mobile component
- `src/app/[locale]/felmeres/desktop/` — find the survey list desktop component

#### What to change in both components

```jsx
import { useFeatureGate } from '@/hooks/useFeatureGate';
import UpgradePrompt from '@/components/UpgradePrompt';

// Inside component:
const { allowed: canCreate, upgradeTarget } = useFeatureGate('document_create');

// Replace creation button:
{canCreate
  ? <button onClick={handleCreate}>{t('newSurvey')}</button>
  : <UpgradePrompt target={upgradeTarget} variant="inline" />
}
```

Do NOT remove the button — replace it with the UpgradePrompt for blocked users.

#### Acceptance Criteria
- [ ] Free user: mobile survey list → no create button, UpgradePrompt shown
- [ ] Free user: desktop survey list → no create button, UpgradePrompt shown
- [ ] Basic user: mobile + desktop → create button enabled
- [ ] Mobile viewport unchanged at 390px
- [ ] `npm run lint` passes

---

### US-UI-03: Quote list pages — gate creation button (mobile + desktop)

Same pattern as US-UI-02 but for `/ajanlatok`. Read the quote list mobile and desktop components, apply `useFeatureGate('document_create')`.

**Parallel-safe with:** US-UI-02, US-UI-04 through US-UI-09

---

### US-UI-04: Project list pages — gate creation button (mobile + desktop)

Same pattern as US-UI-02 but for `/projektek`. Read the project list mobile and desktop components, apply `useFeatureGate('document_create')`.

**Parallel-safe with:** US-UI-02, US-UI-03, US-UI-05 through US-UI-09

---

### US-UI-05: AI feature entry points — gate with useFeatureGate

**Epic:** Frontend Sweep
**Priority:** P1
**Depends on:** US-UI-01 (UpgradePrompt), Phase 1
**Parallel-safe with:** US-UI-02 through US-UI-04, US-UI-06 through US-UI-09

#### Background
Find all UI entry points for AI features (dictation buttons, OCR triggers, AI-fill buttons):
```
grep -r "jarvis\|dictate\|transcribe\|ai.*button\|ocr" src/app --include="*.jsx" -l | head -20
grep -r "jarvis\|dictate\|transcribe\|ai.*button\|ocr" src/components --include="*.jsx" -l | head -20
```

For each AI entry point:
```jsx
const { allowed: canUseAI, upgradeTarget } = useFeatureGate('ai_prompts');
// If button: disabled + UpgradePrompt on click when !canUseAI
// If inline feature: show UpgradePrompt in place
```

Also display remaining AI calls for Premium users. Fetch from `GET /api/ai/usage` (may need to create this endpoint — if it doesn't exist, create a simple one that returns `{ used, limit, month }`).

#### Acceptance Criteria
- [ ] Free/Basic user: all AI buttons disabled or hidden, UpgradePrompt shown
- [ ] Premium user: AI buttons enabled
- [ ] Premium user: remaining call count visible somewhere (even just a small counter)
- [ ] `npm run lint` passes

---

### US-UI-06: Template management — gate + limit counter (mobile + desktop)

**Epic:** Frontend Sweep
**Priority:** P1
**Depends on:** US-UI-01, Phase 1
**Parallel-safe with:** US-UI-02 through US-UI-05, US-UI-07 through US-UI-09

Find template UI components. Apply:
- `useFeatureGate('templates_manual')` on create button
- If Basic: show "2/5 sablonod van" counter near the create button
- `useFeatureGate('templates_ai')` on AI template generation entry points

---

### US-UI-07: Media upload — gate video + enforce new photo limits client-side

**Epic:** Frontend Sweep
**Priority:** P1
**Depends on:** Phase 1
**Parallel-safe with:** US-UI-02 through US-UI-06, US-UI-08, US-UI-09

#### Background
`src/lib/mediaGate.js` handles WebP conversion client-side. It currently passes videos through for all tiers.

Find upload UI components:
```
grep -r "upload\|mediaGate\|processMedia" src/components --include="*.jsx" -l
grep -r "upload\|mediaGate\|processMedia" src/app --include="*.jsx" -l | head -10
```

#### What to change

1. In upload components: before calling `processMediaFile`, check `useFeatureGate('video_upload')`. If not allowed and file is video → show UpgradePrompt, don't process.

2. Photo limit display: show "X/10 fotó" counter for Basic users per section.

3. Document-level photo count: fetch current photo count from API and display "X/20 fotó (dokumentum)" for Basic users.

---

### US-UI-08: Website builder + Pricing DB + Knowledge DB — gate entry points

**Epic:** Frontend Sweep
**Priority:** P1
**Depends on:** US-UI-01, Phase 1
**Parallel-safe with:** US-UI-02 through US-UI-07, US-UI-09

Find the website builder, pricing DB, and knowledge DB UI entry points. Apply:
- `/weboldalam`: `useFeatureGate('website')` — Free users see UpgradePrompt for Basic
- Pricing DB search UI: `useFeatureGate('pricing_db')` — Free/Basic see UpgradePrompt for Premium
- Knowledge DB search UI: `useFeatureGate('knowledge_db')` — Free/Basic see UpgradePrompt for Premium

---

### US-UI-09: Collective entry points — gate for Premium

**Epic:** Frontend Sweep
**Priority:** P1
**Depends on:** US-UI-01, Phase 1
**Parallel-safe with:** US-UI-02 through US-UI-08

Find collective creation buttons and workspace switching UI for collective pods. Apply `useFeatureGate('collective_access')`. Free/Basic users: collective pod buttons in sidebar/dock should show lock icon + UpgradePrompt on click.

---

## PHASE 5 — Admin + Verification
> Depends on: All Phase 2, 3, 4 stories complete.

---

### US-ADM-01: Superadmin subscription controls — support 3 tiers

**Epic:** Admin
**Priority:** P2
**Depends on:** All prior phases complete

Find superadmin subscription management UI:
```
grep -r "superadmin\|subscription_tier" src/app --include="*.jsx" -l | grep -i admin
```

Update any dropdowns or tier-setting controls to include `'free'` and `'basic'` options. The old "toggle Premium" button should become a 3-way selector: Free / Basic / Premium.

#### Acceptance Criteria
- [ ] Superadmin can set any user to Free / Basic / Premium
- [ ] Setting to Free → `subscription_tier = 'free'`, `is_subscription_premium = false`
- [ ] Setting to Basic → `subscription_tier = 'basic'`, `is_subscription_premium = false`
- [ ] Setting to Premium → `subscription_tier = 'premium'`, trigger auto-sets `is_subscription_premium = true`
- [ ] `npm run lint` passes

---

### US-ADM-02: AI usage dashboard in superadmin

**Epic:** Admin
**Priority:** P2
**Depends on:** US-A-06 (ai_usage table populated)

Add a simple table in superadmin that shows top AI users by month:
```sql
SELECT p.display_name, p.email, u.year_month, u.call_count
FROM ai_usage u
JOIN profiles p ON p.id = u.user_id
ORDER BY u.year_month DESC, u.call_count DESC
LIMIT 100;
```

A read-only table view is sufficient. No editing needed.

---

## Done Checklist (run after all phases complete)

- [ ] `npm run lint` passes (no errors)
- [ ] `npx vitest run tests/i18n.test.js` passes
- [ ] Free user cannot create documents, sees UpgradePrompt for Basic
- [ ] Basic user can create unlimited docs, cannot use AI, sees UpgradePrompt for Premium on AI features
- [ ] Premium user has full access, AI counter shows remaining calls
- [ ] Trial user has full Premium access, AI limited to 20/month
- [ ] Superadmin bypasses all gates
- [ ] Media limits enforced per-section AND per-document
- [ ] No `subscription_tier` string comparisons remain outside `subscriptionLimits.js` and `featureGates.js`
- [ ] All new strings translated in hu.json, de.json, en.json
