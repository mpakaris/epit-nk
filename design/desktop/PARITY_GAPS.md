# Inconsistencies: tasks for an agent

Written 2026-12-25 from reading the code in the working tree (includes uncommitted changes). Nothing was run. Line numbers are from that date: search for the symbol if a line has moved.

- **Part A**: pricing and gating. Do this first. It affects paying users.
- **Part B**: features in mobile that desktop lacks.
- **Part C**: questions for the owner.

## How to work through this file

1. Read `CLAUDE.md` and `AGENTS.md` first. Their rules win over this file.
2. One task per commit. Tick the box when its acceptance check passes.
3. Before any Part A task, consult the `advisor` subagent (payments, permissions, god mode).
4. **Part A** changes shared logic, so editing both mobile and desktop files is expected there.
5. **Part B** never edits mobile components. Mobile is the behaviour reference. If logic must be shared, do not move it out of a mobile file without asking: copy it, or put new shared pieces where only desktop imports them.
6. Desktop UI: `.dk-*` classes, `Modal` / `ConfirmModal` / `AlertModal` only, `navPrefix` on links, check `contextSwitching`.
7. Every new string goes into `messages/hu.json`, `de.json` and `en.json`. Reuse the mobile keys where possible.
8. After each task: `npm run lint`, `npx vitest run tests/i18n.test.js`, and the tests that cover what you touched.

Path shorthand: `A/` = `src/app/[locale]/`.

---

# Part A: Pricing and gating

## The pricing rules (confirmed by the owner, 2026-12-25)

| Tier | Documents (survey, quote, project) | Collectives |
|---|---|---|
| Free | the 1 pre-filled document of each type (`is_seed = true`) | no |
| Basic | unlimited | no |
| Premium (and active Trial) | unlimited | yes, can add |

- Every user gets 1 pre-filled document of each type, marked `is_seed = true` (`src/lib/seedPersonalDocs.js`, called from `app/api/entity/data/route.js:146`).
- On Free, only seed documents are editable. Every other document is read-only: it can be deleted, not changed.
- Seed documents cannot be deleted (already enforced in the three DELETE routes). So Free never creates new documents.
- Client Pre-Check: Premium only, for now.
- AI template generation from uploaded quotes: Basic too, **once** per user. It may invite the user to Premium features.
- The old limit of 5 is from the retired pricing system and is obsolete.

The gate to use: `src/lib/featureGates.js` (rules), `src/lib/checkGate.js` (API), `src/hooks/useFeatureGate.js` (UI). Every limit must be checked in **both** UI and API, from one definition.

- [x] **A1. Basic users are limited to 1 document (critical)**
  - Current: the three create routes and others call `checkPersonalLimit` whenever `!isEffectivePremium(profile)`, which includes Basic. `pricing_config.basic_max_surveys/quotes/projects` were set to 1 in migration 163.
  - Change: personal creation is Basic+ (`document_create.minTier: 'basic'` is already right), collective creation is Premium. Basic and Premium are unlimited. Free creates nothing. Replace the `checkPersonalLimit` calls below with `checkGate(profile, 'document_create', { inCollective })`. Error messages must match.
  - API: `app/api/surveys/route.js:63`, `quotes/route.js:52`, `projects/route.js:29`, `quotes/ai-generate/route.js:41`, `surveys/[id]/duplicate/route.js:39`, `quotes/[id]/duplicate/route.js:58`, `appointments/route.js:80,101,124`.
  - Also check for unguarded creation paths: quote acceptance that creates a project (`quotes/[id]/accept`, and status change in `quotes/[id]/route.js`), `surveys/upload`, any import route.
  - UI: `A/felmeres/SurveyListDesktop.jsx:54`, `A/felmeres/mobile/SurveyListMobile.jsx:249`, `A/ajanlatok/OfferListDesktop.jsx:43`, `A/ajanlatok/mobile/OfferListMobile.jsx:200`, `A/projektek/desktop/ProjectsListDesktop.jsx:59`, `A/projektek/mobile/ProjectsListMobile.jsx:201,244`, `A/dashboard/desktop/DashboardDesktop.jsx:251-254`.
  - Accept when: Basic creates 2+ of each type in UI and API. Free gets an upgrade prompt in UI and 403 from the API.

