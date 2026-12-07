# Payment Architecture — OkosSzaki

> **This document is the authoritative reference for all payment-related code.**
> Read it before touching any file in `/api/checkout`, `/api/subscriptions`, `/api/webhooks/creem`, or any subscription UI.

---

## Subscription Model

- **Auto-renewing monthly** — once activated, it runs until the user cancels. No manual renewal needed.
- **Cancel = Scheduled cancel** — user keeps access until the current billing period ends (`subscription_period_end`). We never cut off access immediately.
- **Resume** — user can undo a scheduled cancel at any time before the period ends. Full access restored instantly.
- **Re-subscribe** — user who fully canceled can subscribe again from scratch at any time.
- `is_subscription_premium = true` throughout the access window (even during scheduled cancel).

---

## Payment Provider: Creem.io

Two environments, controlled by `CREEM_API_KEY` prefix:

| Key prefix | API base | Webhook URL |
|---|---|---|
| `creem_test_*` | `https://test-api.creem.io` | ngrok tunnel → `https://xxxx.ngrok.io/api/webhooks/creem` |
| `creem_live_*` | `https://api.creem.io` | `https://www.okosszaki.hu/api/webhooks/creem` |

**Never hardcode `test-api.creem.io`** — always use:
```js
const CREEM_BASE = process.env.CREEM_API_KEY?.startsWith('creem_test_')
  ? 'https://test-api.creem.io'
  : 'https://api.creem.io';
```

---

## Checkout Event Flow

```
User clicks "Subscribe"
  → POST /api/checkout          (creates session on Creem)
  → Creem returns checkoutUrl
  → App opens iframe with checkoutUrl

User completes payment in iframe
  → Creem redirects iframe to successUrl (/checkout-popup-success)
  → checkout-popup-success writes localStorage creem_checkout_done
  → Parent page detects via storage event / 400ms poll
  → POST /api/checkout/activate  (grants premium, writes sub_ row)

Creem fires webhooks (parallel path, fires regardless of client):
  → checkout.completed  (payload.subscription.id = real sub_ ID)
  → subscription.active (grants premium, writes/updates sub_ row)
  → subscription.paid   (confirms payment)
```

**Two independent success paths exist by design.** Either can activate the account. The webhook is the authoritative path; the client activation is the fast-feedback path.

---

## Webhook Handler Rules

### Single source of truth for the subscription ID

Creem's `checkout.completed` event wraps the real subscription inside `payload.subscription.id`.
All other events (`subscription.active`, `.paid`, `.canceled`) have `payload.id` = the real `sub_...` ID.

**Always extract like this:**
```js
const subscriptionId =
  payload?.subscription?.id ||   // checkout.completed: real sub ID is nested
  payload?.id ||                  // all subscription events: IS the sub ID
  payload?.subscription_id;
```

**Never** store a `ch_...` (checkout ID) in the `subscriptions` table.

### Grant authority

| Event | Premium grant | Notes |
|---|---|---|
| `checkout.completed` | ✅ (via nested `subscription.id`) | Redundant fast path |
| `subscription.active` | ✅ | Primary grant event |
| `subscription.paid` | ✅ | Renewal grant |
| `subscription.canceled` | ❌ revoke | Scheduled cancel — user retains access until period_end |
| `subscription.expired` | ❌ revoke | Hard expiry |

### Failure alerting

- **Signature mismatch** → `notifyAdmin` immediately. Wrong secret = all future payments silently fail.
- **grantPremium DB error** → `notifyAdmin` with userId, subscriptionId. Manual fix required.

---

## Subscriptions Table

```
creem_subscription_id  — always a sub_... ID, never ch_...
product_family         — 'premium' | 'addon'
status                 — 'active' | 'trialing' | 'scheduled_cancel' | 'canceled' | 'expired'
period_end             — ISO timestamp of current billing period end
user_id                — profile owner
collective_id          — set for addon (collective) subscriptions only
```

**When loading premiumSub in the profile route:** prefer `creem_subscription_id LIKE 'sub_%'` rows over `ch_%` rows. The profile route already does this. Do not break this ordering.

---

## Cancel / Resume Flow

