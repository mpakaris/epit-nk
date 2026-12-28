# Open tasks

The single list of open work. Target: **launch in 1-2 weeks** (set 2026-12-25). Based on reading the code; nothing was tested against the live database, Creem or a browser.

`A/` = `src/app/[locale]/`. Tick a box when done. Pricing rules: `PRICING.md`.

## AI calls and cost (2026-12-28, `docs/architecture/ai-calls.md`)

- [ ] **Owner:** template generation from uploads is once only on Basic (`profiles.ai_templates_generated`); Premium and trial can run it again and again. Once only for them too? (`PRICING.md` open point 7)
- [ ] Look at the new small model (`gpt-6-luna`) on real photos: a crumpled receipt, a handwritten offer, a floor plan (the floor plan reader was not run live).
- [ ] Superadmin knowledge-base search, material-list test and product indexing now record their calls; not run live.
- [ ] WhatsApp assistant (unused) still calls retired models directly: delete it, or move it to `aiService`.

## Found in the team tests (2026-12-28)
- [ ] Moved pre-checks are visible to the team owner only (every `/api/pre-checks` route filters on `owner_id`).
- [ ] Transfer attempt limits are per document, not per project card; two requests sent at the same instant can both be stored.
- [ ] Database audit at the end (one big update): drop unused tables, clean up unnecessary migrations.
- [ ] New host: schedule the daily crons from `vercel.json`; the 12-month purge of addresses and audit logs depends on it.
- [ ] Document transfer requests send no email: the team owner only sees them in the app.

## Before launch (audit 2026-12-26)

- [ ] **Landing page reviews are made up** (labelled "Sample"). Replace with real ones or drop `reviews` from `components/landing/markup/index.js` before the page goes live.
- [ ] Landing page: confirm the collective price per seat (the page shows 5 €, from `lib/prices.js`; 3,90 € was once mentioned).
- [ ] Landing page: a Hungarian speaker should read the Hungarian text (`src/lib/landing/hu.js`).
- [ ] **The GitHub repository is public.** History was rewritten and force-pushed 2026-12-26, so no branch holds the database backup. GitHub still serves it by old commit id: ask GitHub Support to remove cached views and unreferenced commits, or make the repository private. Delete `~/epitek-db-backups/repo-before-rewrite-2026-12-26.bundle` once nothing is missing. Other clones must be cloned again.
- [x] 213 applied 2026-12-26. Test mode, emulated phone, app API called directly (buttons and in-app checkout frame not tapped): buy Basic, second purchase refused (409), upgrade to Premium, cancel, resume: all passed, subscription row correct at each step. Still open: failed payment, expiry, collective add-on, webhook delivery, one real purchase.
- [ ] Confirm 212, 214, 221 and 224 are applied (not checkable from the API). 211, 215-220, 222 and 223 are live.
- [ ] 223 is applied but `main` has no private invoice file route: deploy this branch, or invoice files are broken on the live site.
- [ ] Set `ADMIN_EMAIL` in Vercel; failure alerts (`lib/alertOwner.js`) send only in production. Trigger one to prove delivery. A cron that never runs is not detected.
- [ ] Creem webhook writes that fail but still answer 200 (no retry, no alert): `updateCollectiveStatus`, add-on tier change, payment-failed grace date, inclusive collective create/unfreeze.
- [ ] By hand: signup, invitation, emails, one real purchase, a backup restore, a real phone.
- [x] In-app checkout hanging after payment: fixed 2026-12-26. Tapped through in test mode on localhost with no webhook: Basic (phone), Premium (desktop), collective add-on S (phone), and closing without paying (phone). Failure paths tried on the phone screen: declined, insufficient funds, wrong CVC, expired card, retry after decline, X tapped during processing, reload during processing, server unreachable, checkout not created. Still to try: a real phone with 3-D Secure or a banking app, and a real Google Pay payment.
- [ ] Creem's form says "you allow OkosSzaki.hu to save this card and charge it later for top-ups". There are no top-ups: check the setting in the Creem dashboard.
- [ ] Apple Pay: built 2026-12-26 as a link to Creem's page in a new tab (Apple devices only). Owner to try on an iPhone: does the button appear, does Creem's page offer Apple Pay, does the app update on return.
- [ ] Other screens still show Hungarian-only server error messages in German and English (fixed on `/elofizetes` only).
- [ ] Creem renewals (`subscription.paid`) can unfreeze a collective whose owner no longer has Premium (webhook, found 2026-12-26).
- [ ] **Owner, before deploy:** turn on "Confirm email" in Supabase if it is off. The billing portal finds a customer by the sign-in address, and so does trust in `email_confirmed_at`.
- [ ] The Creem webhook also resolves a user by `profiles.email` and stores the customer ID (`webhooks/creem/route.js`): same weakness while addresses are unconfirmed.
- [ ] `/elofizetes` shows Premium "Active" when no subscription is running, and shows only one of several parallel ones. Proposed states: Active, Canceled, Inactive.
- [x] Basic can be cancelled and resumed in the app, desktop and phone (2026-12-28). Not deployed.
- [ ] After one release, remove `/checkout-popup-success`, `/api/checkout/activate` and the `?upgraded=1` handlers on both `/elofizetes` screens.


## End-to-end run (2026-12-27, `docs/testing/results/2026-12-27.md`)

