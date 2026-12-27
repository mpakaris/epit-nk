# CLAUDE.md

@AGENTS.md

Epitek (OkosSzaki): lightweight SaaS for Hungarian solo contractors and small collectives (2-6 people). Not a full PM suite; it replaces scattered WhatsApp/Viber threads. Mobile-first. UI in Hungarian, translated HU/DE/EN.

## Read before working

- UI: `docs/design/mobile.md` or `docs/design/desktop.md`
- Pricing, tiers, limits: `PRICING.md` (the only place pricing is stated)
- Docs index: `docs/README.md` · Architecture: `docs/architecture/` · Features: `docs/product/features/` · Open work: `openTask.md`
- Mobile features missing on desktop: listed in `openTask.md`

---

# Advisor

Plan and implement in the main session. Consult the `advisor` subagent (`.claude/agents/advisor.md`, runs on Opus):
- before changes to migrations, auth/permissions, payments or "view as user"
- before architecture decisions with several viable approaches
- after two failed attempts at the same bug

It cannot see the conversation: send it the goal, relevant file paths, what was tried, and a specific question. Skip it for routine work. Don't run parallel agents unless asked.

---

# Stack and dev

Next.js 16 (App Router, `--webpack` build) + Supabase (Postgres, Auth).

```bash
npm run dev | build | start | lint
npx vitest run --config vitest.unit.config.mjs   # safe tests, includes i18n
```

**Do not run `npm test` or plain `npx vitest`.** The default config loads `.env.local` and deletes database records before and after every run.

- Middleware is `src/proxy.js`, not `middleware.js`. Its matcher must exclude API routes and static files.
- i18n: next-intl v4, `localePrefix: 'never'`, `pathnames: {}` in `src/i18n/routing.js`. Do not change it (localized paths break production RSC). Locale comes from the `NEXT_LOCALE` cookie.
- Migrations: `supabase/migrations/<NNN>_name.sql`, applied by hand in numeric order in the Supabase SQL Editor. No runner, and applied state is not tracked in the repo.

```js
createClient()       // @/lib/supabase/server  - API routes, verifies JWT
createAdminClient()  // @/lib/supabase/admin   - bypasses RLS; API routes use it for data
createClient()       // @/lib/supabase/client  - client components only
```

**Key libs (`src/lib/`):** `calculations.js` · `constants.js` (`formatMoney`, `formatDate`, `QUOTE_STATUSES`) · `permissions.js` (`canMutateDoc`, `canMutateEntry`) · `featureGates.js` / `checkGate.js` / `aiGate.js` (tiers) · `readOnlyGuard.js` · `collectiveGuard.js` · `transferLock.js` · `audit.js` · `impersonation.js` · `podColor.js` · `publicRoutes.js`.

**AppContext (`useApp()`):** `currentUser`, `isSuperAdmin`, `isAdmin`, `activeCollectiveId`, `collectives`, `setActiveContext`, `contextSwitching`, data arrays.

---

# Domain

**Workspaces:** personal (`owner_id = user.id`, `collective_id` null) and collective (shared). `profiles.active_collective_id` selects it; switch via `PATCH /api/auth/context`.

**Roles:** `superadmin` (there is exactly one) · collective `owner` (full access) · `contributor` (adds own entries, no document CRUD) · `user`.

**Routes:** `/felmeres` surveys · `/ajanlatok` quotes · `/projektek` projects · `/ugyfelek` clients · `/elozetesek` pre-checks · `/sablonok` templates · `/naptar` calendar · `/naplo` diary · `/kollektivak` collectives · `/weboldalam` website builder · `/elofizetes` subscription.
**Public:** `/pro/[slug]` tradesperson page · `/portal` client portal (email OTP; there is no `/clients/[id]` page) · `/precheck/[token]` client pre-check form · `/p/[token]` diary share.

A new public route goes into `src/lib/publicRoutes.js`, and check the matcher in `src/proxy.js`.

---

# Non-negotiable rules

## R1 Mobile and desktop are separate
Two UI trees; never mix them, and changing one must not affect the other. Never edit a mobile-only component for a desktop change or vice versa. Breakpoint: 768 px only. Use `useMobile()` from `@/hooks/useMobile`, never `window.innerWidth`. Mobile: `.m-root`, `--m-*` tokens, `src/components/mobile/`. Desktop: `.dk-*` classes, `src/styles/desktop.css`, `src/components/desktop/`. Touch targets at least 44 x 44 px.

## R2 Overlays
Never create a new `position: fixed` overlay. Use:
- `Modal`, `AlertModal` (success/error/warning), `ConfirmModal` (destructive) from `@/components/Modal.jsx`
- Mobile: `Sheet` (forms, pickers) and `BottomSheet` (context menu) from `@/components/mobile/`
- One approved exception: the "view as user" bar (`ViewAsBanner.jsx`).