```
User clicks Cancel
  → POST /api/subscriptions/cancel   { subscriptionId, collectiveId? }
  → Cancel at end of period on Creem (mode: 'scheduled')
  → Update subscriptions.status = 'scheduled_cancel'
  → Update subscriptions.period_end
  → User keeps access — is_subscription_premium stays true

User clicks Resume
  → POST /api/subscriptions/resume   { subscriptionId }
  → Creem resumes the subscription
  → Update subscriptions.status = 'active'
  → period_end cleared

Webhook fires subscription.canceled
  → Confirms cancel in DB (subscriptions.status, collective.subscription_status)
```

### ch_ ID fallback in cancel

The cancel route retries with the real `sub_...` ID if Creem returns "does not exist". This is a defensive measure — normal operation should never send a `ch_...` ID.

---

## Client-Side Checkout Detection

Three detection paths (in priority order):

1. **postMessage** — `checkout-popup-success` sends to parent window. Fastest.
2. **localStorage poll** (400ms) — reads `creem_checkout_done`. Catches cross-origin iframes.
3. **Webhook poll** (3s) — polls `/api/auth/profile?real=1` for `is_subscription_premium`. Catches cases where localStorage fails (private browsing, session expiry, ad blockers).

**Safety timeout: 90 seconds.** If none of the three paths trigger, the modal closes and shows `activatePending` banner: "Fizetésed megérkezett. Előfizetésed néhány másodpercen belül aktiválódik — frissítsd az oldalt."

**On activate 401 (session expired):** do NOT fail. Clear localStorage, keep webhook poll running. The webhook will grant premium and the poll will catch it.

**Double-fire guard:** `activated` boolean flag inside `handleCheckout` closure prevents two parallel paths from both completing activation.

---

## Environment Variables

| Variable | Required | Purpose |
|---|---|---|
| `CREEM_API_KEY` | ✅ | Creem API key — prefix determines test vs prod |
| `CREEM_WEBHOOK_SECRET` | ✅ | HMAC-SHA256 signing secret from Creem dashboard |
| `NEXT_PUBLIC_CREEM_PREMIUM_PRODUCT_ID` | ✅ | Product ID for premium subscription |
| `NEXT_PUBLIC_CREEM_COLLECTIVE_SMALL_PRODUCT_ID` | ✅ | Collective XS tier |
| `NEXT_PUBLIC_CREEM_COLLECTIVE_MEDIUM_PRODUCT_ID` | ✅ | Collective M tier |
| `NEXT_PUBLIC_CREEM_COLLECTIVE_LARGE_PRODUCT_ID` | ✅ | Collective L tier |
| `NEXT_PUBLIC_APP_URL` | dev only | Required for ngrok checkout to work correctly |

**`CREEM_WEBHOOK_SECRET` must match the signing secret in the Creem dashboard for the correct environment (test vs prod).** A mismatch means all webhooks return 401 and all payments silently fail to activate. The webhook handler emails the admin on signature failure.

---

## Testing Checklist

Before deploying payment changes:

- [ ] `CREEM_API_KEY` matches the target environment (test vs prod)
- [ ] `CREEM_WEBHOOK_SECRET` matches the Creem dashboard for the same environment
- [ ] Webhook URL in Creem dashboard points to the correct endpoint
- [ ] Dev: browsing via ngrok URL (not localhost) for iframe checkout to work
- [ ] Subscriptions table has no `ch_...` rows with status `active` (run migration 189)
- [ ] Test full flow: subscribe → check DB → cancel → check DB → resume → check DB
- [ ] Test webhook-only path: disable localStorage (private browsing) and subscribe
- [ ] Test session-expiry path: expire session mid-checkout and verify webhook poll recovers

---

## Common Failure Modes

| Symptom | Cause | Fix |
|---|---|---|
| Payment succeeds, app doesn't update | Wrong `CREEM_WEBHOOK_SECRET` | Update Vercel env var, check Creem dashboard signing secret |
| "Subscription does not exist" on cancel | `ch_...` ID passed to Creem | Run migration 189, verify profile route prefers `sub_...` rows |
| Duplicate subscription rows | `checkout.completed` stored `ch_...` ID | Run migration 189; fixed in webhook handler |
| Inclusive collective created twice | Race condition on simultaneous grantPremium | Apply unique index from migration 189 |
| User paid but got "error" banner | Session expired during activate | Now handled gracefully — webhook poll recovers |
| Checkout modal hangs forever | Webhook never arrives | Now times out at 90s with pending message |