- [x] Signup mail: own SMTP sender set 2026-12-27 (arrives from noreply@okosszaki.hu).
- [x] **P0. The signup trigger failed on every signup.** Fixed: migration 230, applied to the live database 2026-12-27 and checked with a fresh signup.
- [ ] Do not use superadmin `repair-auth-user` until fixed: the trigger would give an existing profile a second included collective.
- [ ] Trigger (follow-up migration, ask advisor): set `collectives.owner_id`, skip if the user already owns an included collective, backfill.
- [ ] Trigger-made collectives have no example documents and are always named "... Csapata".
- [ ] `invitations/[token]/register` does not check its write errors.
- [ ] Profile fallback: read `display_name` and consent, respect `trial_emails`.
- [x] P0. Password reset returned 503 (old Brevo check). Now Resend, translated, sent only to the stored address, no operator copy. Not deployed yet.
- [x] Email lookups with `ilike` treated `_`/`%` as wildcards (reset, portal, invitations, client duplicate check); escaped with `lib/likeEscape.js`.
- [ ] Password reset: confirm route has no rate limit, its token use is not atomic, and its errors are Hungarian only.
- [ ] After launch (Hungarian users only at launch): the language chosen at signup is lost; the profile keeps `hu` and overrides the `NEXT_LOCALE` cookie.
- [x] Desktop Enquiries page: the upgrade dialog was squeezed into the header. Not deployed.
- [x] Login and signup errors are translated (`lib/authErrors.js`); the confirm screen no longer mentions an invitation and tells existing users to log in. Not deployed.
- [x] Signup confirmation mail: Hungarian template set in the Supabase dashboard (checked 2026-12-28).
- [x] Phone create buttons showed the "read-only document" text instead of the upgrade prompt (`mobile/CreateGate.jsx`). Not deployed.
- [x] Desktop hid the invite button on a suspended team; it now stays and prompts. Not deployed.
- [ ] **Before launch:** check the live Creem webhook address. Test mode: the "Localhost" one was disabled; enabled 2026-12-28, cancel and resume events arrived. Renewals, failed payments and expiry are still untested.
- [ ] The webhook ignores `subscription.scheduled_cancel`, so a cancel made in Creem's portal does not reach our database (the subscription screen reads Creem live, other checks do not).
- [x] A team is marked cancelled with the plan only when Creem confirms it; otherwise the user is warned and the owner alerted (2026-12-28, not deployed).
- [ ] A `paused` team is skipped by that cascade.
- [ ] `api/collectives/[id]/cancel` has no caller and never updates the row; candidate for deletion.
- [ ] Any Creem 400 whose text contains "canceled" sets our row to canceled, which would hide the resume button.
- [x] The included team showed a "cancel subscription" button (it has no subscription of its own). Not deployed.
- [ ] Desktop shows the phone bottom sheet after a purchase (`SubscriptionSuccessSheet`), and "Aktív előfizetések" is headed twice.
- [x] Clients could be saved with an invalid email (phone) or an empty name (edit); the API refuses both now. Not deployed.
- [x] Quotes, surveys and projects could be renamed to nothing, a negative tax was accepted and a missing or huge amount showed a raw database error. Fixed 2026-12-28, not deployed.
- [x] Client's portal questions were not shown on the phone; the box heading was invisible on desktop; the PDF had no sender name without first/last name; code lifetime text said 10 minutes (is 15). Fixed 2026-12-28, not deployed.
- [x] Lines still at 0 Ft are left out of the quote mail, PDF and client portal (owner's decision, 2026-12-28). Not deployed.
- [ ] The portal writes amounts as "8100 Ft" beside "30 000 Ft" (Hungarian rule: four digits are not grouped), looks uneven.
- [x] Rate limits trusted a header any visitor can fake, so portal login codes could be guessed without limit; codes were also BCC'd to the owner and logged. Fixed 2026-12-28, **not deployed: deploy this first.**
- [ ] The portal sends a login code to any address, client or not, so it can be used to mail strangers. Send only when a client record exists.
- [ ] Portal logout only clears the cookie; a copied token keeps working for up to 48 hours.
- [ ] Vercel has no `NEXT_PUBLIC_APP_URL` for Production, so several mail links would be broken: add `https://www.okosszaki.hu` and redeploy `main` once the team is unpaused, then check the portal login and Creem webhook.
- [ ] Small things seen on screen (2026-12-28): the phone's send sheet lacks the "incomplete business details" warning the desktop one shows; a typed "9,5" turns into "9.5" inside the phone's quantity box; the desktop survey's media/drawing row sits between the table header and the items.
- [ ] `projektek/[id]/page.js` does not filter `deleted_at` and trusts `active_collective_id` without checking active membership (use `lib/projectAccess.js`).
- [x] `api/audit/events` and `api/audit` accepted forged entries. Fixed 2026-12-28: identity from the session, fixed action list, rate limits.
- [ ] Check the hosting logs for past `/naplo/` requests (the pages were open); decide on GDPR follow-up.
- [ ] A collective contributor can still change lines of a sent quote on the phone (only the owner can put it back to draft). Check with the collective tests.
- [ ] **Owner to decide:** no screen adds labour hours to a project, on desktop or phone (`createLabourEntry` is unused; only the WhatsApp assistant writes them). The project screens still show "Munkaóra" and "Munkadíj".
- [ ] A payment request mail sends no copy to the contractor; the expense and quote mails do.
- [ ] **Owner to decide:** a project made from a quote takes the net total as its target (47 500 Ft) and compares it with spending entered gross, while the same screen shows the quote at 60 325 Ft. Creating the project also marks a never-sent draft quote as accepted.
- [ ] **Owner to decide:** collective contributors can read billing items (`GET /api/payment-plan` uses `canView`, and the project page passes them to any viewer), though the screen says only the owner manages them.
- [ ] Phone sketch toolbar: the colour dots are 30 px (touch targets should be 44 px).
- [ ] Nothing tells the contractor a new review has arrived; it only shows in the client's after-job window.
- [ ] A room's area goes stale if only one side is changed through the API (the screens always send both).
- [ ] Starter documents are Hungarian in every language.

## Superadmin rebuild (2026-12-26)

Owner decisions: view-only; English only; every screen works on mobile; show mockups before building screens.

- [x] 1. "View as user" replaces god mode. Unit tests and proxy checked; **not tried with a real superadmin login**.
Owner (2026-12-26): the superadmin is only an administrator, never a contractor. The console is a separate app (`src/app/superadmin`, outside `[locale]`): own layout, navigation, data and APIs, nothing from the product shell or `AppContext`. Product pages redirect a superadmin there; the only way into the product is "view as user".

- [x] 2. Separate console built: Today, Users (diagnose, repair, plan, team, delete), Money, More (old tools moved). Unit tests and screens with invented data checked; **not tried with a real superadmin login**.
- [ ] Moved tool pages (pricing, AI rates, LLM usage, images, websites) keep their old layout; lint reports setState-in-effect in five; `pricing-db/page.js` is over 500 lines.
- [ ] Account deletion now refuses when Creem will not cancel; the cancel call is **not tried against Creem test mode**.
- [ ] `softDeleteUser` still ignores errors on most table deletes (profile and sign-in block are checked). `image-library` uses the browser `confirm()` with Hungarian text.
- [ ] No direct messages from the console: one-way notification and email only.
- [ ] 3. Trustworthy data (migration): unlogged AI calls (`documentExtract`, `pricing/embed`, `agentTools`, `knowledge-base/search`, `pricing/bom-poc`; `sablonok/ai-generate` logs no user; `aiService.logUsage` is not awaited); AI totals on the old tool pages stop at the row limit; `logError` has one caller.
- [ ] 4. Remove the superadmin branches and bypasses from the product (API routes, nav links, `isSuperAdmin`), including the R18 exemption.
- [ ] Owner: mention support access in the privacy policy (`/adatkezeles`).

## Desktop dashboard rebuild (2026-12-26)

- [ ] Click through logged in: pod counts per workspace, switching, contributor, frozen and not-activated teams, card menu, "New" menu, Transfer and Revoke on the offer and project pages, the home logo over each page header, a window under 1200 px. Only the demo dashboard was looked at.
- [ ] New pre-check / survey / offer / project dialogs: create one of each logged in (copy, AI, from survey, contributor, plan limit, pre-check send). Only opened in the demo.
- [ ] Demo: some dashboard tiles (Templates, seen) open a page outside the demo.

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
| Next, before the UI launch work (timing to confirm) | E6 device testing |
| After launch (recommended) | Desktop parity (B1-B8), ideas |

Recommendation, not yet agreed: desktop parity is too large for 1-2 weeks, so launch mobile-first. Desktop checkout for Basic (P1) is still needed for launch.

## Launch checks (requested by the owner)

- [ ] **L1. Supabase security check (live database).** RLS and policies on every table, grants for `anon`/`authenticated`, functions callable by clients, storage buckets and their policies, auth settings (email confirmation, redirect URLs, password rules), service key only on the server. Compare live state with `supabase/migrations/`. Overlaps S8, S9. Checked 2026-12-25: `anon`/`authenticated` have no table grants; 15 tables still have no RLS (appointments, catalogue_items, client_collective_shares, demo_events, password_reset_tokens, quote_client_comments, subbie_project_assignments, survey_entry_items, transfer_requests, and the `wa_` tables).
- [ ] **L2. AI prompt security.** Users must not be able to reprogram the AI. Check every route that puts user text, uploaded files, transcripts, client Pre-Check answers or WhatsApp messages into a model call: instructions kept separate from user data, output validated against a schema, no AI output that triggers actions or writes without checks, no other user's data in the context. Test with injection attempts, including text hidden in uploaded PDFs.
  - **Built 2026-12-26, committed, not tried with a real model.** `lib/promptGuard.js`, applied in `openaiChat`: fenced and cleaned user text, known phrases refused, a screening call, guard rule and reminder, leak check, audit log `ai.prompt_blocked`. To try: normal dictation in HU/DE/EN is not refused; an injection is; a PDF with hidden text. Limits: images and scans cannot be screened before the model reads them; the screening call lets text through if it fails; it reads the first 12,000 characters; WhatsApp is not covered (not in use).
- [ ] **L3. Input length limits.** No user can store or send unlimited text. Every text field, textarea and prompt field gets a limit in the UI (`maxLength`), in the API (400 when exceeded) and in the database (`CHECK` constraint; check existing rows first). Also cap request body size, array lengths (rooms, items) and audio/file size. Today: 11 `maxLength` uses, no length constraints in migrations.
  - **Built 2026-12-26, committed.** Run `224_text_length_limits.sql` (a trigger on new and changed values; tried on a local Postgres, not on Supabase). Dictation stops at 90 seconds (server refuses files over 3 MB); try it on a phone, including Jarvis. The platform caps request bodies (confirm on Vercel). Every input and text area has a `maxLength` (`lib/textLimits.js`, a test fails on a new field without one), and lists in a request are capped (`lib/listLimits.js`). Not limited: the total number of rooms or items per document.
- [ ] **L4. Checkout process.** In Creem test mode, mobile and desktop: buy Basic, buy Premium, buy a collective, upgrade, downgrade, cancel, resume, failed payment, expiry. Check tier and collective status after each. Then one real purchase with live keys. Includes D6, S3, S4.
- [ ] **L5. Pricing gates, UI and API.** For every gate in `src/lib/featureGates.js` and each of Free, Basic, expired trial, Premium: the UI blocks with an upgrade prompt and the API returns 403 when called directly. Known gaps: `website`, `client_portal` and `calendar` are not enforced in the API.
  - **2026-12-26, committed, not tried:** client portal and calendar enforced (Basic and up, owner's decision); the website is free (owner's decision); photo limits now apply. Still to do: the walk-through per tier.
- [ ] **L6. Scheduled jobs.** Header check fixed 2026-12-25 (`lib/cronAuth.js`). Before deploying, check pending transfers older than 7 days (the first run locks those documents); after deploying, verify both crons in the logs.

- [ ] **L16. Error handling (owner: never break, always end gracefully).** App-wide concept built 2026-12-26 (`docs/design/feedback.md`): standard dialogs, request wrapper, crash pages, startup error screen. Not clicked through logged in. Still open: portal, pro, pre-check, invitation and rating pages; failed loads shown as empty lists; checkout shows "error" instead of "pending" when the connection drops after payment.
- [ ] **L15. Collective test (owner, later).** Assumed to work until then; fix what it turns up. Cover: create a collective, invite, accept and decline (with the emails), shared documents, invoice upload as contributor (migration 222), block, remove, leave, rename, delete, add-on checkout.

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
  - Advisor notes: one prompt = one job description returning a list; preparation calls are free; invoice reading, floor plan, template AI and Pre-Check stay Premium; one-time template generation stays separate; refund failed runs; count atomically (new migration, separate Basic and Premium counters); limit audio size and length on the server; `getRateFromMap` uses a wrong fallback rate and the main models have no price, so fix that before any cost cap; popup and "n of 3 left" built separately for mobile and desktop.
  - To decide: cost ceiling per Premium user per month (suggestion: USD 6); AI on collective documents Premium only (suggested yes).

## Owner decisions

1. `backup_before_refactor_2026-10-15T20-04-46-777Z.json` (database backup with client records) is tracked in git. Remove only, or also rewrite history (force push, all clones re-cloned)? The same question applies to client names in `docs/Quotes/` filenames.
2. PG Part C, C1-C6: templates on Free; Free/Basic as invited contributors; inclusive collective size (2 or 3); other limits (sections, photos, AI); current prices; repeat template generation on Premium.
4. WhatsApp is not in use (owner, 2026-12-26): no work on it for now.
6. Password reset and account deletion are now superadmin only. Should collective admins get them back (with strict limits)?

7. Start the acceptance fix (F6) and the access fixes (S10-S13) now? Suggested: before launch.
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

**S8. Cross-tenant deletes by a privileged account.** `api/payment-plan/[id]/files/[fileId]`, `api/diary/photos/[id]`, `api/surveys/[id]/drawings/[drawingId]`: require ownership or collective role (R3). **Done 2026-12-25, not tried:** each route checks project or document ownership; the open payment-plan list is closed too.

**S9. Public storage bucket.** `invoices` (migration 005): verify live, make private, keep the client upload in `context/actions/invoiceActions.js` working.
- **Built 2026-12-26, committed, not tried:** files are served by `/api/invoices/[id]/file` with an access check. Deploy, try image, PDF, download and invoice email, then run `223` (read its check query first).
- Open: invoices sent by WhatsApp are stored in R2 and stay public by link.

**S2. Default password.** As a user I want resets to use a random password, so that nobody can guess it. Verified.
- The server default is gone; `context/actions/entityUserActions.js` and the user creation forms still prefill a fixed password. Generate one per reset or user; show it once.
- **Done 2026-12-26, committed, not tried.** Open: reset accounts that may still have the old default (it is in git history).

**S3. Add-on checkout can target another collective.** As a collective owner I want only my payments to change my collective. Verified.
- `api/checkout/route.js` passes `collectiveId` from the body into Creem metadata unchecked; `api/webhooks/creem/route.js` then updates that collective.
- Accept: checkout returns 403 unless the caller owns the collective; the webhook checks ownership too.
- **Done 2026-12-26, committed, not tried** (`lib/collectiveBilling.js`). `POST /api/collectives` also took a subscription ID and tier from the body; removed.
- Before deploying, check that no planted IDs are stored: collectives whose `creem_subscription_id` belongs to a `subscriptions` row of a non-owner, or appears on two collectives.
- Open: [unverified] whether Creem product links accept metadata from the URL (a buyer could forge it); checkout still allows paying again for an already active collective.

**S4. Subscription status of any ID.** As a subscriber I want my billing data private. Verified (PG "After wave 2").
- `api/subscriptions/status/route.js`: require ownership with `src/lib/subscriptionOwnership.js`, as cancel/resume/upgrade do.
- **Done 2026-12-26, committed, not tried.** While impersonating, the superadmin now sees database values only, without live Creem details.

**S5. WhatsApp routes have no tier gate.** As the owner I want the paid add-on protected. Verified; needs decision 4.
- `api/wa/link`, `api/wa/accounts`, `api/wa/accounts/[id]`: add the gate and audit logging if missing.

**S6. Members added without consent.** As a user I want to join a collective only by accepting. Verified.
- `POST api/collectives/[id]/members` inserts `status: 'active'`. Confirm nothing calls it, then remove it (invites go through `/invite`).
- **Done 2026-12-26, committed:** route removed.

**S7. Hardening.** As the owner I want the remaining audit items closed.
- `api/quotes/[id]/route.js` validates `shared_with` only for collective quotes; reject it on personal ones.
- [unverified] God mode cookies are set client-side and readable by JS; no script CSP and no CSRF token. Assess, then propose.
- **Done 2026-12-26, committed, not tried:** diary share limit (page and API), `shared_with` on all four survey and quote writers.
- God mode assessment: no change now; a report-only CSP is worth adding later.

**S10. Quotes accept any survey ID.** As a contractor I want my surveys private. Verified. **Done 2026-12-25, committed 2026-12-26, not tried.**
- `api/quotes/route.js` (POST) and `api/quotes/[id]/route.js` (PATCH) store `survey_id` unchecked; `api/quotes/[id]/import-survey` then copies that survey's entries.
- Accept: 403 unless the caller may read the survey (`src/lib/surveyAccess.js`); `import-survey` checks it too.

**S11. Client record visible to collective members.** As a client I want my data seen only by my contractor. Verified.
- `api/projects/[id]/route.js` (~84) returns the full `clients` row to every active member. Return it only to the client's owner, as `api/entity/data` does. **Done 2026-12-25, committed 2026-12-26, not tried:** other members get name and email (owner's decision).

