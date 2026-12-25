# Open tasks

The single list of open work. Target: **launch in 1-2 weeks** (set 2026-12-25). Based on reading the code; nothing was tested against the live database, Creem or a browser.

`A/` = `src/app/[locale]/`. Tick a box when done. Pricing rules: `PRICING.md`.

## Rules for every agent

- Read `CLAUDE.md`, `AGENTS.md` and your section only.
- Tests: only `npx vitest run --config vitest.unit.config.mjs`. The default config deletes database records.
- No commits, migrations or DB/Creem calls unless the owner asks.
- Ask the `advisor` subagent before changing payments, permissions or migrations.
- `messages/*.json` is shared: agents running in parallel write new keys to `docs/i18n-pending/<epic>.json`; one agent merges them.

## Launch plan

| When | What |
|---|---|
| Today | Test signup and invitation after migration 214 (D1) |
| Week 1 | L1-L6 checks, E1 deploy, E2 security |
| Week 2 | AI packaging (AI1), E3, E4, L7-L14, E5 |
| Next, before the UI launch work (timing to confirm) | E6 phases A-C |
| After launch (recommended) | Desktop parity (B1-B8), ideas |

Recommendation, not yet agreed: desktop parity is too large for 1-2 weeks, so launch mobile-first. Desktop checkout for Basic (P1) is still needed for launch.

## Launch checks (requested by the owner)

- [ ] **L1. Supabase security check (live database).** RLS and policies on every table, grants for `anon`/`authenticated`, functions callable by clients, storage buckets and their policies, auth settings (email confirmation, redirect URLs, password rules), service key only on the server. Compare live state with `supabase/migrations/`. Overlaps S8, S9. Checked 2026-12-25: `anon`/`authenticated` have no table grants; 15 tables still have no RLS (appointments, catalogue_items, client_collective_shares, demo_events, password_reset_tokens, quote_client_comments, subbie_project_assignments, survey_entry_items, transfer_requests, and the `wa_` tables).
- [ ] **L2. AI prompt security.** Users must not be able to reprogram the AI. Check every route that puts user text, uploaded files, transcripts, client Pre-Check answers or WhatsApp messages into a model call: instructions kept separate from user data, output validated against a schema, no AI output that triggers actions or writes without checks, no other user's data in the context. Test with injection attempts, including text hidden in uploaded PDFs.
- [ ] **L3. Input length limits.** No user can store or send unlimited text. Every text field, textarea and prompt field gets a limit in the UI (`maxLength`), in the API (400 when exceeded) and in the database (`CHECK` constraint; check existing rows first). Also cap request body size, array lengths (rooms, items) and audio/file size. Today: 11 `maxLength` uses, no length constraints in migrations.
- [ ] **L4. Checkout process.** In Creem test mode, mobile and desktop: buy Basic, buy Premium, buy a collective, upgrade, downgrade, cancel, resume, failed payment, expiry. Check tier and collective status after each. Then one real purchase with live keys. Includes D6, S3, S4.
- [ ] **L5. Pricing gates, UI and API.** For every gate in `src/lib/featureGates.js` and each of Free, Basic, expired trial, Premium: the UI blocks with an upgrade prompt and the API returns 403 when called directly. Known gaps: `website`, `client_portal` and `calendar` are not enforced in the API.
- [ ] **L6. Scheduled jobs.** `api/cron/*` expect `x-cron-secret`, but Vercel Cron sends `Authorization: Bearer`, so trial reminders and transfer expiry probably fail. Verify in the logs and fix.

## Further checks (suggested, owner to confirm)

- [ ] **L7. Backups and restore.** Automatic backups on; restore tested once.
- [ ] **L8. Error monitoring and alerts.** No monitoring tool is installed. Alert on failed webhooks, crons and server errors; set a spending limit at OpenAI, Vercel and Supabase.
- [ ] **L9. Legal.** Pages exist (`/aszf`, `/adatkezeles`, `/impressum`, cookie banner). Check they name every processor (OpenAI, Creem, Supabase, hosting, file storage, email), match the new tiers, and have been reviewed.
- [ ] **L10. Personal data rights.** A user can delete their account and get their data.
- [ ] **L11. Email.** Signup, password reset, invitation, quote and portal mails arrive (SPF, DKIM, DMARC), in the right language.
- [ ] **L12. Production settings.** Live Creem keys and product IDs, all env variables, shared rate limiter (Upstash), domain, redirect URLs.
- [ ] **L13. End-to-end run on real phones.** New user: sign up, survey, offer, send, client opens portal, project. In HU, DE and EN.
- [ ] **L14. Dependencies and tests.** `npm audit`; point the default test config at a test database.