- [x] **A2. UI and API must agree for Free**
  - Current: the UI blocks Free from creating (correct), but the API counts documents against a limit of 1, so it would let a Free user with no seed create one.
  - Change: covered by A1. Check that every creation entry point uses `useFeatureGate('document_create')`, including `components/NewAppointmentModal.jsx`, `components/mobile/FloatingNav.jsx` and both dashboards. Hide or gate "duplicate" too.
  - Check that seeding runs for every user, including older accounts without seeds.
  - Accept when: a new Free user has 1 editable survey, quote and project and cannot create more.

- [x] **A3. Basic users' documents get locked read-only (critical)**
  - Current: `app/api/auth/profile/route.js:66-87` ("Lazy lock catch-up") runs `applyDowngradeLock` on every profile load for `subscription_tier === 'basic'`. Unlocking (lines 90+) only happens for Premium.
  - Change: remove the Basic lock. Add a catch-up that unlocks personal documents for Basic users who were already locked (documents only: do not unfreeze collectives). Keep the lock for Free and expired trial.
  - Also fix `src/lib/downgradeLock.js`: it must lock **every** non-seed personal document on Free. Today it skips a type with a single document (`docs.length <= 1`) and, with no seed, keeps the oldest one editable. Remove both.
  - Also verify: read-only documents can still be deleted from UI and API; every change route (document and sub-resources) rejects them (see `is_read_only` rule in `CLAUDE.md`); unlock or transfer paths (A8) cannot make them editable for Free.
  - Accept when: a Basic user's documents stay editable after reload and locked ones unlock. After a drop to Free only seeds are editable, and the rest can be deleted but not changed.

- [x] **A4. Old limit of 5 in document creation forms**
  - `A/felmeres/mobile/NewSurveyMobile.jsx:172,191,212` (`surveys.length >= 5`)
  - `A/ajanlatok/mobile/OfferNewMobile.jsx:201-203` (`quoteCount >= 5`)
  - `messages/*`: `quotes.offerLimitReached` says 5.
  - Change: use the A1 helper. Count personal documents only.

- [x] **A5. Template limits of 5**
  - Current: `featureGates.js` `templates_duplicate` and `templates_own` have `limit: 5`; `app/api/sablonok/route.js:7` (`TEMPLATE_LIMIT`), `applyLocks` (lines 25-45), count check in POST; `app/api/sablonok/[id]/route.js:42-60` (`>= 5`); `A/sablonok/mobile/SablonokMobile.jsx` lock banners and upgrade sheet; `pricing_config.basic_max_templates`.
  - Change: Basic and Premium are unlimited. Remove the limit, the count checks and the Basic lock logic. Free behaviour: see C1 (until answered, leave Free as is).
  - Accept when: a Basic user creates and duplicates 6+ templates and none is marked locked.

- [x] **A6. Desktop templates require Premium, mobile allows Basic**
  - `A/sablonok/desktop/SablonokDesktop.jsx:508` uses `isEffectivePremium`; lines 639, 742-787.
  - Change: use `useFeatureGate('templates_own')` and `templates_duplicate`.
  - Accept when: a Basic user can create, edit, delete and duplicate templates on desktop.