**S12. Pre-check in any collective.** `api/pre-checks/route.js` (POST) stores `collective_id` without a membership and role check. Verified. **Done 2026-12-25, committed 2026-12-26, not tried.**

**S14. Stored XSS through drawings (P1, suggested launch blocker).** `svg_data` is stored unsanitised (survey and quote drawing routes) and rendered with `dangerouslySetInnerHTML`. Found by reading. **Fixed 2026-12-26, committed 2026-12-26, not tried:** drawings render as images (`components/SvgImage.jsx`). Open and re-save one drawing on a phone and desktop.

**S15. Database RLS and invoice bucket (P1).** **`221` and `222` applied 2026-12-26** (reported by the owner; not verified). Still to try: signup, login, a survey and a quote, and image and PDF uploads as a user, a contributor and an impersonating superadmin.
- Still open afterwards (S9): the bucket is public, so anyone with a file's URL can open it; this needs signed URLs. `uploadInvoiceImage` shows a raw storage error for a rejected size or type.

**S13. Pre-checks survive account deletion.** `src/lib/softDeleteUser.js` does not touch `pre_checks`, which hold contact names, emails and phones. Verified. Include `pre_check_media`. Relates to L10. **Done 2026-12-25 for personal pre-checks, committed 2026-12-26, not tried;** collective ones stay with the collective.