## AI packaging (decided direction, NOT built yet)

The owner said on 2026-12-25 not to build it yet. Start only on the owner's word.

- [ ] **AI1. New AI tiers.**
  - Basic: 3 AI prompts per month, **typed only**. On every AI use, an info popup: upgrade to Premium for dictation and "unlimited" (fair-use) AI.
  - Premium (and trial): unlimited AI including dictation, fair use based on consumption (cost).
  - Today: Basic has no AI prompts or dictation; Premium has 20 per month.
  - Advisor notes: one prompt = one job description returning a list; preparation calls are free; invoice reading, Jarvis, floor plan, template AI and Pre-Check stay Premium; one-time template generation stays separate; refund failed runs; count atomically (new migration, separate Basic and Premium counters); limit audio size and length on the server; `getRateFromMap` uses a wrong fallback rate and the main models have no price, so fix that before any cost cap; popup and "n of 3 left" built separately for mobile and desktop.
  - To decide: cost ceiling per Premium user per month (suggestion: USD 6); AI on collective documents Premium only (suggested yes).

## Owner decisions

1. `backup_before_refactor_2026-10-15T20-04-46-777Z.json` (database backup with client records) is tracked in git. Remove only, or also rewrite history (force push, all clones re-cloned)? The same question applies to client names in `docs/Quotes/` filenames.
2. PG Part C, C1-C6: templates on Free; Free/Basic as invited contributors; inclusive collective size (2 or 3); other limits (sections, photos, AI); current prices; repeat template generation on Premium.
3. May a collective `admin` create documents when only the owner is Premium? The code follows the caller's tier; `PRICING.md` contradicts itself.
4. Is the WhatsApp assistant a paid add-on that needs a gate now (S5)?
5. OK to commit the current work and the untracked docs?
6. Password reset and account deletion are now superadmin only. Should collective admins get them back (with strict limits)?

7. Start the acceptance fix (F6) and the access fixes (S10-S13) now? Suggested: before launch.
8. Project pipeline: confirm or change the defaults D1-D5 in `docs/product/project-pipeline.md`.
9. Launch the current landing page with corrected plans (P2, G1), or wait for the new one (G2-G4)? Suggested: correct it now, replace it later.

Pricing questions C1-C6: see Part C in `design/desktop/PARITY_GAPS.md`.

---

## E1. Deploy the pricing and billing changes (P0)

**D1. Migrations.** As the owner I want the schema ready before the code, so that billing writes do not fail.
- Apply `supabase/migrations/213_basic_billing_and_member_status.sql` **before** deploying.
- Apply `212_unique_live_personal_seed.sql`. It aborts if duplicate seeds exist; its header has the query and fix. The app works without it.
- [unverified] Confirm earlier migrations, at least 202-204 and 211, are applied.

- `214_lock_down_roles.sql`: **applied to production 2026-12-25** and verified read-only. Still to do: one normal signup, one Google signup, one invitation. Previous definitions are saved outside the repo in `~/epitek-db-backups/`.

**D2. Environment variables.** As the owner I want all variables set, so that checkout and activation work.
- `CREEM_API_KEY` (a `creem_test_` prefix selects the test API), `CREEM_WEBHOOK_SECRET`, `NEXT_PUBLIC_APP_URL`.
- `NEXT_PUBLIC_CREEM_{PREMIUM,BASIC,COLLECTIVE_SMALL,COLLECTIVE_MEDIUM,COLLECTIVE_LARGE}_PRODUCT_ID`. These are build-time: rebuild after changing.
- `CRON_SECRET`, `INTERNAL_CRON_SECRET`; `UPSTASH_REDIS_REST_URL`/`TOKEN` (optional).
- Add the names (no values) to `.env.example`, which lacks most of them.

**D3. Creem webhook events.** As a subscriber I want plan changes to reach the app, so that my access matches what I pay.
- Endpoint `POST /api/webhooks/creem` receives: `checkout.completed`, `subscription.active`, `.paid`, `.canceled`, `.expired`, `.paused`, `.update`, `.payment_failed`.
- Basic and Premium product IDs in Creem match D2.