- [x] **A7. Direct tier checks that bypass the gate**
  - Replace `isEffectivePremium` / `subscription_tier` / `is_subscription_premium` feature checks with the gate:
    - `A/felmeres/[id]/desktop/SurveyDetailDesktop.jsx:1329`: applying a template requires Premium; gate `templates_manual` says Basic.
    - `app/api/pre-checks/route.js:50` and `NewSurveyMobile.jsx:283,538`: Premium, which is correct. Fix the gate instead: `pre_check.minTier: 'premium'`, then use it here and at both entry points.
    - `A/felmeres/mobile/SurveyDetailMobile.jsx:205`: 3-photo cap for non-Premium; `getMediaLimits` allows Basic 10 per section. Also `InlineUpload.jsx:18` and message `mobilePods.roomPhotoLimitBtn`.
    - Transfer to collective: `SurveyListDesktop.jsx:392`, `SurveyListMobile.jsx:539`, `OfferListMobile.jsx:293` (use `collective_access`).
    - `ProjectDetailMobile.jsx:428`, `NewExpenseModal.jsx:45`, `components/mobile/QuickCostSheet.jsx:40`: hand-written `hasPremium` (use `ai_prompts`).
    - `app/api/website/route.js:41,127,153`, `app/api/uploaded-quotes/**` (see A14).
  - Display-only checks (badges, billing pages) can stay.

- [x] **A8. Transfer unlock reads the config table wrongly**
  - `src/lib/transferLock.js:20-50` selects columns `max_projects` / `max_quotes` / `max_surveys` from `pricing_config`, which is a key/value table, so it falls back to 5. It also limits Basic.
  - Change: allow Basic and Premium; Free may not unlock a document. Callers: `app/api/surveys/[id]/route.js:88`, `quotes/[id]/route.js:84`, `projects/[id]/route.js:128`.