## E3. Pricing copy and subscription page (P2)

Files: `A/elofizetes/**`, `src/lib/landingI18n.js`, `messages/*`, `A/superadmin/pricing`.

**P1. Desktop subscription page shows the old plans.** As a desktop user I want to buy Basic, so that I can create documents. Verified.
- `A/elofizetes/desktop/ElofizetesDesktop.jsx` (~line 290) shows Basic as free with no checkout. Mobile (`ElofizetesPageMobile.jsx` ~line 437) sells it with `NEXT_PUBLIC_CREEM_BASIC_PRODUCT_ID`.
- Accept: desktop offers Free, Basic and Premium like mobile; Basic checkout works; prices come from one place (C5).

- **Done 2026-12-26, not committed or tried:** desktop sells Basic. Neither screen offers a second personal plan to a paying user (collective subscriptions are unaffected).

**P5. Basic to Premium (P1).** **Built 2026-12-26, not committed or tried against Creem:** `api/subscriptions/upgrade-personal` changes the running subscription; `/api/checkout` refuses a second personal plan. To try in test mode: upgrade, failed card, a Basic set to cancel. Check for users with two live personal subscriptions (the test account has several). Test products are priced in EUR while the pages show forints: confirm the live products.

**P7. Prices (owner to confirm).** `src/lib/prices.js` holds the EUR prices from the Creem test products; check them against the live products. Later: fetch the daily ECB rate for the HUF guide (cached, fixed rate as fallback).

**P6. Checkout closes after 90 seconds**, also while the user is still paying (both screens). A retry could pay twice. **Fixed 2026-12-26, committed, not tried against Creem.**

**P2. Old limits in copy.** As a visitor I want correct plan descriptions. PG A11. Verified. **Fixed 2026-12-26, committed.**
- `landingI18n.js` `freeItems` (HU/DE/EN) says 1 project, 5 quotes, 5 surveys.
- `subscription.premiumFeature4` (1+1) and `collectives.inclusiveLockedText` (3) disagree (C3).
- `common.basicCreateLimit` and `projects.basicLimitReached` hold old text and appear unused: remove.