## R3 Permissions on both layers
Client check for fast feedback, API check (re-read from DB, 403) as the authority. In a collective the creator of a document counts for nothing (a transferred document belongs to `owner_id`). Contributors see owner controls; refuse with `ownerOnlyResponse()` / `ownerOnlyClick`, do not hide them. Always both. The owner may create, edit, delete and change status; a contributor only edits or deletes own entries. Membership `status = 'active'` alone is not enough: check the role.
```js
const isOwner = isDocOwner(doc, user.id);   // @/lib/docAccess; select owner_id, created_by, collective_id
const isKollektivOwner = memberRole === 'owner';
if (!isOwner && !isKollektivOwner) return Response.json({ error: '...' }, { status: 403 });
```
`user_id`, `owner_id`, `created_by` on inserts come from the server session, never the request body.

## R4 Soft delete only
Never `.delete()` on `projects`, `quotes`, `surveys`, `clients`, `invoices`, `diary_entries`, `ideas`. Set `deleted_at`; every list query filters `.is('deleted_at', null)`. Sub-records (e.g. `quote_entries`) may be hard-deleted. The only exceptions are the superadmin account purge routes.

## R5 Data scoping
```js
// personal
.eq('owner_id', userId).is('collective_id', null).is('deleted_at', null)
// collective
.eq('collective_id', collectiveId).is('deleted_at', null)
```
Clients are always personal, never collective (GDPR).

## R6 Demo mode (removed)
There is no demo. Do not add `isDemoMode` checks or `/demo` prefixes; leftover ones are dead code to delete.

## R7 Design tokens
No hardcoded hex or radius in JSX `style`. Use CSS variables or the `.dk-*` classes.

## R8 Translations (zero tolerance)
Every visible string is translated, Hungarian included. The only exception: `/superadmin` and the "view as user" bar are English only (messages sent to users are still localized).
- `[locale]` pages: `useTranslations('ns')`. Outside `[locale]`: `LANDING_I18N`/`AUTH_I18N` in `src/lib/landingI18n.js`.
- Landing page (`src/components/landing`): text is written in English in its markup and animations, with HU/DE in `src/lib/landing/hu.js` and `de.js`, keyed by that English. Change all three together; translate idiomatically, never word for word.
- Add the key to `messages/hu.json`, `de.json` and `en.json` together, then run the safe tests.
- The Edit tool can introduce curly quotes that JSON rejects; fix them byte-level.

## R9 Tier gates
Do not read `subscription_tier` directly for gating. Rules live in `FEATURE_GATES` (`featureGates.js`).
- API: `checkGate()`; creating a survey, quote or project (also duplicate, accept, appointment): `documentCreateBlock()`; AI routes: `aiPromptBlock()`.
- UI: `useFeatureGate()`. Gate both layers.

## R10 Errors, warnings, success
One concept, described in `docs/design/feedback.md`. In short:
- Call our API with `apiFetch` / `fetchJson`, never raw `fetch`. Failures then get a standard translated dialog unless the screen shows its own.
- Inline form errors: pass `quiet: true`. Elsewhere use `useFeedback()` or `AlertModal`; `ConfirmModal` before destructive actions.
- Check `res.ok`, reset busy state in `finally`, never show a raw `err.message` from the browser, and a failed load is not an empty list.

---

## R11 Banner layout
Icon + text + button: branch on `useMobile()` (desktop one row; mobile button on a second, right-aligned row). Never `flexWrap: 'wrap'`.

## R12 New tables
Right after every `CREATE TABLE`:
1. `ALTER TABLE public.<t> ENABLE ROW LEVEL SECURITY;`
2. `CREATE POLICY "deny_all_direct_access" ON public.<t> AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false);`
3. Indexes `(owner_id, deleted_at) WHERE collective_id IS NULL` and `(collective_id, deleted_at) WHERE collective_id IS NOT NULL`
4. `deleted_at TIMESTAMPTZ DEFAULT NULL` for user-owned content

## R13 Migrations
Every schema change is a migration file, applied before the dependent code is deployed.

## R14 Secrets fail closed
```js
if (!process.env.MY_SECRET || value !== process.env.MY_SECRET)
  return Response.json({ error: 'Unauthorized' }, { status: 401 });
```

## R15 Webhook signatures
Reject if the secret is unset or the signature is absent or invalid. Compare with `crypto.timingSafeEqual()`. Read the raw body (`request.text()`) before parsing.

## R16 Rate limiting
Use `globalRateLimit` from `@/lib/rateLimitGlobal` (not `rateLimit`) on unauthenticated endpoints, paid external APIs (OCR, AI, SMTP, PDF) and public user content. Rates: password reset 5/h/IP · quote send 10/h/user · OCR and invoice AI 20/h/user · contact 5/h/IP.

## R17 Audit logging
Every mutation and external API call: `logAudit({ entityId, userId, userName, action, targetType, targetId, targetName, details })`, on success and failure. Payment routes include `subscription_id`, `product_id`, `creem_status`. Skip 401s, GET-only routes, 400 validation errors and side-effect-free AI helpers.