**D4. Test accounts.** As the owner I want one account per tier, so that I can check the gates.
- Accounts: Free, Basic, expired trial (`subscription_tier='trial'`, past `trial_ends_at`), Premium. The superadmin route `api/superadmin/subscriptions` can set a tier.
- Free: 1 editable seed survey, quote and project; creating gives an upgrade prompt and 403; seeds cannot be deleted.
- Basic: 2+ of each type; no collectives; no AI dictation; templates beyond 5; template generation from uploads once.
- Expired trial: behaves as Free.
- Premium: unlimited, collective works, AI quota of 20 per month counts down.

**D5. Tell affected users.** As the owner I want to know what changes for existing accounts, so that I can warn them.
- On the next profile load (`api/auth/profile`): Free and expired trial get seeds if missing, all other personal documents become read-only (also when there is only one of a type), the inclusive collective freezes and open invitations are retracted.
- Basic: locked documents unlock; the inclusive collective stays or becomes frozen.
- AI features are now Premium only; Basic and trial-expired users lose them.
- Count affected accounts before deploying (read-only query).

**D6. Live purchase check [unverified].** As a buyer I want Basic and Premium checkout to set the right plan.
- In Creem test mode: buy Basic, buy Premium, change Premium to Basic, cancel. Profile tier, `subscriptions.product_family` and collective status are correct after each.

## E2. Security (P1)

**S1. Backup file in git.** As a client I want my data out of the repository, so that repo access does not expose it.
- After owner decision 1: untrack the file, add the pattern to `.gitignore`, make `scripts/backup_db.mjs` write outside the repo, rewrite history if decided. Never copy its contents anywhere.

**S0. Audit existing accounts. Done 2026-12-25:** one superadmin, four users; no unknown privileged account. Collective memberships were not audited in detail.

**S8. Cross-tenant deletes by platform admin.** `api/payment-plan/[id]/files/[fileId]`, `api/diary/photos/[id]`, `api/surveys/[id]/drawings/[drawingId]`: require ownership or collective role (R3).

**S9. Public storage bucket.** `invoices` (migration 005): verify live, make private, keep the client upload in `context/actions/invoiceActions.js` working.

**S2. Default password.** As a user I want resets to use a random password, so that nobody can guess it. Verified.
- The server default is gone; `context/actions/entityUserActions.js` and the user creation forms still prefill a fixed password. Generate one per reset or user; show it once.

**S3. Add-on checkout can target another collective.** As a collective owner I want only my payments to change my collective. Verified.
- `api/checkout/route.js` passes `collectiveId` from the body into Creem metadata unchecked; `api/webhooks/creem/route.js` then updates that collective.
- Accept: checkout returns 403 unless the caller owns the collective; the webhook checks ownership too.

**S4. Subscription status of any ID.** As a subscriber I want my billing data private. Verified (PG "After wave 2").
- `api/subscriptions/status/route.js`: require ownership with `src/lib/subscriptionOwnership.js`, as cancel/resume/upgrade do.

**S5. WhatsApp routes have no tier gate.** As the owner I want the paid add-on protected. Verified; needs decision 4.
- `api/wa/link`, `api/wa/accounts`, `api/wa/accounts/[id]`: add the gate and audit logging if missing.

**S6. Members added without consent.** As a user I want to join a collective only by accepting. Verified.
- `POST api/collectives/[id]/members` inserts `status: 'active'`. Confirm nothing calls it, then remove it (invites go through `/invite`).

**S7. Hardening.** As the owner I want the remaining audit items closed.
- `api/diary/share/resolve` uses the in-process `rateLimit`; use `globalRateLimit`.
- `api/quotes/[id]/route.js` validates `shared_with` only for collective quotes; reject it on personal ones.
- [unverified] God mode cookies are set client-side and readable by JS; no script CSP and no CSRF token. Assess, then propose.

**S10. Quotes accept any survey ID.** As a contractor I want my surveys private. Verified.
- `api/quotes/route.js` (POST) and `api/quotes/[id]/route.js` (PATCH) store `survey_id` unchecked; `api/quotes/[id]/import-survey` then copies that survey's entries.
- Accept: 403 unless the caller may read the survey (`src/lib/surveyAccess.js`); `import-survey` checks it too.