**P4. Retire old config.** As the owner I want no dead settings. PG A12.
- New migration removing `basic_max_templates` from `pricing_config`; drop the `basic_max_surveys/quotes/projects` keys from `A/superadmin/pricing/page.js`.

## AI work generation: short, labour-only (owner, 2026-12-26)

Done: labour only, one job per line, 6-8 lines per room, own templates and their prices first, survey prices hidden.

- [ ] Replay 8-10 jobs from `docs/Quotes/`; count lines deleted and added, and the difference in total.
- [ ] Packages with one rough price per unit (m², piece, lump sum). Needs a migration.
- [ ] 25-30 short default packages, checked by a tradesperson, replacing the 50 detailed ones.
- [x] Apply migration 226 too (237 rates for the whole house, many estimated).
- [x] Apply migration 225 (58 more labour rates), then have a tradesperson check the list: net or gross, overlapping old rows ("Bontás munkadíj", "Ajtó beépítés", "Gipszkarton kiépítés").
- [ ] Rubble removal and cleaning have no price: decide per room or per job.
- [ ] Superadmin labour rates (in rebuild): GET does not select `is_active`; `fm`/`alk` have no unit label; the subtitle and `fetchLabourRates` describe a keyword pre-fill nothing calls.
- [ ] AI generation no longer uses the knowledge base or the material price database: check landing and plan texts that promise manufacturer data sheets and a pricing database.

## E4. Portal links and platform bugs (P2)

**F1. Client portal links are broken.** As a contractor I want "open/copy portal link" to work. Verified.
- `/clients/[id]` does not exist; the portal is `/portal` (link format in `api/clients/[id]/send-portal/route.js`).
- Fix `A/ajanlatok/mobile/OfferDetailMobile.jsx` (~479, ~766), `A/projektek/mobile/ProjectDetailMobile.jsx` (~609, ~1369), `src/lib/emailTestData.js`.
- **Done 2026-12-26, not committed or tried** (`lib/portalLink.js`).

**F2. Root `proxy.js` is not the one in use.** As a PWA user I want manifest and icons to load. Verified two files; runtime effect [unverified].
- The build uses `src/proxy.js`, whose matcher does not exclude static files; the recent PWA fixes edited the root file.
- Accept: one proxy file; `/manifest.json`, icons and `.webp` load without locale handling; `CLAUDE.md` names the right path (coordinate with E3).
- **Done 2026-12-26, not committed:** one proxy file; static files checked on a local server.

**F3. Stale data after edits.** As a team member I want to see updates without a hard reload. Verified.
- `api/entity/data/route.js`: the ETag only looks at `created_at` of three tables, so edits can return 304.
- **Not a real bug (2026-12-26):** every caller fetches with `cache: 'no-store'`, so no 304 could happen. The unused ETag is removed.

**F4. Pre-Check does not prefill.** As a contractor I want the new survey or offer to start from the pre-check answers. Verified. **Done 2026-12-25, committed 2026-12-26, not tried.**
- `A/elozetesek/[id]/PreCheckDetailMobile.jsx` (~265) only navigates. Pass the pre-check ID; prefill client and description in the mobile create forms.
- Also store the link: new migration with a nullable, indexed `pre_check_id` on `surveys` and `quotes` (`ON DELETE SET NULL`), checked on the server. Never create a client from the contact without the user confirming.

**F5. Mobile header and dock on scroll [unverified].** As a mobile user I want the compact header and dock auto-hide to work.
- `components/mobile/pods/PageHeader.jsx` and `Dock.jsx` read `window.scrollY`, but pages appear to scroll inside `.m-scroll`. Check on a device first.

**F6. Accepted quotes often create no project (P1, suggested launch blocker).** As a contractor I want an accepted quote to become a project, so that I can start work. Verified. **Done 2026-12-25, committed 2026-12-26, not tried.**
- Mobile accept (`A/ajanlatok/mobile/OfferDetailMobile.jsx` ~1536) and client acceptance (`api/portal/quotes/[id]/respond` ~58) only set the status. `/api/quotes/[id]/accept` then answers 409, so no project can be created from the quote. Workaround: create a project by hand and pick the quote.
- Accept: mobile uses `/accept`; `/accept` creates the project when the quote is accepted but has no `project_id`, safe against double taps; PATCH can no longer set `accepted`; after client acceptance the contractor sees "create project" (not automatic, creation is tier-gated).
- `/accept` should also copy sections to project rooms, as `api/projects/route.js` does: share that code.
- Demo: `convertQuoteToProject` in `DemoContext.jsx` must set `project_id`.

**F7. Members lose access to a reused survey.** `src/lib/surveyAccess.js` uses `.maybeSingle()`, which fails when one personal survey feeds two or more collective quotes. Verified by reading. **Done 2026-12-25, committed 2026-12-26, not tried.**

**F8. Quote colour.** `DOC_COLOR.quote` in `components/mobile/pods/PodStack.jsx` is red (`#E11D48`); the owner confirmed purple (`#6D3FD1`). Check other mobile screens for the same red.
- No longer applies (2026-12-26): that code is gone; the remaining `#E11D48` is a workspace colour.

**F9. Mobile has no survey-to-quote button.** As a contractor I want to turn a survey into a quote in one tap. Verified. **Done 2026-12-25, committed 2026-12-26, not tried.**
- The mobile survey screens do not link to `/ajanlatok/uj`, and `OfferNewMobile.jsx` ignores `from_survey` (the desktop branch reads it). Today: new quote, "from survey", pick it again. Do S10 with it.

**F10. New project from a collective Pod is created as personal.** Verified. **Done 2026-12-25, committed 2026-12-26, not tried.**
- `A/projektek/mobile/ProjectNewMobile.jsx` (~59) always starts on `personal` and ignores the `?ws=` from `DashboardMobile.jsx` (~562). Also skip the workspace step in the survey and quote flows when the workspace is known; pass `ws=personal` explicitly.

**F11. Dashboard Pod shows wrong data.** Verified. `components/mobile/pods/PodStack.jsx`: "Continue where you left off" is not sorted by date (the sort returns 0, ~158); counts stop at 10 per type (~153). `DashboardMobile.jsx` (~483): an empty workspace without a snapshot shows a spinner instead of 0.
- The first two points no longer apply after the pipeline redesign (2026-12-26). The spinner for an empty workspace is unchecked.

**F12. Collective and invitation emails were never sent.** Renaming or deleting a collective also answered 500 after saving. The routes read templates from an object that only held the invitation one. **Fixed 2026-12-26, not committed or tried:** send each of these once.