## R18 Read-only and collective status
Downgrade-locked documents (`is_read_only`) may be deleted whole but never changed. Every mutation route on a survey, quote or project **or any sub-resource** (entries, items, sections, drawings, rooms, media, AI fill, import, copy, duplicate) must guard with `readOnlyResponse()` / `checkReadOnly()` from `@/lib/readOnlyGuard`, after the permission check and before parsing the body. Superadmin is exempt. Collective writes also call `checkCollectiveStatus()`.

## R19 Security areas: test and fix in the same change
Applies when a change touches any of these:

| Area | Must hold | Shared code |
|---|---|---|
| Money | Checkout, webhook and subscription routes check ownership of every ID from the request; billing fields are never taken from a body; failed webhook writes return 500 | `collectiveBilling.js`, `subscriptionOwnership.js` |
| Access and sharing | Every ID from a request is checked against the caller; `shared_with` goes through the helper | `sharedWith.js`, `surveyAccess.js`, `clientAccess.js` |
| Accounts | No password in code; nobody joins a collective without accepting | `tempPassword.js` |
| Database and storage | New tables follow R12; functions that skip RLS are revoked from `anon`; a storage policy limits users to their own files | `supabase/checks/security_audit.sql` |
| User content | Never inserted as HTML; SVG only through `<SvgImage>`; uploads have size and type limits | `components/SvgImage.jsx` |
| Public endpoints and links | `globalRateLimit` keyed on the visitor's IP (not the server's own fetch) | `rateLimitGlobal.js` |

Before calling such a change done:
1. Consult `advisor` (for money, permissions, migrations: before editing).
2. Add a test in `tests/unit/` for the refusal case (stranger, wrong role, foreign ID), not only the success case.
3. Run `npx vitest run --config vitest.unit.config.mjs`.
4. Search for other places with the same flaw (all writers of a field, mobile and desktop, POST and PATCH) and fix them too.
5. A problem found but not fixed goes into `openTask.md` and into the reply. Update `security.md` when a finding opens or closes.

## R20 File size, SOLID and reuse
- **No source file over 500 lines.** Aim for under 350. (Translations, migrations and generated files are exempt.)
- **Look before writing:** `src/components/` (incl. `Modal.jsx`, `mobile/`, `desktop/`), `src/hooks/`, `src/lib/`. Extend what exists. Never copy a component or helper into a second file.
- **One job per file.** A screen only composes: sections and sheets get their own files and own their form state; data and handlers go into hooks; pure logic into `src/lib/`; API calls through `fetchJson` (`src/lib/api.js`; extend it if you need the status or error code).
- **Share logic across mobile and desktop** (hooks, lib, API); keep UI separate (R1). A change to shared logic is checked on both.
- Name files by what they do (not `Extras`, `Utils2`).
- **Files already over the limit:** do not grow them. Put new code in a new file and extract the part you touch. Backlog: `docs/refactoring/mobile-code-map.md`.

---

# Superadmin console

The superadmin only administers: no product screen is theirs. The console (`src/app/superadmin`, outside `[locale]`) is its own app: own layout, navigation and data, nothing from the product shell or `AppContext` (`Providers.jsx` leaves them out). Pieces: `src/components/superadmin/`, APIs under `/api/superadmin/`, guard `requireSuperadmin()` (`lib/superadminGuard.js`), account checks `lib/userDiagnosis.js`.

- English only. One responsive layout with `.sa-*` classes (`console.css`): R1's two UI trees do not apply here.
- A new tool is a page under `src/app/superadmin/` plus a row in `more/page.js`.
- Totals are read with `fetchAll()` (`lib/superadminData.js`): a plain query stops at 1000 rows.

# Superadmin: view as user

The superadmin holds a real session of the target user, view-only, for 60 minutes. No route or component knows about it: `currentUser` is simply that user. Start and exit: `src/app/api/superadmin/impersonation/`; rules: `src/lib/impersonation.js`; proxy guard in `src/proxy.js`. Details: `docs/architecture/auth-and-permissions.md`.

- **VA-1:** Looking changes nothing. A `GET` route that writes (seeds, locks, lazy creation, backfill) skips the write when `isViewOnly(request)`.
- **VA-2:** A write that goes from the browser straight to Supabase (auth, storage) checks `isViewing()` (`lib/viewAsClient.js`); the proxy cannot see it.
- **VA-3:** Sign out while viewing is `scope: 'local'` or `exitView()`. A global sign-out would log the user out of their devices.
- **VA-4:** Never add an "act as another user" shortcut to a route (cookie, header or parameter).
- **VA-5:** Superadmin changes to user data happen in the console, under `/api/superadmin/`, with `logAudit`.

---

# Other notes

- **Payments:** Creem. `POST /api/checkout`; webhooks at `POST /api/webhooks/creem`; plan writes go through `src/lib/billing.js`, pure rules in `billingPlans.js`. Local webhooks need ngrok: set `NEXT_PUBLIC_APP_URL` to it and browse through it.
- **Knowledge base search** (`POST /api/knowledge-base/search`, superadmin): if results are poor or a source returns nothing, check that `knowledge_base_search` still sets `SET LOCAL hnsw.ef_search = 400` and is `VOLATILE` (migration 173). See `docs/architecture/knowledge-base-sources.md`.