**S11. Client record visible to collective members.** As a client I want my data seen only by my contractor. Verified.
- `api/projects/[id]/route.js` (~84) returns the full `clients` row to every active member. Return it only to the client's owner, as `api/entity/data` does.

**S12. Pre-check in any collective.** `api/pre-checks/route.js` (POST) stores `collective_id` without a membership and role check. Verified.

**S13. Pre-checks survive account deletion.** `src/lib/softDeleteUser.js` does not touch `pre_checks`, which hold contact names, emails and phones. Verified. Include `pre_check_media`. Relates to L10.

## E3. Pricing copy and subscription page (P2)

Files: `A/elofizetes/**`, `src/lib/landingI18n.js`, `messages/*`, `A/superadmin/pricing`.

**P1. Desktop subscription page shows the old plans.** As a desktop user I want to buy Basic, so that I can create documents. Verified.
- `A/elofizetes/desktop/ElofizetesDesktop.jsx` (~line 290) shows Basic as free with no checkout. Mobile (`ElofizetesPageMobile.jsx` ~line 437) sells it with `NEXT_PUBLIC_CREEM_BASIC_PRODUCT_ID`.
- Accept: desktop offers Free, Basic and Premium like mobile; Basic checkout works; prices come from one place (C5).

**P2. Old limits in copy.** As a visitor I want correct plan descriptions. PG A11. Verified.
- `landingI18n.js` `freeItems` (HU/DE/EN) says 1 project, 5 quotes, 5 surveys.
- `subscription.basicFeature3`, `sablonok.pod1EmptyFreeSub`, `sablonok.addTmplUpgradeBody` still say 5 templates.
- `subscription.premiumFeature4` (1+1) and `collectives.inclusiveLockedText` (3) disagree (C3).
- `common.basicCreateLimit` and `projects.basicLimitReached` hold old text and appear unused: remove.

**P4. Retire old config.** As the owner I want no dead settings. PG A12.
- New migration removing `basic_max_templates` from `pricing_config`; drop the `basic_max_surveys/quotes/projects` keys from `A/superadmin/pricing/page.js`.

## E4. Portal links and platform bugs (P2)

**F1. Client portal links are broken.** As a contractor I want "open/copy portal link" to work. Verified.
- `/clients/[id]` does not exist; the portal is `/portal` (link format in `api/clients/[id]/send-portal/route.js`).
- Fix `A/ajanlatok/mobile/OfferDetailMobile.jsx` (~479, ~766), `A/projektek/mobile/ProjectDetailMobile.jsx` (~609, ~1369), `src/lib/emailTestData.js`.

**F2. Root `proxy.js` is not the one in use.** As a PWA user I want manifest and icons to load. Verified two files; runtime effect [unverified].
- The build uses `src/proxy.js`, whose matcher does not exclude static files; the recent PWA fixes edited the root file.
- Accept: one proxy file; `/manifest.json`, icons and `.webp` load without locale handling; `CLAUDE.md` names the right path (coordinate with E3).

**F3. Stale data after edits.** As a team member I want to see updates without a hard reload. Verified.
- `api/entity/data/route.js`: the ETag only looks at `created_at` of three tables, so edits can return 304.

**F4. Pre-Check does not prefill.** As a contractor I want the new survey or offer to start from the pre-check answers. Verified.
- `A/elozetesek/[id]/PreCheckDetailMobile.jsx` (~265) only navigates. Pass the pre-check ID; prefill client and description in the mobile create forms.
- Also store the link: new migration with a nullable, indexed `pre_check_id` on `surveys` and `quotes` (`ON DELETE SET NULL`), checked on the server. Never create a client from the contact without the user confirming.

**F5. Mobile header and dock on scroll [unverified].** As a mobile user I want the compact header and dock auto-hide to work.
- `components/mobile/pods/PageHeader.jsx` and `Dock.jsx` read `window.scrollY`, but pages appear to scroll inside `.m-scroll`. Check on a device first.