## E5. Pricing tests (P2)

**T1.** As a developer I want API tests for Free, Basic, Premium and expired trial: create each type, collective create, downgrade lock, delete of a read-only document. PG A13. Put DB tests in `tests/`; write them, run only with owner OK on a test database.

**T2.** [unverified] Update old DB tests that may expect the old limits. Pure unit tests already exist in `tests/unit/`.

---

## E6. Project pipeline: what is left

Built; design and stories are archived in `docs/archive/project-pipeline.md`.

- [ ] Try it on a real phone and desktop with real data: "+", accept, close, rename, client, pre-check link, transfer, follow-up email.
- [ ] Quick invoice: try with the real model, a real receipt and a collective account. Invoice photos sit in a public bucket (S9).
- [ ] Delete the mobile survey, quote and project list files once the pages above are tried (those routes redirect to the dashboard).
- [ ] Small clean-ups: a test that guards document inserts, `NOT NULL` on `job_id`, drop the unused `pre_check_id` columns, one shared job for sample documents.

---

## E7. Landing page

Concept, decisions and feedback: `docs/product/landing-page.md`.

- [x] **G1. Correct the current page (before launch).** (2026-12-26, committed; have the changed privacy text reviewed) Beyond P2: add Basic; make the cookie text match Google Tag Manager use, with consent if it is on; replace the old title and description in `src/app/layout.js`; remove the empty heading above the steps (all languages).
- [ ] **G2. Next prototype.** Phone frame with bottom bar and swipe hint, plan errors fixed, new headline (owner decides). File: `design/landing/index.html`.
- [ ] **G3. Hungarian copy** read by a native speaker, then DE and EN.
- [ ] **G4. Build it** in `src/app/page.js`. Advertise the pipeline only after it has been tried (E6).
- [ ] **G5. Look inside Innonest** on a phone-sized screen with a trial account and made-up data: taps to send a quote, onboarding, linked documents.

---

## Desktop parity: features in mobile that desktop lacks

Built 2026-12-26. Unit tests and build pass; nothing tried in a browser yet.

- [ ] Try every item below on desktop, logged in, with real data (include a contributor, a Basic account and the demo).
- [ ] Several desktop screens were already over 500 lines (R20) and grew; split them.

Mobile is the reference. Where it contradicts `PRICING.md`, `PRICING.md` wins. Never edit mobile components for these.

### B1. Surveys

Desktop detail: `A/felmeres/[id]/desktop/SurveyDetailDesktop.jsx`. Mobile: `A/felmeres/mobile/SurveyDetailMobile.jsx` (SD), `ItemsMobile.jsx` (IM).

- [x] **B1.1 Status actions.** Close, reopen, deactivate, restore with confirmations and status badge. Ref: SD `handleStatusChange` 1152 (PATCH `/api/surveys/[id]` with `status` + `done_at` / `reopened_at`), `handleArchive` 1167 (`archived_at`). Show "added after reopening" on newer sections (SD ~1585).
- [x] **B1.2 Property info.** Plot, garden, phases, fuse, voltage, heating, other; AI dictation fill. Ref: SD `PropInfoSheet` 757, `POST /api/surveys/[id]/fill-property` (795), `handlePropSave` 1287. Check `A/felmeres/[id]/components/PropertyInfoSection.jsx` for reuse.
- [x] **B1.3 AI item generation per room.** Text or dictation, labour only / labour + materials, progress, retry. Ref: SD `handleRoomTranscript` 1197, IM `handleGenerateDirect` 1026 and `handleTranscript` 1040; `POST /api/surveys/[id]/entries/[entryId]/fill-entry`. `components/TételekSection.jsx` already implements much of this; `components/AudioRecorder.jsx` is the recorder (imported by desktop detail but not rendered).
- [x] **B1.4 Review AI suggestions.** Accept / reject, one or all. Ref: IM `PendingItemRow` 221, handlers 1080-1102.
- [x] **B1.5 Product search and linking on items.** Ref: IM `ProductSubCard` 106, `GET /api/sablonok/product-search?q=` (356, 612).
- [x] **B1.6 Cost estimate** (materials, labour, total). Ref: SD, strings "Cost estimate", "Est. total".
- [x] **B1.7 Voice transcripts list.** Ref: SD, strings "Transcripts", "Recording {n}".
- [x] **B1.8 AI survey creation from voice/text.** Replace the disabled "coming soon" cards in `A/felmeres/uj/NewSurveyDesktop.jsx` (two copies, ~line 325 and ~540). Ref: `NewSurveyMobile.jsx` `handleSubmitAI` 188, `handleGenerate` 246, `POST /api/surveys/[id]/generate-from-voice`, `/api/transcribe`.
- [x] **B1.9 List: status filters, sorting, revoke transfer.** Target `A/felmeres/SurveyListDesktop.jsx`. Ref `SurveyListMobile.jsx` (sort ~317, filters ~328, revoke in `ActionSheet` 111). Keep the existing "no client" and "has quote" filters.

### B2. Offers

Desktop detail: `A/ajanlatok/[id]/desktop/OfferDetailDesktop.jsx`. Mobile: `A/ajanlatok/mobile/OfferDetailMobile.jsx` (OD), `OfferItemsMobile.jsx` (OI), `TemplatePicker.jsx`.

- [x] **B2.1 AI items per section.** Dictate or type, labour only / + materials, append or replace. Ref: OD `handleDictateGenerate` 373, OI `handleGenerateFromText` 639; `POST /api/quotes/[id]/sections/[sectionId]/generate-entries`. Gate `ai_prompts`.
- [x] **B2.2 Apply template to a section.** Ref: `TemplatePicker.jsx` 165-240; `GET /api/sablonok`, `POST /api/quotes/[id]/sections/[sectionId]/apply-template`. Gate `templates_manual`.
- [x] **B2.3 Product search and linked product on items.** Ref: OI `ProductSubCard` 73, search 198/476.
- [x] **B2.4 Client portal card.** Show whether the offer is visible in the client portal, copy link, open. Ref: OD `handleCopyLink` 473 and the card near 750.
- [x] **B2.5 New offer: duplicate an existing quote.** Target `A/ajanlatok/uj/page.js` (desktop branch). Ref `OfferNewMobile.jsx` `handleCreate` 306-340 and `SectionPicker` 85.
- [x] **B2.6 New offer: AI-generated quote.** Ref `OfferNewMobile.jsx` `handleAiCreate` 267, `POST /api/quotes/ai-generate`.
- [x] **B2.7 List: sorting, duplicate, preview/PDF, revoke transfer.** Target `A/ajanlatok/OfferListDesktop.jsx`. Ref `OfferListMobile.jsx` handlers 282-296.

