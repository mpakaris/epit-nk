# Payments

Subscriptions through Creem. Tiers, prices and what each includes: [/PRICING.md](../../PRICING.md). Read this before touching checkout, subscription or webhook code.

## Code map

| File | Role |
|---|---|
| `src/lib/billingPlans.js` | pure rules: product → family, which tier remains, activation checks (unit tested) |
| `src/lib/billing.js` | `grantPlan`, `endPlan`: the database writes |
| `src/lib/downgradeLock.js` | locking and unlocking ([read-only rules](auth-and-permissions.md#read-only-documents)) |
| `src/lib/subscriptionOwnership.js` | is this subscription the caller's? Fails closed |
| `api/checkout`, `api/checkout/confirm` | start checkout; is it paid? (`lib/checkoutConfirm.js`) |
| `hooks/useCreemCheckout.js` | the payment window, `mobile/CheckoutSheet`, `desktop/CheckoutDialog` |
| `src/lib/addonActivation.js` | the collective add-on writes, shared by webhook and confirm |
| `api/checkout/activate`, `/checkout-popup-success` | only for checkouts that return with a URL; remove after one release |
| `api/webhooks/creem` | authoritative events |
| `api/subscriptions/{status,history,cancel,resume,upgrade}`, `api/billing/portal` | management |
| `src/lib/billingCustomer.js` | which customer's portal a user may open: stored ID, then own subscription, then confirmed sign-in address |
| `api/collectives/activate` | create a paid collective from a verified add-on subscription |

## Flow

```
POST /api/checkout {productId}  → {checkoutUrl, checkoutId}, metadata {userId, collectiveId?}; no success_url
  → @creem_io/embed mount() inside our sheet or dialog
  → POST /api/checkout/confirm {checkoutId}, repeated until paid
Creem → POST /api/webhooks/creem   (independent of the browser)
```

Closing the window is not a cancel: the hook keeps asking for a minute, remembers the checkout on the device (`okos_checkout`) and checks it before starting another. Apple Pay is not available in the embed (Creem and Apple restriction); Google Pay is.

`confirm` reads the checkout and subscription from Creem. The checkout's `metadata.userId` must be the caller (no email fallback). Answers: 200 `{ok}`, 202 or 503 pending, 402 ended, 403 not yours, 409 not applicable. It never brings an ended plan back, and an add-on is applied once (its `subscriptions` row is the marker), so an old checkout cannot unfreeze a collective. The webhook alone sends the admin mail, clears grace dates and creates the inclusive collective.

## Product families

`premium`, `basic`, `addon` (collective sizes), `unknown`. `bundle` is treated as Premium. An unknown product changes nothing and the admin is emailed.

## Webhook

Fail-closed: no `CREEM_WEBHOOK_SECRET` → 500; bad HMAC-SHA256 `creem-signature` → 401 and admin email. A failed plan write returns 500 so Creem retries. The user is found by `metadata.userId`, then `creem_customer_id`, then email.

| Event | Effect |
|---|---|
| `checkout.completed` | grant personal plan; activate add-on collective |
| `subscription.active`, `.paid` | grant or renew; clear scheduled deletion and grace date |
| `subscription.update(d)` | regrant if active; change collective size |
| `subscription.canceled`, `.expired`, `.paused` | `endPlan`; add-on: freeze that collective |
| `subscription.payment_failed` | set `subscription_grace_until` (`pricing_config.payment_grace_days`) |

`endPlan` keeps the highest tier left by the other live subscription rows: ending Premium can leave Basic or an unexpired trial. Ending Basic never removes Premium. Only a full drop to Free applies the lock and freezes paid collectives.

## Subscription IDs and table

`subscriptions`: `user_id`, `creem_subscription_id`, `product_family`, `status`, `period_end`, `collective_id` (add-ons). Live statuses: `active`, `trialing`, `scheduled_cancel`, `past_due`.

Real IDs are `sub_...`; in `checkout.completed` it is nested at `payload.subscription.id`. Old rows may hold `ch_...` checkout IDs, which are never updated, so they are ignored when computing the remaining tier and the cancel route resolves the real ID. `basic` rows need migration 213.

## Cancel and resume

Cancel is always scheduled: access lasts until the period ends (`status = 'scheduled_cancel'`). Resume sets it back to `active`. Creating a new collective is blocked while Premium is scheduled to cancel. Cancelling Premium also cancels the user's paid collectives; cancelling Basic does so only when no other plan is left (`cancelCascades`). Basic's buttons: `BasicSubscriptionCard` / `BasicSubscriptionPod`, logic in `useBasicSubscription`.

## Environment

`CREEM_API_KEY` (a `creem_test_` prefix selects the test API; never hardcode the base URL), `CREEM_WEBHOOK_SECRET`, `NEXT_PUBLIC_CREEM_PREMIUM_PRODUCT_ID`, `NEXT_PUBLIC_CREEM_BASIC_PRODUCT_ID`, `NEXT_PUBLIC_CREEM_COLLECTIVE_{SMALL,MEDIUM,LARGE}_PRODUCT_ID`. `NEXT_PUBLIC_APP_URL` for local development behind ngrok (browse through the ngrok URL).

## Before deploying payment changes

Matching key and secret for the environment, correct webhook URL, migrations applied, `npx vitest run -c vitest.unit.config.mjs`, then subscribe → cancel → resume, and once with the browser closed (webhook only).

| Symptom | Likely cause |
|---|---|
| Paid, but nothing changes | wrong webhook secret or unknown product ID |
| "Subscription does not exist" on cancel | a `ch_` ID reached Creem |
| Basic purchase not recorded | migration 213 missing |