**F6. Accepted quotes often create no project (P1, suggested launch blocker).** As a contractor I want an accepted quote to become a project, so that I can start work. Verified.
- Mobile accept (`A/ajanlatok/mobile/OfferDetailMobile.jsx` ~1536) and client acceptance (`api/portal/quotes/[id]/respond` ~58) only set the status. `/api/quotes/[id]/accept` then answers 409, so no project can be created from the quote. Workaround: create a project by hand and pick the quote.
- Accept: mobile uses `/accept`; `/accept` creates the project when the quote is accepted but has no `project_id`, safe against double taps; PATCH can no longer set `accepted`; after client acceptance the contractor sees "create project" (not automatic, creation is tier-gated).
- `/accept` should also copy sections to project rooms, as `api/projects/route.js` does: share that code.
- Demo: `convertQuoteToProject` in `DemoContext.jsx` must set `project_id`.

**F7. Members lose access to a reused survey.** `src/lib/surveyAccess.js` uses `.maybeSingle()`, which fails when one personal survey feeds two or more collective quotes. Verified by reading.

**F8. Quote colour.** `DOC_COLOR.quote` in `components/mobile/pods/PodStack.jsx` is red (`#E11D48`); the owner confirmed purple (`#6D3FD1`). Check other mobile screens for the same red.

**F9. Mobile has no survey-to-quote button.** As a contractor I want to turn a survey into a quote in one tap. Verified.
- The mobile survey screens do not link to `/ajanlatok/uj`, and `OfferNewMobile.jsx` ignores `from_survey` (the desktop branch reads it). Today: new quote, "from survey", pick it again. Do S10 with it.

**F10. New project from a collective Pod is created as personal.** Verified.
- `A/projektek/mobile/ProjectNewMobile.jsx` (~59) always starts on `personal` and ignores the `?ws=` from `DashboardMobile.jsx` (~562). Also skip the workspace step in the survey and quote flows when the workspace is known; pass `ws=personal` explicitly.

**F11. Dashboard Pod shows wrong data.** Verified. `components/mobile/pods/PodStack.jsx`: "Continue where you left off" is not sorted by date (the sort returns 0, ~158); counts stop at 10 per type (~153). `DashboardMobile.jsx` (~483): an empty workspace without a snapshot shows a spinner instead of 0.

## E5. Pricing tests (P2)

**T1.** As a developer I want API tests for Free, Basic, Premium and expired trial: create each type, collective create, downgrade lock, delete of a read-only document. PG A13. Put DB tests in `tests/`; write them, run only with owner OK on a test database.

**T2.** [unverified] Update old DB tests that may expect the old limits. Pure unit tests already exist in `tests/unit/`.

---

## E6. Project pipeline in the Pods (wanted by the owner, 2026-12-25)

Show projects with their documents instead of document types. **Everything needed is in `docs/product/project-pipeline.md`:** decisions, rules and stories. Work phase by phase; stop after each for the owner to try it.

- [ ] **Interim Pod (built and committed 2026-12-25, owner to try).** Mobile Pod shows project cards with a five-step strip (Előzetes, Felmérés, Ajánlat, Projekt, Utókövetés), latest 3. Search (client, title, address, offer number, items, total) and one filter menu (`src/lib/projectSearch.js`, `PodProjects.jsx`). Survey items are not searched; items in the other workspace are not either. Groups come from existing links (`src/lib/projectGroups.js`); Phase B replaces that with `job_id`. Utókövetés is never filled yet.
- [ ] **Mobile list pages are closed** (2026-12-25): `/elozetesek`, `/felmeres`, `/ajanlatok`, `/projektek` redirect to `/dashboard` (`useMobileListRedirect`); desktop keeps them and the files stay. The bottom bar is gone; only a floating "+" remains (bottom right). The survey, quote and project mobile list files can be deleted once the owner has tried the gap fixes below.
- [ ] **Quick invoice (built and committed 2026-12-25, owner to try on a phone).** Camera button on the dashboard, up to 5 photos, `/api/invoice-ai` groups them into invoices. Then a project from any workspace (`InvoiceProjectPicker.jsx`, `src/lib/invoiceProjects.js`), delete with confirmation, "saved" confirmation linking to the project. Project page uses the same photo tray. Not tested with the real model, a real receipt, or an account with a collective. "Assign later" is deferred.
- [ ] **Mobile gaps (built 2026-12-25, not committed, owner to try):** pre-checks are cards in the Pod and fill the Előzetes step; preview, copy and resend are on the detail page; transfer and revoke are on the three detail pages (`useDocumentTransfer`); appointments of every workspace are in the week strip (`/api/appointments?all=1`). Pre-checks and appointments are hidden while impersonating. Still open: invoice photos sit in a public bucket (S9) and the dashboard camera adds more of them.
- [ ] **Project cards: "+" and rename (built 2026-12-25, not committed, owner to try).** Run `216_jobs.sql` (jobs table, `job_id`, trigger), then deploy right away. "+" opens the new-document page prefilled; cards can be renamed. 215 is applied; its `pre_check_id` columns are only read by the 216 backfill and can be dropped later. Still open: rest of J3 (close, reopen), desktop has no rename, part of F6 (accept on the offer page only sets the status).
- [ ] **Phase A: repair the links.** F6, S10, S12, F9, F10, F4, and revoke transfer on the mobile survey list.
- [ ] **Phase B: data.** J1 table and grouping, J2 automatic groups, J3 rename/close (move deferred), J4 rest of the app. `advisor` reviews the migration.
- [ ] **Phase C: the Pod on mobile.** J5 last 3 projects, J6 documents in a project, J7 search, J8 creating.
- [ ] **Phase D: one list (optional for launch).** J9 combined list, J10 redirects and Dock, J11 desktop.