### B3. Templates

Desktop: `A/sablonok/desktop/SablonokDesktop.jsx`. Mobile: `A/sablonok/mobile/SablonokMobile.jsx` (SM). Do A5 and A6 first.

- [x] **B3.1 AI template generator.** Ref: SM `handleAnalyze` 1313, `handleGenerate` 1335, `handleUseResult` 1355; `POST /api/sablonok/ai-generate`.
- [x] **B3.2 Quote Gallery.** Upload past quotes (PDF, DOCX, JPG, PNG, WebP, 10 MB, up to 20) and generate templates. Ref: SM `QuoteGallerySheet` 1961, `GenerateProgressSheet` 2213; `/api/uploaded-quotes`, `/api/uploaded-quotes/generate-templates`.
- [x] **B3.3 Suggestions.** Review, save or delete AI suggestions (`source = 'ai_generated'`). Ref: SM `SuggestionCard` 350.
- [x] **B3.4 Six-section structure and work type** in the template editor. Ref: SM `TemplateFormSheet` 845. Without this, desktop edits may drop the section assignment of entries: check that saving on desktop keeps `section`, `section_names` and product links (the desktop payload is built near line 553).
- [x] **B3.5 "Start from default" when creating.** Ref: SM `handleDuplicate` 968, 2520-2570.
- [x] **B3.6 Product search on template entries.** Ref: SM `EntrySheet` 433, search 641-715.

### B4. Projects

Desktop detail: `A/projektek/[id]/ProjectDetailClient.jsx` (everything after the mobile early return at line 478). Mobile: `A/projektek/mobile/ProjectDetailMobile.jsx` (PD).

- [x] **B4.1 Approve contributor invoices,** including the pending-approval state. Ref: PD `handleApproveInvoice` 889, `POST /api/invoices/[id]/approve`, UI ~1637 and ~2300. Owner only.
- [x] **B4.2 Paid / unpaid toggle.** Ref: PD `handleToggleInvStatus` 902 (PATCH `invoice_status`), permission rule ~2207.
- [x] **B4.3 Send an expense invoice to the client** with preview and custom message. Ref: PD `handleSendInvoice` 916, `POST /api/invoices/[id]/send`.
  - Desktop target for B4.1-B4.3: `components/InvoiceDetailDrawer.jsx` and the expense table.
- [x] **B4.4 List: paused / closed / expired filters, sorting, transfer to collective and retract.** Target `A/projektek/desktop/ProjectsListDesktop.jsx`. Ref `ProjectsListMobile.jsx` 188-312. Reuse `components/TransferToCollectiveModal.jsx`.

### B5. Clients

- [x] **B5.1 Send the portal link by email.** Target `A/ugyfelek/desktop/ClientsDesktop.jsx`. Ref `ClientDetailMobile.jsx` `SendPortalSheet` 25-95, `POST /api/clients/[id]/send-portal`.

### B6. Dashboard and shell

- [x] **B6.1 Notifications.** The bell at `A/dashboard/desktop/DashboardDesktop.jsx` ~306 has no click handler. Add list, mark one, mark all. Ref `DashboardMobile.jsx` 354-375 (`/api/notifications`).
- [x] **B6.2 Quick actions:** new Pre-Check (after B7), diary entry with project picker, snap invoice with project picker, new client. Ref `DashboardMobile.jsx` `handleSnapInvoice` 556, `handleDiaryTap` 557; `components/mobile/QuickCostSheet.jsx`, `QuickDiarySheet.jsx` (desktop project detail already uses both).
- [x] **B6.3 "Continue where you left off".** Not built: obsolete, mobile never renders the card. Ref `DashboardMobile.jsx` `ContinueCard` 30.
- [x] **B6.4 Voice assistant (Jarvis).** Dropped by the owner and deleted (2026-12-26).

### B7. Client Pre-Check (whole feature, Premium only)

- [x] **B7.1 Create flow:** contact, voice/text description, AI questions (edit, delete), save, send by email, copy link / SMS text. Ref `NewSurveyMobile.jsx` 277-390; `/api/pre-checks`, `/generate-questions`, `/send-email`.
- [x] **B7.2 List and detail pages.** Replace the "coming soon" placeholders in `A/elozetesek/page.js` and `A/elozetesek/[id]/page.js`. Ref `ElozetesekMobile.jsx`, `[id]/PreCheckDetailMobile.jsx`.
- [x] **B7.3 Navigation entry** in `components/desktop/DesktopSidebar.jsx`.

### B8. Website

- [x] **B8.1 Change the public link (slug)** in settings with availability check. Target `A/weboldalam/desktop/WebsiteDesktop.jsx`; state and `checkSettingsSlug` / save already exist in `A/weboldalam/page.js:48-145`, so check whether they only need passing down.

No gaps found: calendar, subscription, profile, collectives. Desktop-only today (leave as is): client comments on offers, website QR code.

- [x] **R1 (bug).** `components/PortalShareSection.jsx` is imported nowhere, so desktop users cannot share labour entries and photos with the client.

---

## After-sales emails (built 2026-12-25, committed 2026-12-26, not tried)

The contractor sends them by hand (client page, or "Follow-up" on a project card): review request, next project, bonus offer. No automation; consent is the contractor's job.

- [ ] Apply `218_client_reviews.sql` before deploying. Without it, review requests fail and the other two still send.
- [ ] Try all three with a real inbox, and the review page on a phone.
- [ ] Owner: confirm the tier (built as Basic and up).
- [ ] Before launch: have the email texts checked for HU and DE advertising law, and add the contractor/Epitek roles to the privacy notice.

## One client per project (built 2026-12-25, committed 2026-12-26, not tried)