- [x] **A9. Collectives are Premium only: verify every path**
  - `collective_access` exists in `featureGates.js` but nothing reads it; routes use `isEffectivePremium`. Switch to the gate.
  - Verify: creating, activating, resuming and inviting; creating documents inside a collective (create and duplicate routes check membership role, not the owner's tier); plan change Premium to Basic in `app/api/webhooks/creem/route.js` freezes the inclusive collective.
  - Accept when: Free and Basic get 403 from the API and an upgrade prompt in UI.

- [x] **A10. AI routes found without a tier gate**
  - `app/api/sablonok/ai-generate`, `pre-checks/generate-questions`, `pre-checks/[id]/generate-questions`, `jarvis/classify`, `format-notes`. Found by text search: read each, then add `checkGate` with the right feature. CLAUDE.md R16 also requires `globalRateLimit`.

- [ ] **A11. Marketing and app copy**
  - `src/lib/landingI18n.js`: `freeItems` lines 34 (HU), 336 (DE), 622 (EN) say 1 project, 5 quotes, 5 surveys. Must be 1 of each. Check Free "can be invited to collectives" against C2.
  - `freeItems` should describe the 1 pre-filled document of each type; `subscription.freeFeatures` ("3 pre-seeded documents") is essentially right.
  - `messages/*`: `subscription.basicFeature3` ("5 custom templates"), `sablonok.pod1EmptyFreeSub`, `sablonok.addTmplUpgradeBody`, `common.basicCreateLimit`, `upgrade.body` and `upgrade.title` ("free Basic plan"), `mobilePods.surveyLimitReached` ("Basic plan ... (1)"), `projects.basicLimitReached`, `quotes.offerLimitReached`.
  - `collectives.inclusiveLockedText` says max 3 members; `subscription.premiumFeature4` says 1+1 (see C3).
  - Basic feature lists must not mention collectives.

- [ ] **A12. Update the docs**
  - `PRICING.md`: §1 table (Pre-Check Premium only, template limits removed, AI generation once on Basic), §5a, §7 (document and template limits), §8 (`FEATURE_GATES` listing does not match the code), §10 (claims create routes call `checkGate('document_create')`; they do not).
  - `CLAUDE.md`: "Subscriptions" table and rule R9 still describe the old model (5 surveys, 5 quotes, no Basic paid tier).
  - `pricing_config`: retire `basic_max_surveys/quotes/projects/templates` with a new migration once no code reads them.

- [ ] **A13. Tests**
  - Add tests for Free / Basic / Premium / expired trial: create each document type (API), collective create, downgrade lock, delete of a read-only document.

- [x] **A14. AI template generation from uploaded quotes: Basic, once**
  - Current: `app/api/uploaded-quotes/route.js:120,141` and `[id]/route.js:17` require Premium, so a Basic user cannot upload and never reaches generation. `generate-templates/route.js:119` allows Basic but does not limit how often: it sets `profiles.ai_templates_generated` (line 235) and never checks it. No UI reads the flag.
  - Change: `upload_quotes.minTier: 'basic'`, use it in the three upload routes. In `generate-templates`, return 403 for Basic when the flag is already true; set the flag only on success and guard against two parallel runs. In `SablonokMobile.jsx` (and desktop B3.2) show the used state with an invitation to Premium features.
  - Accept when: a Basic user uploads, generates once, and the second run is refused in UI and API.

---

# Part B: Desktop parity

Moved to `openTask.md` (the single list of open work).

---

# Part C: Open questions

Ask before doing the affected part. The default applies only where one is given.

- **C1.** Templates on Free: none, or some? Default: unchanged.
- **C2.** Can Free and Basic users be invited into someone else's collective as contributors? Default: yes, as today.
- **C3.** Inclusive collective size: 2 people (PRICING.md) or 3?
- **C4.** Do the other limits stay: Basic 10 sections per document, photo caps, AI for Premium only? Default: unchanged.
- **C5.** Current prices: the app shows 7 999 Ft, the landing page 7 990 Ft (HU) and 6 999 Ft (DE/EN), PRICING.md has Basic 3 999 and Premium 7 999. Which are right?
- **C6.** May Premium users run the quote-based template generation more than once? Default: unchanged (no limit).

---

# Part A: corrections from the advisor review (2026-12-25)

**These override Part A above where they differ.** Read from source; nothing was run.

## Safety rules for every agent
- **Never run `npx vitest` with the default config.** `vitest.config.mjs` has a `globalSetup` that cleans up records in the database from `.env.local` before and after every run, including the i18n test. Use a config without `globalSetup` for i18n and pure unit tests (W1.1). Write DB tests, do not run them.
- No commits, no applying migrations, no database or Creem calls. This replaces "one task per commit" above.

## Wrong premises
- After migration 202 the `basic_max_surveys/quotes/projects` rows are deleted, so the API limit for Basic falls back to 5, while the UI blocks at 1. Same fix.
- The project DELETE/PATCH routes do **not** enforce `is_read_only`, `is_seed` or `locked_reason`: `app/api/projects/[id]/route.js:17-30` does not select them. The profile select there also lacks tier fields.
- Seeding is not guaranteed: `entity/data` seeds only when all three lists are empty; `seedPersonalDocs` checks surveys only, counts deleted rows and ignores insert errors; trigger 204 creates none.

## Wave 1 (do in this order, ship together)
- [x] **W1.1** Test config without `globalSetup`.
- [x] **W1.2** Project route selects. Add missing `is_read_only` guards on sub-resource routes: `invoices` POST, `invoices/[id]/{approve,send,media,media/[mediaId]}`, `invoice-splits`, `labour-entries` + `[id]`, `diary` + `[id]`, `upload`, `photos/[id]`, `share`, `payment-plan` + sub-routes, `projects/[id]/members`, `media-items/[id]`, `quotes/[id]/media/[mediaId]`, `quotes/[id]/terms-pdf`, `surveys/[id]/media/[mediaId]`, `surveys/[id]/analyze-layout`.
- [x] **W1.3 (A3)** In order: (a) extract `freezeInclusiveCollective` from `applyDowngradeLock`; call it for Basic in the superadmin subscriptions route and the profile catch-up. (b) Make `seedPersonalDocs` check each table for a live personal seed and insert only what is missing; keep superadmins and impersonation excluded. (c) `applyDowngradeLock`: ensure seeds first, then lock all non-seeds; if seeding a type fails, log and skip locking that type; remove both fallbacks. (d) Catch-up lock for effective tier `free` (includes expired trial), only when unlocked non-seeds exist. (e) Basic catch-up calls `clearDowngradeLock` only; never `unfreezeInclusiveCollective`. Keep the `effectiveUserId === user.id` guard on every catch-up. Never clear `locked_reason` or collective status. Add a migration file for a partial unique index per table on live personal seeds (include a duplicate check; code must work without it).
- [x] **W1.4 (A1, A2, A4)** API and UI together. Keep `code: 'LIMIT_REACHED'` and `docType` in 403 bodies and add `upgrade_required` (create forms branch on it). Remove `atCreateLimit`. `quotes/ai-generate` also needs `ai_prompts`, and its collective branch needs an owner/admin and collective-status check. In `appointments`, gate before inserting. Also gate `quotes/[id]/accept` (select tier fields; UI needs an upgrade prompt), `quotes/[id]/duplicate-survey-media`, `lib/waAssistant/actions/createSurvey.js`, `lib/waAssistant/agentTools.js:370`. `surveys/upload` and status change are not creation paths. Default missing tier to `'free'` in `AppContext.jsx:227,495` and `authActions.js:26`. `superadmin/websites/route.js:53` must write `'free'` plus lock, not `'basic'`.
- [x] **W1.5 (A8)** Allow unlock for Basic, Premium, and for seed documents. Refuse transfer of seed or read-only documents. PATCH on all three types accepts `collective_id` unchecked: validate membership, role and gate, or drop the field.

## Wave 2
- [x] **W2.1 Activation security.** `app/api/checkout/activate/route.js` grants Premium when the subscription cannot be resolved ("granting anyway") and never checks it belongs to the caller. Fail closed; verify ownership.
- [x] **W2.2 Basic billing is not wired.** `activate` always writes `premium`; `getProductFamily` in `webhooks/creem/route.js` does not know the Basic product; `subscription.updated` changes nothing for personal plans; any cancel/expiry calls `revokePremium` (to Free). Map product to tier, add a Basic grant, check for another active subscription before revoking, freeze the inclusive collective on Premium to Basic. `subscriptions.product_family` may have a DB constraint: check migrations.
- [x] **W2.3 (A5-A7, A9, A10, A14)** with these changes: A5 keep the Free branch of `applyLocks`; delete the dead approval limit in `sablonok/[id]`. A9 also gate `collectives/activate`; keep the `scheduled_cancel` logic. A10 also: `quotes/[id]/parse-entry`, `generate-entries`, `surveys/[id]/{fill-property,generate-from-voice,analyze-layout}`, `entries/[entryId]/{fill-entry,generate-items}`; `transcribe` and `jarvis/classify` also need `globalRateLimit`. A14 claim the run atomically (flag false to true), release on every failure, select `role`; only Basic runs set the flag (default, so a trial run does not use it up).

## Wave 3
- [ ] A11 copy, A12 leftovers (only `basic_max_templates` still needs a retirement migration; also `superadmin/pricing/page.js:12-14`), A13 tests (written, not run).

Follow the gate for collective `admin` creation (caller's tier). PRICING.md contradicts itself here: flag to the owner.

## Wave 2 additions (found after wave 1)
- [x] **W2.4** `quotes/[id]/duplicate-survey-media` does not check access to `source_survey_id`: any survey can be copied. Require the same access as reading that survey.
- [x] **W2.5** `quotes/[id]/duplicate` lets any collective member, contributors included, duplicate into the collective. PRICING.md roles table: owner only (match the create routes: owner/admin).
- [x] **W2.6** `collective_members.status = 'retracted'` is reported as rejected by the DB CHECK (`webhooks/creem`, `lib/downgradeLock.js` freezeInclusiveCollective). Verify against migrations; if true, fix with a migration file or an allowed status, and log update errors.
- [x] **W2.7** Monthly AI quota (`ai_prompts` limit 20) is reported as counted only in `invoice-ai`. Verify, then count it in every `ai_prompts` route via `lib/aiUsage.js`.

## After wave 2
- [x] `subscriptions/{cancel,resume,upgrade}` now require that the caller owns the subscription (`lib/subscriptionOwnership.js`).
- [ ] `subscriptions/status` still returns the status of any subscription ID sent to it.
