# Pricing, limits and access

This is the only file that states prices, tiers and limits. It describes the code as of 2026-12-25 (read, not run).
Where the code differs from the intended rules, it says so. Payment provider: Creem.io (merchant of record).

## 1. Tiers

| Tier | `subscription_tier` | Price (net, per month) | Documents (survey, quote, project) | Collectives |
|---|---|---|---|---|
| Free | `free` | 0 | The 1 pre-filled document of each type. No new ones | No |
| Basic | `basic` | 10,99 € + VAT | Unlimited | No |
| Premium | `premium` | 17,50 € + VAT | Unlimited | Yes |
| Trial | `trial` | 0, 14 days | Same as Premium | Same as Premium |

`getEffectiveTier()` returns only `free`, `basic` or `premium`. An active trial counts as `premium`; an expired one as `free`. Superadmins count as `premium` and pass every gate.

### Seed documents and Free

- Every user gets 1 survey, 1 quote and 1 project marked `is_seed = true` (`lib/seedPersonalDocs.js`). Superadmins do not.
- Seed documents cannot be deleted and stay editable on every tier.
- On Free every other personal document is read-only (`is_read_only`): it can be deleted, not changed.

## 2. Features by tier

| Feature (gate key) | Free | Basic | Premium / Trial |
|---|---|---|---|
| Create documents, personal workspace (`document_create`) | No | Yes | Yes |
| Create documents in a collective (`document_create`) | No | No | Yes |
| Client Pre-Check (`pre_check`) | No | No | Yes |
| Website visitors start their own Pre-Check (`pre_check`) | No | No | 10 per website per day; not counted as AI calls |
| Apply default templates (`templates_default`) | Yes | Yes | Yes |
| Own templates, copies included (`templates_duplicate`, `templates_own`) | No; earlier ones are read-only | 5 | Unlimited |
| Apply own templates (`templates_manual`) | No | Yes | Yes |
| Upload past quotes (`upload_quotes`) | No | Yes | Yes |
| AI template generation from uploads (`templates_ai`) | No | Once | No limit |
| AI dictation, generation and OCR (`ai_prompts`) | No | No | 20 calls per month |
| Video upload (`video_upload`) | No | No | Yes |
| Website: introduction, 3 services, request form | Yes | Yes | Yes |
| Website images, more services, phone buttons (`website_premium`) | No | No | Yes |
| Create and edit appointments (`calendar`) | No; can view and delete | Yes | Yes |
| Send or copy a client portal link (`client_portal`) | No; links already sent keep working | Yes | Yes |
| Collectives (`collective_access`) | No | No | Yes |
| Emails to a client after the work (`aftersales`; tier proposed, owner to confirm) | No | Yes | Yes |

### Notes on gate keys

- The website is free on every tier (owner, 2026-12-26); only its extras are Premium, decided from the owner's plan.
- Quote, invoice and payment emails contain portal links on every tier.
- `pricing_db` and `knowledge_db` have no caller of their own: both are used only inside AI features, which are Premium.

### Template generation on Basic

`profiles.ai_templates_generated` is claimed before the run and released if nothing was saved. Only Basic runs set it, so a trial run does not use up the Basic run.

### AI quota

`lib/aiGate.js` (`aiPromptBlock`) checks the caller's own tier and counts one call in `ai_usage` per user and calendar month (limit: `pricing_config.ai_monthly_prompts`, default 20; HTTP 429 when used up). Writing Pre-Check questions counts, also when a website visitor starts the Pre-Check (it counts for the page owner; once used up, the visitor gets the standard questions). Transcription and reading or analysing uploaded offers are not counted. `/api/ocr` checks the tier but does not count. The collective owner's plan does not extend AI to members.

## 3. Limits

| Limit | Free | Basic | Premium / Trial |
|---|---|---|---|
| Sections per personal document | 10 | 10 | No limit |
| Items per section (safety ceiling) | 100 | 100 | 100 |
| Photos per section / per document | 0 / 0 | 10 / 20 | 25 / 100 |
| Videos per document | 0 | 0 | 5, max 10 MB each |
| Photo input size | - | 20 MB | 20 MB |

- Enforced on the server by `lib/mediaUpload.js`. Free cannot upload photos, sample documents included.
- Section limits do not apply inside collectives.
- Media limits in a collective follow the **owner's** tier (`getMediaLimits`).
- Values come from `pricing_config`; code defaults are the numbers above.

## 4. Trial

- New registrations (role `user`) get 14 days (`pricing_config.trial_days`), once per email (`trial_emails`). A repeat email starts on `free`.
- The signup trigger (migration 204) also creates the inclusive collective for trial users.
- Fallback: if the trigger left no profile, `/api/auth/profile` creates one with a 14 day trial and does not check `trial_emails`.
- On expiry the account drops to **Free**, not Basic. The lock is applied on the next profile load.
- Reminder emails are coded for 7, 3, 1 and 0 days before expiry (`/api/cron/notify-trial-expiry`; see open questions).