- [ ] Apply `219_job_client.sql` (after 216) before deploying. Backfill takes a client only where a project's documents agree; list the rest: jobs with two different `client_id`s across surveys, quotes, projects.
- [ ] Try on real data: pick a client, send an offer, try to change it. Desktop picker not yet seen in a browser.
- [ ] Not covered: the superadmin project pages and the offer print page keep their own client dropdown (the database still enforces the project's client).
- [x] Document writes check the `client_id` (`lib/clientAccess.js`) and `GET /api/projects/[id]` hides a colleague's client details.

## Ideas and later (NOT agreed, do not implement)

Each needs an owner yes and its own story.
- AI feedback on a finished project; "remember this device" login; client problem reports after completion; client comments on invoices; pay link; realtime notifications (`possible-features.md`).
- After-sales (advisor, 2026-12-25), best first: call/WhatsApp/Viber reminder two weeks after the job; "later" list of what the client mentioned, with a date; handover pack in the portal (photos, materials, care, warranty end); warranty and maintenance reminders; "I need something again" button in the portal; QR sticker for the fuse box or boiler; photo permission for the website; referral link the client forwards; handover checklist the client confirms.
- Publish a survey to the client portal; CSV import and price-change recalculation for catalogue items.
- Payment due-date reminders (no cron reads them).
- In-app UI to link WhatsApp (API exists).
- Digital signature on quotes (planned by the owner; online acceptance in the portal exists). Own invoicing (later; today users save the PDF with the project).
- Drawing pad as an infinite map (owner, 2026-12-26: later): one finger draws, two fingers pan and zoom. Needs our own SVG surface instead of `react-sketch-canvas`; the main effort is testing touch gestures on real phones.
- Offline use on site; logo, email and website on the offer PDF.
- Mobile dashboard stat cards and latest activity (planned earlier, never built).
- [unverified] Translate legal pages and Hungarian API error messages.

## Desktop speed (audit 2026-12-26)

- [ ] Set the Vercel function region next to the Supabase database (no region is set now). Needs the database region from the Supabase dashboard.
- [ ] Document pages: move each popup into its own component (`OfferDetailDesktop`, `SurveyDetailDesktop`, `ProjectDetailClient`), so opening one does not redraw the page.
- [ ] `AppContext` value is rebuilt on every render, so any change redraws every screen that reads it.

## Found while refactoring (2026-12-26)

Existing bugs, not fixed (found by lint `no-undef`):
- [ ] `lib/waAssistant/logAiUsage.js`: calls `fetchRates`, which does not exist. ElevenLabs usage is probably not logged.
- [x] `ajanlatok/[id]/desktop/QuoteMediaModal.jsx`: deleting a file uses `images`, which is not defined.

Desktop gaps (the code existed only in markup that never rendered, now removed):
- [ ] The desktop project page has no history view.
- [ ] The desktop project page cannot delete a project (only a locked one).

To check on a phone and on desktop (tests do not cover this UI):
- [ ] Quantity fields: type "2.5" on offer, survey, template, invoice item and labour.
- [ ] Screens whose parts moved to new files: templates, offer items, survey items, survey and offer detail, client portal, public tradesperson page, landing page, print page.
- [ ] Calendar: open an appointment (it crashed before).

## Demo removal (2026-12-26)

- [ ] The `demo_events` database table is no longer written or read. Dropping it needs a migration and deletes its history.
- [ ] The login form shows the raw English message "Invalid login credentials" (R8, R10).

## Collective permissions (audit 2026-12-26)

The leaks are fixed in code (`docs/_audit/collective-permissions-2026-12-26.md`); deploy them.

Open:
- [ ] Phone screens show contributors the owner's controls (committed 2026-12-26, 8980b07; the mobile refactor must be committed on top without undoing it). Then delete the test accounts and the collective "Claude Audit (teszt)".

## Dead or unreachable UI found while splitting (2026-12-26)

- [ ] The phone project screen no longer has a payment plan (replaced by client invoices in `9e8d7b1`), desktop still does. Decide: bring it back on phones or drop it on desktop. The unreachable phone sheets are removed.
- [ ] Phones have no "add work hours" button since `19e4ee4`; the unreachable form is removed. Confirm this is wanted.
- [ ] These can never open (their state is only ever set to closed). Check each: lost feature or dead code?
  `SurveyDetailMobile` `appSheet` · `WebsiteMobile` `showQr` · `ElofizetesPageMobile` `subOkData` and `ElofizetesDesktop` `cancelSuccessModal` (success messages after subscribing/cancelling may never show) · `SurveyDetailDesktop` `openItemMenuId` · `ProjectDetailClient` `successMsg` · `superadmin/page` `successMsg`, `confirmModal` · `superadmin/ajanlatok` `confirmModal`, `alertModal` · `KnowledgeBasePanel` `source` · `LockedDocumentModal` `retrying`

## Desktop delete confirmations (found 2026-12-26)
- [ ] Desktop offer: the sketch trash button (`DrawingsSection`) deletes without asking. Pass it `confirmDelete`, as mobile does.
- [ ] Desktop offer: the delete-section message says the items are deleted too, but the API keeps them without a section.

## Sub-items on work items (2026-12-26)

Built on phones, surveys and offers: a "Sub-items" block in the edit sheet; one price per item, set by hand.

- [x] Migration 228 applied; saving sub-items and survey → offer checked on a phone view (2026-12-26).
- [ ] Apply `supabase/migrations/229_labour_rates_demolition_groups.sql`, then re-run the AI offer test.
- [ ] Offer section AI: new lines often get no price (not in the list, or m² vs fm).
- [x] Desktop: sub-items shown and edited on survey and offer; survey item prices shown again.
- [ ] Show sub-items on offer PDF, print view, email, client portal and diary offer.
- [ ] After 228, remove the "· lines in the note" fallback (`noteAndSteps` in `lib/itemSteps.js`).

- [ ] `uploaded-quotes/generate-templates` ignores a failed insert of template lines, leaving an empty suggestion.

- [x] Offers moved back to draft stay in the client portal with an "Átdolgozás alatt" badge (decided 2026-12-28).
- [ ] Messaging was removed from the code (2026-12-28). The `threads` and `messages` tables remain; drop them with a migration once nothing needs the old rows.
- [ ] Website Pre-Check: no captcha yet (limits and a hidden field only); questions and the questionnaire page are Hungarian only.
- [ ] Website enquiries have no retention period; website images stay in storage after an account is deleted.
- [ ] Uploads (MED-10): only while on Vercel, requests over 4.5 MB are refused (owner is moving off; recheck on the new host, incl. its proxy's size limit).

## Video re-coding (after the move off Vercel; new host not chosen yet)

Videos are stored as filmed, so the 10 MB limit fits only a few seconds of phone video. A minute is roughly 60 to 130 MB as filmed in 1080p, about 12 MB at 720p.

- [ ] Recommended: re-code on the server. Upload straight to R2 (needs a CORS rule), a background worker makes a 720p copy with ffmpeg, the original is deleted once the copy plays. Accept up to about 200 MB.
- [ ] The host must run ffmpeg and a background worker; check its proxy's request size limit too.
- [ ] Decide whether to re-code the videos already stored.
- Not recommended: re-coding in the phone's browser (support differs, slow on older phones, fails if the screen locks).
- [ ] Start page: the cookie banner covers the buttons of a pop-up until it is dismissed.
- [ ] Deleted accounts: Gmail dots and +aliases get a new trial. Copies of mails stay at Resend and in the BCC mailbox.
- [ ] A late Creem event without a userId falls back to the email and would reach a re-registered account: test a late cancel.