## E7. Landing page

Concept, decisions and feedback: `docs/product/landing-page.md`.

- [ ] **G1. Correct the current page (before launch).** Beyond P2: add Basic; make the cookie text match Google Tag Manager use, with consent if it is on; replace the old title and description in `src/app/layout.js`; remove the empty heading above the steps (all languages).
- [ ] **G2. Next prototype.** Phone frame with bottom bar and swipe hint, plan errors fixed, new headline (owner decides). File: `design/landing/index.html`.
- [ ] **G3. Hungarian copy** read by a native speaker, then DE and EN.
- [ ] **G4. Build it** in `src/app/page.js`. Advertise the pipeline only after E6 phase C.
- [ ] **G5. Look inside Innonest** on a phone-sized screen with a trial account and made-up data: taps to send a quote, onboarding, linked documents.

---

## Desktop parity: features in mobile that desktop lacks

Mobile is the reference. Where it contradicts `PRICING.md`, `PRICING.md` wins. Never edit mobile components for these.

### B1. Surveys

Desktop detail: `A/felmeres/[id]/desktop/SurveyDetailDesktop.jsx`. Mobile: `A/felmeres/mobile/SurveyDetailMobile.jsx` (SD), `ItemsMobile.jsx` (IM).

- [ ] **B1.1 Status actions.** Close, reopen, deactivate, restore with confirmations and status badge. Ref: SD `handleStatusChange` 1152 (PATCH `/api/surveys/[id]` with `status` + `done_at` / `reopened_at`), `handleArchive` 1167 (`archived_at`). Show "added after reopening" on newer sections (SD ~1585).
- [ ] **B1.2 Property info.** Plot, garden, phases, fuse, voltage, heating, other; AI dictation fill. Ref: SD `PropInfoSheet` 757, `POST /api/surveys/[id]/fill-property` (795), `handlePropSave` 1287. Check `A/felmeres/[id]/components/PropertyInfoSection.jsx` for reuse.
- [ ] **B1.3 AI item generation per room.** Text or dictation, labour only / labour + materials, progress, retry. Ref: SD `handleRoomTranscript` 1197, IM `handleGenerateDirect` 1026 and `handleTranscript` 1040; `POST /api/surveys/[id]/entries/[entryId]/fill-entry`. `components/TételekSection.jsx` already implements much of this; `components/AudioRecorder.jsx` is the recorder (imported by desktop detail but not rendered).
- [ ] **B1.4 Review AI suggestions.** Accept / reject, one or all. Ref: IM `PendingItemRow` 221, handlers 1080-1102.
- [ ] **B1.5 Product search and linking on items.** Ref: IM `ProductSubCard` 106, `GET /api/sablonok/product-search?q=` (356, 612).
- [ ] **B1.6 Cost estimate** (materials, labour, total). Ref: SD, strings "Cost estimate", "Est. total".
- [ ] **B1.7 Voice transcripts list.** Ref: SD, strings "Transcripts", "Recording {n}".
- [ ] **B1.8 AI survey creation from voice/text.** Replace the disabled "coming soon" cards in `A/felmeres/uj/NewSurveyDesktop.jsx` (two copies, ~line 325 and ~540). Ref: `NewSurveyMobile.jsx` `handleSubmitAI` 188, `handleGenerate` 246, `POST /api/surveys/[id]/generate-from-voice`, `/api/transcribe`.
- [ ] **B1.9 List: status filters, sorting, revoke transfer.** Target `A/felmeres/SurveyListDesktop.jsx`. Ref `SurveyListMobile.jsx` (sort ~317, filters ~328, revoke in `ActionSheet` 111). Keep the existing "no client" and "has quote" filters.