## 5. Downgrade and unlock

| Change | Personal documents | Inclusive collective | Paid collectives |
|---|---|---|---|
| To Free (expiry, cancel, superadmin) | Non-seeds locked | Frozen | Frozen on the Creem path; `not_activated` ones deleted |
| Premium to Basic | All unlocked | Frozen | **Not touched** (see open questions) |
| To Premium | All unlocked | Unfrozen | Stay frozen until reactivated |

- Code: `lib/downgradeLock.js`, `lib/billing.js`. `/api/auth/profile` repairs stale locks on load (never for impersonated sessions).
- If seeding a type fails, that type is not locked.
- Read-only documents cannot be moved to a collective.
- The Basic limit of 5 (`lib/templateAccess.js`, `lib/templateLimit.js`) counts approved own templates; AI suggestions neither count nor apply until approved. After a downgrade, templates over the limit stay usable and editable.
- Templates are never deleted. On Free, own templates are read-only; pending AI suggestions are never locked.

## 6. Collectives

| Kind | Size (besides the owner) | Price (net, per month) |
|---|---|---|
| Inclusive (`is_inclusive`, tier `xs`), 1 per Premium | 1 | Included |
| S | 3 | 15 € |
| M | 6 | 30 € |
| L | 9 | 45 € |

- Paid collectives are Creem add-ons on top of Premium. Seats in use = active non-owner members + pending invitations.
- The inclusive collective cannot be deleted or cancelled. It is frozen when Premium ends.
- Statuses: `not_activated` (created, unpaid; only one at a time, can be deleted), `active`, `frozen` (read-only; owner can delete), `deleted` (soft).
- An active paid collective must be cancelled before deletion. When deleting a frozen one the owner chooses: move documents to personal as read-only, or soft-delete them.
- Cancelling Premium in the app also schedules cancellation of the owner's collective subscriptions.
- Clients are always personal (GDPR).

## 7. Roles (separate from tiers)

Two independent gates: **role** decides who may act, **tier** decides what the plan includes. Hide controls the role does not allow. Keep tier-gated controls visible and show the upgrade prompt on tap.

| Role | Rights in a collective |
|---|---|
| `owner` | Everything, including members, billing and deletion |
| `contributor` | Read everything; add and change only own entries, diary and media |
| `user` | Personal workspace only |
| `superadmin` | Bypasses all gates |

Document creation in a collective checks the **caller's** tier. Invitees need no paid plan to join.

## 8. Billing flow

### Products

Basic, Premium and collective S/M/L. Env vars: `NEXT_PUBLIC_CREEM_{BASIC,PREMIUM,COLLECTIVE_SMALL,COLLECTIVE_MEDIUM,COLLECTIVE_LARGE}_PRODUCT_ID`, `CREEM_API_KEY` (a `creem_test_` prefix selects the test API), `CREEM_WEBHOOK_SECRET`. There is no per-seat product in code.

**Currency.** Creem has no HUF, so plans are charged in EUR. The amounts live in `src/lib/prices.js` with an approximate HUF figure at a fixed rate; change it together with the Creem products. The HUF amounts in the tables below are the earlier targets and do not all match the test products (owner to confirm the EUR prices).

**One personal plan at a time.** `/api/checkout` answers 409 while a Basic or Premium subscription runs. Basic to Premium goes through `POST /api/subscriptions/upgrade-personal`, which changes the running subscription (pro-rated, charged at once). Collective subscriptions come on top of Premium. Both `/elofizetes` screens sell Basic.

### Checkout and activation

