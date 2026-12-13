# OkosSzaki — Pricing, Roles & Permissions

> **Status:** Active reference. 3-tier model (Free / Basic / Premium) live as of 2026-12-11.
> **Payment provider:** Creem.io — Merchant of Record, handles billing, tax, and payouts.
> **Gate architecture:** See §8 — the single source of truth for all feature access control. Never bypass it.
> **Critical reading:** §4a (Checkout detection flow) — read before touching any checkout code.

---

## Table of Contents

1. [Subscription Tiers](#1-subscription-tiers)
2. [Trial Logic](#2-trial-logic)
3. [Collective Packages](#3-collective-packages)
4. [Billing Model](#4-billing-model)
5. [Checkout Detection Flow](#4a-checkout-detection-flow)
6. [Collective Lifecycle](#5-collective-lifecycle)
7. [Access Gate Combinations](#5a-access-gate-combinations)
8. [Roles & Permissions](#6-roles--permissions)
   - [6a. Two-Gate Model — Permission vs. Subscription](#6a-two-gate-model--permission-vs-subscription)
9. [Resource Limits](#7-resource-limits)
10. [Gate Architecture](#8-gate-architecture)
11. [DB Schema](#9-db-schema)
12. [Implementation Checklist](#10-implementation-checklist)

---

## 1. Subscription Tiers

| | **Free** | **Basic** | **Trial** | **Premium** |
|---|---|---|---|---|
| **Price** | Ingyenes | 3.999 Ft + ÁFA/hó | Ingyenes (14 nap) | 7.999 Ft + ÁFA/hó |
| **DB value** | `'free'` | `'basic'` | `'trial'` | `'premium'` |
| **Documents** | 3 seed only | Unlimited | Unlimited | Unlimited |
| **Survey / Quote / Project** | Seed only | ✅ | ✅ | ✅ |
| **Pre-check** | ❌ | ✅ | ✅ | ✅ |
| **Client management + Portal** | ❌ | ✅ | ✅ | ✅ |
| **Calendar** | ❌ | ✅ | ✅ | ✅ |
| **Website builder** | ❌ | ✅ | ✅ | ✅ |
| **Templates — Default copies** | 5 max | 5 max | Unlimited | Unlimited |
| **Templates — Own** (manual + AI-approved) | ❌ | 5 max | Unlimited | Unlimited |
| **Templates — AI generation** (upload quotes) | ❌ | ✅ | ✅ | ✅ |
| **Images / section** | ❌ | 10 (WebP) | 25 (WebP) | 25 (WebP) |
| **Images / document total** | ❌ | 20 | 100 | 100 |
| **Video upload** | ❌ | ❌ | ✅ | ✅ |
| **AI calls / month** | ❌ | ❌ | 20 | 20 |
| **Pricing DB** | ❌ | ❌ | ✅ | ✅ |
| **Knowledge DB** | ❌ | ❌ | ✅ | ✅ |
| **Upload Quotes (AI style learning)** | ❌ | ❌ | ✅ | ✅ |
| **Collectives** | ❌ | ❌ | 1 (owner + 1 seat) | 1 (owner + 1 seat) |
| **Extra collective seats** | ❌ | ❌ | 1.500 Ft/seat/hó | 1.500 Ft/seat/hó |

### Key rules

- **Free** — only the 3 pre-seeded documents (`is_seed = true`) are writable. All creation routes, templates, and feature routes return 403.
- **Basic** — full document workflow, no AI prompts, no Pricing/Knowledge DB, no collectives. Templates: 5 Default copies + 5 own (manual + AI-approved); AI Template Generation from uploaded quotes is included.
- **Premium** — full product: AI, all DBs, unlimited templates, videos, 1 inclusive collective.
- **Trial** — identical to Premium for 14 days. Non-repeatable per email. On expiry → **Free** (not Basic).
- Inside a collective: **owner's limits apply** to all contributors regardless of their own personal tier.
- Seed documents (`is_seed = true`) cannot be deleted. Always writable regardless of tier.
- Superadmins bypass all gates.
- Creating documents inside a collective workspace always requires **Premium**, even for Basic users.

### DB migration note (applied 2026-12-10)

Old `'basic'` DB value (unpaid, no payment) has been backfilled to `'free'`. New `'basic'` = paid 3.999 Ft tier. Migration: `supabase/migrations/202_three_tier_subscription.sql`.

---

## 2. Trial Logic

- Every **first-time registration** gets a 14-day free Trial (full Premium access).
- Trial tracked at **email level** in `trial_emails` — prevents re-registration abuse.
- Trial = Full Premium: unlimited docs, 20 AI calls/month, collectives, Pricing DB, Knowledge DB, full templates, videos.
- **AI calls during trial: 20/month** (same as paid Premium). Resets on calendar month boundary.
- `isEffectivePremium(profile)` returns `true` for both paid Premium and an active Trial.
- On expiry WITHOUT upgrading: account drops to **Free** (not Basic). `applyDowngradeLock` fires: non-seed docs become `is_read_only = true`.

---

## 3. Collective Packages

### Inclusive collective (every Premium)

- 1 collective included: **owner + 1 collaborator seat** = 2 people total. Auto-created on first Premium activation.
- Cannot be deleted. Goes frozen when Premium lapses. Marked `is_inclusive = true` in DB.
- Owner IS counted in this 2-person allowance — no extra charge.

### Extra seats (add-on, requires active Premium)

| | Price |
|---|---|
| **Extra collaborator seat** | 1.500 Ft/seat/hó + ÁFA |

- Both `active` and `invited` members count toward seat usage.
- At capacity: invite blocked with upgrade prompt.

---

## 4. Billing Model

### Creem products

| Creem product ID | Price | What it covers |
|---|---|---|
| `okosszaki_basic` (`prod_6egsWa8SiuyfxQH19Kssey`) | 3.999 Ft/hó | Basic personal account |
| `okosszaki_premium` (`prod_35hkq49GbmLE0OJ7s7jJ86`) | 7.999 Ft/hó | Premium + 1 inclusive collective |
| `okosszaki_extra_seat` | 1.500 Ft/seat/hó | Extra collective seat (add-on) |

Env vars: `NEXT_PUBLIC_CREEM_BASIC_PRODUCT_ID`, `NEXT_PUBLIC_CREEM_PREMIUM_PRODUCT_ID`.

### Webhook events

| Event | Action |
|---|---|
| `checkout.completed` | Set `subscription_tier = 'basic'` or `'premium'` based on `product_id` |
| `subscription.paid` | Confirm active, clear grace period |
| `subscription.updated` | Handle plan change |
| `subscription.canceled` | Mark `scheduled_cancel` — no downgrade yet |
| `subscription.expired` | `revokePremium()` → `subscription_tier = 'free'` + `applyDowngradeLock` + freeze collectives |
| `subscription.paused` | Same as expired |
| `subscription.payment_failed` | Start grace period (5 days) |

### Grace period

`subscription_grace_until = NOW() + 5 days`. Freeze only after grace expires.

---

## 4a. Checkout Detection Flow — Critical Implementation Notes

Read before touching any checkout code. Two hard-to-find bugs documented here — do not reintroduce.

### Architecture: single shared iframe

Both Basic and Premium checkouts use one shared `checkoutIframeUrl` state. The correct close handler is chosen at render time:

```js
const onClose = activatingCollective ? closeCollectiveCheckoutMobile : closeCheckoutIframe;
```

Never hardcode one handler for both flows.

### Three detection paths (priority order)

**Path 1 — localStorage (400ms poll):** Creem redirects iframe to `/checkout-popup-success?checkout_type=<type>` → page writes `localStorage.setItem('creem_checkout_done', ...)`.

**Path 2 — postMessage:** Same success page sends `window.parent.postMessage(...)`.

**Path 3 — webhook poll (1.5s):** App polls `GET /api/auth/profile?real=1` every 1.5s. After Creem fires `checkout.completed`, webhook updates DB. Poll detects change. **Only reliable path for Collective subscriptions.**

### Critical bug #1 — wrong field in webhook poll (DO NOT REINTRODUCE)

`collectives` is a **top-level field** in the profile response, NOT nested inside `profile`:

```js
// WRONG
const { profile } = await r.json();
profile?.collectives.find(...)   // always undefined

// CORRECT
const { collectives: profileCollectives } = await r.json();
profileCollectives.find(...)
```

### Critical bug #2 — X button calling wrong close handler (DO NOT REINTRODUCE)

Always: `onClose = activatingCollective ? closeCollectiveCheckout : closeCheckoutIframe`.

### Robustness requirements for collective checkout handler

| Requirement | Why |
|---|---|
| `colActivated` boolean guard | Prevents all 3 paths calling `onColSuccess` multiple times |
| `window.removeEventListener` on cleanup | Stale listeners accumulate |
| 90s timeout → `setActivationBanner('pending')` | Prevents infinite open iframe |
| `setActivatingCollective(false)` before any `await` | Sheet closeable immediately on X |

### Resetting a user for testing

```sql
UPDATE profiles SET
  subscription_tier = 'free',
  is_subscription_premium = false,
  creem_customer_id = NULL,
  trial_ends_at = NULL,
  subscription_grace_until = NULL,
  active_collective_id = NULL
WHERE id = '<user_id>';
```

---

## 5. Collective Lifecycle

### Statuses

| Status | Meaning |
|---|---|
| `not_activated` | Created, never paid |
| `active` | Live, subscription paid |
| `frozen` | Subscription ended or Premium lapsed |
| `deleted` | Soft-deleted, permanent |

Inclusive collective (`is_inclusive = true`): only `active` ↔ `frozen`. Never `not_activated`, never deletable.

### State transitions

```
NOT_ACTIVATED ── delete ──► hard delete (no data)
      │
      │ Payment (Creem webhook)
      ▼
   ACTIVE ── cancel sub / Premium lapses ──► FROZEN ── reactivate ──► ACTIVE
                                                    └── delete ──► DELETED
   ACTIVE ── attempt delete ──► BLOCKED ("Lemondás szükséges")
```

### Rules

- **Not activated:** owner can hard-delete. Cannot invite or use. Only 1 allowed at a time.
- **Active:** cannot delete. Must cancel subscription first.
- **Frozen:** all members read-only. Owner can delete.
- Reactivating Premium auto-unfreezes inclusive collective only. Paid collectives: manual reactivation.
- **Premium revoked with `not_activated` collective pending:** auto-delete it.

### Workspace status display rules

Frozen / not-activated messages appear **only inside the pod** (PodStack body, document list pages, document detail pages). **Never on the dashboard.** Dashboard used to show banners — these were removed 2026-12-11.

---

## 5a. Access Gate Combinations

Every mutation passes a two-factor gate: **user tier** AND (in collective) **collective status**.

| Context | User tier | Collective status | Write allowed? | Error |
|---|---|---|---|---|
| Personal | Premium / Trial | — | ✅ | — |
| Personal | Basic | — | ✅ (within Basic limits) | UpgradePrompt if limit hit |
| Personal | Free | — | ❌ (seed docs only) | UpgradePrompt → Basic |
| Collective | any | `active` | ✅ | — |
| Collective | Free / Basic | `active` | ❌ (collective requires Premium) | UpgradePrompt → Premium |
| Collective | Premium | `frozen` | ❌ | CollectiveSubscriptionModal |
| Collective | any | `not_activated` | ❌ | Activation prompt |

### API error response format

```json
{ "error": "...", "upgrade_required": "basic" }
{ "error": "...", "upgrade_required": "premium" }
{ "error": "...", "upgrade_required": "collective", "collective_id": "<uuid>" }
```

---

## 6. Roles & Permissions

| Role | Description |
|---|---|
| `owner` | Created the collective; pays the bill; full control |
| `contributor` | Invited worker; can add their own work, cannot create/delete documents |

| Action | Owner | Contributor |
|---|---|---|
| Create project / survey / quote | ✅ | ❌ |
| Read everything in collective | ✅ | ✅ |
| Preview & download PDF of a quote | ✅ | ✅ |
| Add diary entry / upload file | ✅ | ✅ (owner's media limits apply) |
| Create a section inside a quote | ✅ | ✅ |
| Edit / delete own sections & entries | ✅ | ✅ |
| Edit / delete others' sections & entries | ✅ | ❌ |
| Duplicate a document | ✅ | ❌ |
| Send a quote to client | ✅ | ❌ |
| Change quote status (accept / reject) | ✅ | ❌ |
| Invite / remove members | ✅ | ❌ |
| Delete the collective | ✅ | ❌ |

**Client ownership (GDPR):** `clients.owner_id` always personal — never shared. Contributors never own or manage clients.

---

### 6a. Two-Gate Model — Permission vs. Subscription

Every user-facing action in a document passes through **two independent gates**. They are orthogonal — never conflate them.

```
┌────────────────────────────────────────────────────────────────┐
│  Gate 1 — PERMISSION (role-based)                              │
│  "Who is allowed to do this at all?"                           │
│                                                                │
│  Determined by: isOwner / isKollektivOwner / isSectionMine     │
│  Source of truth: DB membership + created_by column            │
│  Applies to: edit/delete section metadata, duplicate doc,      │
│              send quote, change status, change doc title etc.  │
└────────────────────────────────────────────────────────────────┘
              ↓ (passed Gate 1)
┌────────────────────────────────────────────────────────────────┐
│  Gate 2 — SUBSCRIPTION (tier-based)                            │
│  "Does this user's plan include this feature?"                 │
│                                                                │
│  Determined by: useFeatureGate() / checkGate()                 │
│  Source of truth: featureGates.js → FEATURE_GATES              │
│  Applies to: AI dictation, templates, video upload, etc.       │
└────────────────────────────────────────────────────────────────┘
```

#### Rules

1. **Permission gate is about role, not subscription.** A Premium contributor still cannot duplicate a quote — that is an owner-only action regardless of tier.

2. **Subscription gate is about tier, not role.** An owner on the Free tier still cannot use AI dictation — that is a Premium feature regardless of role.

3. **UI visibility follows permission; click behaviour follows subscription.**
   - Subscription-gated buttons (AI, templates) are **always rendered** when the user has edit access to that item.
   - Clicking them checks `useFeatureGate` and shows `<UpgradePrompt>` if the tier is insufficient.
   - Permission-gated buttons (duplicate, send, delete section) are **hidden** when the user lacks the role. No disabled state — if the action is not yours, the button does not exist.

4. **Context menus in /quote sections:**
   - `canEditSection = !isLocked && (isOwner || isKollektivOwner || isSectionMine)` — gates edit/delete/dims rows.
   - Dictate row is visible whenever `canEditSection` is true, **but its `onClick` routes through `useFeatureGate('ai_prompts')`** before calling `setDictateSection`. Free/Basic users get `<UpgradePrompt>`.
   - Never use `canEditSection` as a proxy for subscription access. They answer different questions.

5. **`<UpgradePrompt>` accent color follows the module**, not a fixed default:
   - Survey (`/felmeres`): `color="#0A7F72"` (mint)
   - Quote (`/ajanlatok`): `color="#6D3FD1"` (purple)
   - Project (`/projektek`): `color="#263248"` (dark blue)
   - The `color` prop must be passed explicitly at every call site. The component default is purple — an omitted `color` on a non-quote screen is a bug.

6. **Preview page (`/ajanlatok/[id]/nyomtatas`):**
   - Any collective member may access it (contributor can preview + download PDF).
   - Missing-fields warnings and the fill-in sheets are shown **only to owners** — contributors see the document as-is.
   - The Send action does not appear for contributors (hidden, not disabled).

---

## 7. Resource Limits

### Document creation (personal workspace)

| Resource | Free | Basic | Trial / Premium |
|---|---|---|---|
| Surveys | 3 seeds only | Unlimited | Unlimited |
| Quotes | 3 seeds only | Unlimited | Unlimited |
| Projects | 3 seeds only | Unlimited | Unlimited |
| Sections per document | ❌ | 10 max | Unlimited |
| Items per section | ❌ | 100 (safety ceiling) | 100 (safety ceiling) |

Limits do NOT apply inside collectives (owner's Premium covers collective usage).

---

### Templates

Templates have two origin buckets with separate limits.

| | Free | Basic | Trial / Premium |
|---|---|---|---|
| **Default copies** (duplicated from platform) | 5 max | 5 max | Unlimited |
| **Own templates** (manual + AI-approved combined) | ❌ | 5 max | Unlimited |
| **AI Template Generation** (upload quotes → suggestions) | ❌ | ✅ | ✅ |

#### Source values (`templates.source`)

| Value | Meaning |
|---|---|
| `'duplicated'` | Copied from a platform template via the Duplicate button |
| `'manual'` | Created manually by the user, OR an AI suggestion the user approved |
| `'ai_generated'` | Pending AI suggestion in POD 2 — not yet approved, not counted toward limits |

#### Counting rules

- **Default copies** (`source = 'duplicated'`): counted separately from own templates. Both Free and Basic are limited to 5.
- **Own templates** (`source = 'manual'`): manually created + AI suggestions that have been approved both count toward the same 5-slot limit for Basic.
- **Pending AI suggestions** (`source = 'ai_generated'`): these live in POD 2 and do NOT count toward any limit until the user taps "Mentés sablonba". The generation always runs regardless of tier limits — the limit is enforced only on the approve/save action.

#### Downgrade from Premium → Basic or Free

Templates are **never deleted on downgrade**. They are **locked**.

- Templates sorted by `created_at ASC` — oldest ones stay unlocked (user keeps their earliest work).
- Locked templates: **visible** in My Templates (read-only), cannot be edited, cannot be applied to new quotes/surveys, but CAN be deleted.
- Deleting a locked template immediately unlocks the next one in line.
- Clicking a locked template shows the UpgradePrompt sheet.

| Downgraded to | Duplicated limit | Own limit |
|---|---|---|
| **Basic** | 5 (extras locked) | 5 (extras locked) |
| **Free** | 5 (extras locked) | All locked |

#### Gate keys

| Gate | minTier | Limit | Used for |
|---|---|---|---|
| `templates_duplicate` | `'free'` | 5 | Duplicate from Default action |
| `templates_manual` | `'basic'` | — | Apply template in survey/quote UI |
| `templates_own` | `'basic'` | 5 | Create/approve own templates (POST + PATCH approve) |
| `templates_ai` | `'basic'` | — | AI generation from uploaded quotes |

### Media limits

Images converted to WebP client-side (`src/lib/mediaGate.js`). Limits enforced per-section AND per-document.

| Tier | Photos / section | Photos / document | Videos | Photo input max | Video max |
|---|---|---|---|---|---|
| **Free** | ❌ | ❌ | ❌ | — | — |
| **Basic** | 10 | 20 total | ❌ | 20 MB | — |
| **Trial / Premium** | 25 | 100 total | 5 | 20 MB | 10 MB |

In collective context: **owner's limits apply** regardless of contributor's personal tier.

### AI usage

| Tier | Calls / month | Reset |
|---|---|---|
| Free | 0 | — |
| Basic | 0 | — |
| Trial | 20 | 1st of each month 00:00 UTC |
| Premium | 20 | 1st of each month 00:00 UTC |

Tracked in `ai_usage` table. No physical row deletion — new `year_month` row starts at 0 automatically.

### Downgrade write-lock (`applyDowngradeLock`)

Triggered when: subscription expires → `'free'`, or SA sets tier to `'free'`.

- Seed documents (`is_seed = true`): always stay writable.
- All other personal documents: `is_read_only = true`.
- **Basic** does NOT trigger the lock — Basic has unlimited docs. `clearDowngradeLock` is called instead.
- Upgrading to Basic or Premium: `clearDowngradeLock` → all personal docs unlocked.

### pricing_config keys (DB)

| key | value |
|---|---|
| `basic_monthly_huf` | 3999 |
| `premium_monthly_huf` | 7999 |
| `extra_seat_huf` | 1500 |
| `basic_max_sections` | 10 |
| `max_items_per_section` | 100 |
| `basic_max_photos_per_section` | 10 |
| `basic_max_photos_per_document` | 20 |
| `premium_max_photos_per_section` | 25 |
| `premium_max_photos_per_document` | 100 |
| `premium_max_videos` | 5 |
| `basic_photo_size_mb` | 20 |
| `premium_video_size_mb` | 10 |
| `basic_max_templates` | 5 |
| `ai_monthly_prompts` | 20 |
| `trial_days` | 14 |
| `payment_grace_days` | 5 |

---

## 8. Gate Architecture

### The problem this solves

Previously: permission checks scattered across 30+ API routes and UI components, mobile and desktop done separately. Adding a new tier rule = hunting through dozens of files. This is the fix.

### Single source of truth: `src/lib/featureGates.js`

**This is the ONLY file to edit when tier rules change.**

```js
export const TIER_RANK = { free: 0, basic: 1, premium: 2 };

export function getEffectiveTier(profile) {
  // Pure function — no server deps. Safe for client + server.
  if (!profile) return 'free';
  if (profile.role === 'superadmin') return 'premium';
  if (profile.subscription_tier === 'premium' || profile.is_subscription_premium) return 'premium';
  if (profile.trial_ends_at && new Date(profile.trial_ends_at) > new Date()) return 'premium';
  if (profile.subscription_tier === 'basic') return 'basic';
  return 'free';
}

export const FEATURE_GATES = {
  document_create:    { minTier: 'basic', collectiveMinTier: 'premium' },
  pre_check:          { minTier: 'basic' },
  client_portal:      { minTier: 'basic' },
  website:            { minTier: 'basic' },
  calendar:           { minTier: 'basic' },
  templates_manual:   { minTier: 'basic', limit: 5 },
  templates_ai:       { minTier: 'premium' },
  video_upload:       { minTier: 'premium' },
  ai_prompts:         { minTier: 'premium', limit: 20 },
  upload_quotes:      { minTier: 'premium' },
  pricing_db:         { minTier: 'premium' },
  knowledge_db:       { minTier: 'premium' },
  collective_access:  { minTier: 'premium' },
};
```

`collectiveMinTier` — applies when the action is in a collective workspace. `document_create` requires Basic in personal, Premium in collective.

### `getEffectiveTier` location

Lives in `featureGates.js` (not `subscriptionLimits.js`) — pure function, no server imports, safe for client components. `subscriptionLimits.js` re-exports it for backwards compatibility:

```js
// subscriptionLimits.js
export { getEffectiveTier } from './featureGates';
export function isEffectivePremium(profile) { return getEffectiveTier(profile) === 'premium'; }
```

**Never check `subscription_tier` directly** in routes or components. Always use `getEffectiveTier()` or the gate utilities below.

### Backend: `src/lib/checkGate.js`

```js
checkGate(profile, feature, { inCollective: boolean })
// Returns { allowed: true } or { allowed: false, upgradeTarget, error }
// Superadmins always pass. inCollective defaults to false.
```

Usage in every API route:
```js
const gate = checkGate(profile, 'ai_prompts');
if (!gate.allowed)
  return Response.json({ error: gate.error, upgrade_required: gate.upgradeTarget }, { status: 403 });

// Collective context (document belongs to a collective):
const gate = checkGate(profile, 'document_create', { inCollective: !!doc.collective_id });
```

### Frontend: `src/hooks/useFeatureGate.js`

```js
useFeatureGate(feature, { inCollective?: boolean })
// Returns { allowed, upgradeTarget, effectiveTier, inCollective, limit }
// Auto-detects activeCollectiveId from AppContext.
// Pass inCollective explicitly in create-document forms where user picks a workspace.
```

Usage in every component (mobile and desktop — same hook):
```jsx
const { allowed, upgradeTarget } = useFeatureGate('ai_prompts');
// AI buttons: always visible, onClick triggers upgrade overlay when !allowed
// Create buttons: replaced with <UpgradePrompt> when !allowed

// Create form with workspace picker:
const { allowed } = useFeatureGate('document_create', { inCollective: selectedWs !== 'personal' });
```

### Upgrade UI: `src/components/UpgradePrompt.jsx`

Two modes:

```jsx
// Self-contained: renders its own trigger button
<UpgradePrompt target="premium" variant="inline" />
<UpgradePrompt target="premium" variant="button" />

// Controlled: parent's button opens the overlay
const [open, setOpen] = useState(false);
<button onClick={allowed ? doThing : () => setOpen(true)}>Feature</button>
<UpgradePrompt target="premium" isOpen={open} onClose={() => setOpen(false)} />
```

Desktop → Modal. Mobile → Sheet. Both from existing components.

### Rules

- **Never** check `subscription_tier` directly in routes or components.
- **Never** add tier logic outside `featureGates.js`. Add it there, everything else picks it up.
- Mobile and desktop use the **same hook** — no separate versions.
- Superadmins bypass all gates unconditionally.
- AI buttons: always **visible and clickable** for Basic users. Click opens the upgrade Modal/Sheet.
- **Permission ≠ Subscription.** See §6a for the two-gate model before writing any UI guard. The most common mistake is using `canEditSection` or `showOwnerActions` to hide subscription-gated features — wrong gate, wrong question.

---

## 9. DB Schema

### profiles (key subscription fields)

```sql
subscription_tier        TEXT NOT NULL DEFAULT 'free'
                         CHECK (subscription_tier IN ('free', 'basic', 'trial', 'premium'))
                         -- 'free'    = no payment (was 'basic' before migration 202)
                         -- 'basic'   = paid 3.999 Ft/hó, unlimited docs, no AI
                         -- 'trial'   = free 14-day trial (full Premium)
                         -- 'premium' = paid 7.999 Ft/hó, full product
is_subscription_premium  BOOLEAN DEFAULT false
                         -- AUTO-SYNCED by DB trigger. Always = (subscription_tier = 'premium').
                         -- Do NOT set directly — set subscription_tier instead.
trial_ends_at            TIMESTAMPTZ
subscription_grace_until TIMESTAMPTZ
creem_customer_id        TEXT
```

### Subscription state truth table

| subscription_tier | trial_ends_at | getEffectiveTier() | Meaning |
|---|---|---|---|
| `'free'` | null | `'free'` | No payment, seed docs only |
| `'basic'` | any | `'basic'` | Paid Basic plan |
| `'trial'` | future | `'premium'` | Active trial |
| `'trial'` | past / null | `'free'` | Expired trial → Free |
| `'premium'` | any | `'premium'` | Paid Premium |

### How to change a user's subscription (code)

```js
// Grant Basic (webhook / SA console)
await admin.from('profiles').update({ subscription_tier: 'basic' }).eq('id', userId);
await clearDowngradeLock(userId, admin);  // Basic = unlimited docs

// Grant Premium (webhook / SA console)
await admin.from('profiles').update({ subscription_tier: 'premium' }).eq('id', userId);
await clearDowngradeLock(userId, admin);
await unfreezeInclusiveCollective(userId, admin);

// Revoke to Free (webhook on expiry / SA console)
await admin.from('profiles')
  .update({ subscription_tier: 'free', is_subscription_premium: false, trial_ends_at: null })
  .eq('id', userId);
await applyDowngradeLock(userId, admin);  // lock non-seed docs
// freeze inclusive collective separately
```

### ai_usage

```sql
CREATE TABLE public.ai_usage (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  year_month TEXT NOT NULL,       -- 'YYYY-MM'
  call_count INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, year_month)
);
-- RLS: deny all direct access — admin client only
```

### collectives (key fields)

```sql
id              UUID PRIMARY KEY
name            TEXT
is_inclusive    BOOLEAN DEFAULT false
status          TEXT CHECK (status IN ('not_activated', 'active', 'frozen', 'deleted'))
collective_tier TEXT CHECK (collective_tier IN ('xs', 'custom'))
deleted_at      TIMESTAMPTZ
```

---

## 10. Implementation Checklist

### Phase 1 — Gate Architecture + DB ✅

- [x] `src/lib/featureGates.js` — `TIER_RANK`, `getEffectiveTier`, `FEATURE_GATES`
- [x] `src/hooks/useFeatureGate.js` — frontend hook, collective-context-aware
- [x] `src/lib/checkGate.js` — backend guard with `inCollective` support
- [x] `src/lib/subscriptionLimits.js` — re-exports `getEffectiveTier`, `isEffectivePremium` delegates
- [x] `src/lib/aiUsage.js` — `checkAndIncrementAiUsage`, `getAiUsage`
- [x] Migration 202 applied — new tier CHECK, backfill, `ai_usage` table, `pricing_config`

### Phase 2 — Billing ✅

- [x] `POST /api/checkout` — passes `productId` from client (no route change needed)
- [x] `POST /api/webhooks/creem` — `grantPremium(tier)` accepts tier param; `revokePremium` writes `'free'`
- [x] `/elofizetes` desktop + mobile — 3-tier pricing cards (Free / Basic / Premium)
- [x] `NEXT_PUBLIC_CREEM_BASIC_PRODUCT_ID` added to `.env.local` and Vercel

### Phase 3 — API Sweep ✅

- [x] Survey / Quote / Project creation routes — `checkGate(profile, 'document_create')`
- [x] Media upload routes — per-section + per-document limits, video gate
- [x] Template routes (`/api/sablonok`) — gate + 5-template Basic limit
- [x] 16 AI routes — `checkGate('ai_prompts')` + `checkAndIncrementAiUsage`
- [x] `GET /api/ai/usage` — returns monthly usage for current user
- [x] Collective creation route — `checkGate('collective_access')`
- [x] Website, Pricing DB, Knowledge DB routes — gated

### Phase 4 — Frontend Sweep ✅

- [x] `src/components/UpgradePrompt.jsx` — self-contained + controlled (isOpen/onClose) modes
- [x] `src/components/CollectiveSubscriptionModal.jsx` — Sheet on mobile, Modal on desktop
- [x] Survey / Quote / Project list pages (mobile + desktop) — creation button gated
- [x] Create-document forms (NewSurveyMobile, NewSurveyDesktop, OfferNewMobile, OfferListDesktop, ProjectNewMobile, ProjectsListDesktop) — collective workspace selection gated
- [x] AI buttons (DashboardMobile JARVIS, SurveyDetailMobile prompt chip) — always visible, upgrade overlay on click for Basic/Free
- [x] Template management — gate + 5-limit counter for Basic
- [x] Media upload — video gate client-side (`accept` attribute)
- [x] Website builder, Pricing DB, Knowledge DB — entry points gated
- [x] Dashboard (mobile + desktop) — workspace status banners removed; messages live only inside pods
- [x] Profile pages (mobile + desktop) — 4-tier badge (Free / Alap / Próba / Prémium)

### Phase 5 — Admin ✅

- [x] `/api/superadmin/subscriptions` — 4-way tier selector (free/basic/trial/premium); Basic → `clearDowngradeLock`, Free → `applyDowngradeLock`
- [x] `/superadmin/subscriptions` page — 4-pill tier selector
- [x] `/api/superadmin/ai-usage` + `/superadmin/ai-usage` page — monthly AI usage dashboard

### Bug fixes applied post-implementation

- **`revokePremium` wrote `'basic'`** — fixed to write `'free'` (webhook handler)
- **SA console applied `applyDowngradeLock` for Basic** — fixed: Basic → `clearDowngradeLock`, only Free → `applyDowngradeLock`
- **`getEffectiveTier` in `subscriptionLimits.js` caused client build error** — moved canonical implementation to `featureGates.js` (no server deps); `subscriptionLimits.js` re-exports it
- **Dashboard showed workspace frozen/not-activated banners** — removed; workspace status now only inside the pod