### B2. Offers

Desktop detail: `A/ajanlatok/[id]/desktop/OfferDetailDesktop.jsx`. Mobile: `A/ajanlatok/mobile/OfferDetailMobile.jsx` (OD), `OfferItemsMobile.jsx` (OI), `TemplatePicker.jsx`.

- [ ] **B2.1 AI items per section.** Dictate or type, labour only / + materials, append or replace. Ref: OD `handleDictateGenerate` 373, OI `handleGenerateFromText` 639; `POST /api/quotes/[id]/sections/[sectionId]/generate-entries`. Gate `ai_prompts`.
- [ ] **B2.2 Apply template to a section.** Ref: `TemplatePicker.jsx` 165-240; `GET /api/sablonok`, `POST /api/quotes/[id]/sections/[sectionId]/apply-template`. Gate `templates_manual`.
- [ ] **B2.3 Product search and linked product on items.** Ref: OI `ProductSubCard` 73, search 198/476.
- [ ] **B2.4 Client portal card.** Show whether the offer is visible in the client portal, copy link, open. Ref: OD `handleCopyLink` 473 and the card near 750.
- [ ] **B2.5 New offer: duplicate an existing quote.** Target `A/ajanlatok/uj/page.js` (desktop branch). Ref `OfferNewMobile.jsx` `handleCreate` 306-340 and `SectionPicker` 85.
- [ ] **B2.6 New offer: AI-generated quote.** Ref `OfferNewMobile.jsx` `handleAiCreate` 267, `POST /api/quotes/ai-generate`.
- [ ] **B2.7 List: sorting, duplicate, preview/PDF, revoke transfer.** Target `A/ajanlatok/OfferListDesktop.jsx`. Ref `OfferListMobile.jsx` handlers 282-296.

### B3. Templates

Desktop: `A/sablonok/desktop/SablonokDesktop.jsx`. Mobile: `A/sablonok/mobile/SablonokMobile.jsx` (SM). Do A5 and A6 first.

- [ ] **B3.1 AI template generator.** Ref: SM `handleAnalyze` 1313, `handleGenerate` 1335, `handleUseResult` 1355; `POST /api/sablonok/ai-generate`.
- [ ] **B3.2 Quote Gallery.** Upload past quotes (PDF, DOCX, JPG, PNG, WebP, 10 MB, up to 20) and generate templates. Ref: SM `QuoteGallerySheet` 1961, `GenerateProgressSheet` 2213; `/api/uploaded-quotes`, `/api/uploaded-quotes/generate-templates`.
- [ ] **B3.3 Suggestions.** Review, save or delete AI suggestions (`source = 'ai_generated'`). Ref: SM `SuggestionCard` 350.
- [ ] **B3.4 Six-section structure and work type** in the template editor. Ref: SM `TemplateFormSheet` 845. Without this, desktop edits may drop the section assignment of entries: check that saving on desktop keeps `section`, `section_names` and product links (the desktop payload is built near line 553).
- [ ] **B3.5 "Start from default" when creating.** Ref: SM `handleDuplicate` 968, 2520-2570.
- [ ] **B3.6 Product search on template entries.** Ref: SM `EntrySheet` 433, search 641-715.

### B4. Projects

Desktop detail: `A/projektek/[id]/ProjectDetailClient.jsx` (everything after the mobile early return at line 478). Mobile: `A/projektek/mobile/ProjectDetailMobile.jsx` (PD).