Phone and desktop share `src/hooks/useCreemCheckout.js`; details in [payments](docs/architecture/payments.md#flow).

1. `POST /api/checkout` returns the Creem URL and checkout ID. It sends **no `success_url`**.
2. Creem's `@creem_io/embed` draws the form inside our sheet (phone) or dialog (desktop).
3. `POST /api/checkout/confirm` asks Creem whether that checkout is paid and applies it. Polled while the window is open, at once on Creem's "completed" message, when the app comes back to the foreground, and for a minute after the window is closed (the payment may still be processing). The checkout ID is kept on the device for an hour, so a reload picks it up and a new purchase checks it first.
4. Apple Pay is hidden inside an embedded form, so Apple devices also get a "Pay with Apple Pay" link to the same checkout on Creem's page in a new tab; step 3 picks it up.
5. The webhook does the same independently. Neither the redirect nor the webhook is needed for the window to close, so localhost needs no tunnel for this.

### Checkout pitfalls (do not reintroduce)

- No `success_url` for the in-app window: Creem then tries to move the whole app window, the browser blocks it and the window hangs.
- Creem's browser message is not proof of payment; only the server's answer from Creem is.
- Closing the window does not stop a payment already submitted. Never treat a close as a cancel.
- Error messages: the routes send a `code`, the app shows its own translation (`checkoutErrorKey`).
- Never use `openCheckout` from the embed package: it draws its own overlay instead of our sheet.
- Product return URLs in the Creem dashboard should stay empty.
- `checkout.completed` stores a `ch_` checkout ID; the real `sub_` ID arrives with `subscription.active`. Cancel and resume need `sub_`.

### Webhook (`POST /api/webhooks/creem`)

HMAC-SHA256 signature, fail closed. A failed plan write returns 500 so Creem retries. Product to plan mapping: `lib/billingPlans.js`.

| Event | Personal plan | Collective add-on |
|---|---|---|
| `checkout.completed` | Grant tier | Activate |
| `subscription.active`, `.paid` | Grant tier, clear grace | Activate, store `sub_` ID |
| `subscription.canceled`, `.expired`, `.paused` | End plan now: fall back to what other live subscriptions give | Freeze |
| `subscription.update(d)` | Grant tier if active | Change size |
| `subscription.payment_failed` | Set `subscription_grace_until` (5 days) | Same, on the collective |

The grace date only drives a dashboard banner; no code freezes or downgrades when it passes.

### Managing a subscription

`/elofizetes` is the hub: `POST /api/subscriptions/cancel` (at period end), `/resume`, `/upgrade` (collective size, prorated, charged immediately) and `GET /api/billing/portal`. Cancel, resume and upgrade verify the caller owns the subscription.

### Reset a test user

Set `subscription_tier='free'`, `is_subscription_premium=false`, and null `creem_customer_id`, `trial_ends_at`, `subscription_grace_until`, `active_collective_id`; also clear that user's `subscriptions` rows.

## 9. Gate architecture

| File | Role |
|---|---|
| `src/lib/featureGates.js` | `FEATURE_GATES`, `getEffectiveTier`, `PHOTOS_PER_SECTION`. Change tier rules here |
| `src/lib/checkGate.js` | API: `checkGate(profile, feature, { inCollective })`, `documentCreateBlock(profile, docType, inCollective)` |
| `src/hooks/useFeatureGate.js` | UI: `useFeatureGate(feature, { inCollective })`, same on mobile and desktop |
| `src/lib/aiGate.js` | AI routes: tier check plus monthly quota |
| `src/lib/subscriptionLimits.js` | Section, item and media limits |
| `src/components/UpgradePrompt.jsx` | Upgrade overlay |

- Every limit is checked in UI **and** API from one definition. Use these helpers, not `subscription_tier`.
- A blocked API call returns 403 with `upgrade_required`; document creation also returns `code: 'LIMIT_REACHED'` and `docType`.
- A new creation path (duplicate, accept, appointment, assistant) must call `documentCreateBlock`.

## 10. Data and migrations

`profiles`: `subscription_tier`, `is_subscription_premium` (synced by trigger, do not set to grant), `trial_ends_at`, `subscription_grace_until`, `creem_customer_id`, `ai_templates_generated`. Billing rows: `subscriptions`. Relevant migrations: 202-204, 211, 212 (one live seed per user and type), 213 (allows `basic` subscriptions and `retracted`/`left` members; apply before deploying the code). Whether they are applied to the live database is not known from the repo.

## 11. Open questions

1. **Live prices.** Every screen reads `src/lib/prices.js` (EUR, with an approximate HUF figure). The values come from the Creem test products: the live products must match.
2. **Extra seats.** Landing page and `pricing_config.extra_seat_huf` say 1 500 Ft per person; the app sells S/M/L packages.
3. **Landing copy** still says Free = 1 project, 5 quotes, 5 surveys. In-app strings still mention 5 templates and a 3 member inclusive collective (the code allows owner + 1).
4. Decided 2026-12-26: Free uses the default templates, Basic has 5 own, Premium unlimited.
5. May Free and Basic users be invited into another user's collective? Today: yes.
6. Do Basic's section and photo caps stay? Free has no photo upload, even on its editable seed documents.
7. May Premium run template generation more than once? Today: yes.
8. A user who drops from Premium to Basic keeps active paid collectives, although Basic has no collectives. Intended?
9. `subscription.canceled` ends the plan immediately. Confirm Creem sends it at period end for scheduled cancellations.
10. The cron routes expect an `x-cron-secret` header, but Vercel Cron sends `Authorization: Bearer`. Verify that trial reminders and transfer expiry actually run.