- [ ] **B4.1 Approve contributor invoices,** including the pending-approval state. Ref: PD `handleApproveInvoice` 889, `POST /api/invoices/[id]/approve`, UI ~1637 and ~2300. Owner/admin only.
- [ ] **B4.2 Paid / unpaid toggle.** Ref: PD `handleToggleInvStatus` 902 (PATCH `invoice_status`), permission rule ~2207.
- [ ] **B4.3 Send an expense invoice to the client** with preview and custom message. Ref: PD `handleSendInvoice` 916, `POST /api/invoices/[id]/send`.
  - Desktop target for B4.1-B4.3: `components/InvoiceDetailDrawer.jsx` and the expense table.
- [ ] **B4.4 List: paused / closed / expired filters, sorting, transfer to collective and retract.** Target `A/projektek/desktop/ProjectsListDesktop.jsx`. Ref `ProjectsListMobile.jsx` 188-312. Reuse `components/TransferToCollectiveModal.jsx`.

### B5. Clients

- [ ] **B5.1 Send the portal link by email.** Target `A/ugyfelek/desktop/ClientsDesktop.jsx`. Ref `ClientDetailMobile.jsx` `SendPortalSheet` 25-95, `POST /api/clients/[id]/send-portal`.

### B6. Dashboard and shell

- [ ] **B6.1 Notifications.** The bell at `A/dashboard/desktop/DashboardDesktop.jsx` ~306 has no click handler. Add list, mark one, mark all. Ref `DashboardMobile.jsx` 354-375 (`/api/notifications`).
- [ ] **B6.2 Quick actions:** new Pre-Check (after B7), diary entry with project picker, snap invoice with project picker, new client. Ref `DashboardMobile.jsx` `handleSnapInvoice` 556, `handleDiaryTap` 557; `components/mobile/QuickCostSheet.jsx`, `QuickDiarySheet.jsx` (desktop project detail already uses both).
- [ ] **B6.3 "Continue where you left off".** Ref `DashboardMobile.jsx` `ContinueCard` 30.
- [ ] **B6.4 Voice assistant (Jarvis).** Ref `components/mobile/JarvisSheet.jsx`, gate `ai_prompts`, `/api/transcribe` + `/api/jarvis/classify`. Desktop needs its own modal wrapper.

### B7. Client Pre-Check (whole feature, Premium only)

- [ ] **B7.1 Create flow:** contact, voice/text description, AI questions (edit, delete), save, send by email, copy link / SMS text. Ref `NewSurveyMobile.jsx` 277-390; `/api/pre-checks`, `/generate-questions`, `/send-email`.
- [ ] **B7.2 List and detail pages.** Replace the "coming soon" placeholders in `A/elozetesek/page.js` and `A/elozetesek/[id]/page.js`. Ref `ElozetesekMobile.jsx`, `[id]/PreCheckDetailMobile.jsx`.
- [ ] **B7.3 Navigation entry** in `components/desktop/DesktopSidebar.jsx`.

### B8. Website

- [ ] **B8.1 Change the public link (slug)** in settings with availability check. Target `A/weboldalam/desktop/WebsiteDesktop.jsx`; state and `checkSettingsSlug` / save already exist in `A/weboldalam/page.js:48-145`, so check whether they only need passing down.

No gaps found: calendar, subscription, profile, collectives. Desktop-only today (leave as is): client messages tab, document chat, client comments on offers, website QR code.

- [ ] **R1 (bug).** `components/PortalShareSection.jsx` is imported nowhere, so desktop users cannot share labour entries and photos with the client.

---

## Ideas and later (NOT agreed, do not implement)

Each needs an owner yes and its own story.
- AI feedback on a finished project; "remember this device" login; client problem reports after completion; client comments on invoices; pay link; realtime notifications (`possible-features.md`).
- Publish a survey to the client portal; CSV import and price-change recalculation for catalogue items.
- Email the contractor when the public website contact form is used (today it only stores a lead).
- Payment due-date reminders (no cron reads them).
- In-app UI to link WhatsApp (API exists).
- Digital signature on quotes (planned by the owner; online acceptance in the portal exists). Own invoicing (later; today users save the PDF with the project).
- Offline use on site; logo, email and website on the offer PDF.
- Mobile dashboard stat cards and latest activity (planned earlier, never built).
- [unverified] Translate legal pages and Hungarian API error messages.
- [unverified] Old notes: superadmin impersonation may overwrite the superadmin's `display_name`; superadmin language toggle may be missing from the new shells. Verify before filing as bugs.
