# Payments

Subscriptions through Creem. Tiers, prices and what each includes: [/PRICING.md](../../PRICING.md). Read this before touching checkout, subscription or webhook code.

## Code map

| File | Role |
|---|---|
| `src/lib/billingPlans.js` | pure rules: product → family, which tier remains, activation checks (unit tested) |
| `src/lib/billing.js` | `grantPlan`, `endPlan`: the database writes |
| `src/lib/downgradeLock.js` | locking and unlocking ([read-only rules](auth-and-permissions.md#read-only-documents)) |
| `src/lib/subscriptionOwnership.js` | is this subscription the caller's? Fails closed |
| `api/checkout`, `api/checkout/activate` | start checkout; fast activation |
| `api/webhooks/creem` | authoritative events |
| `api/subscriptions/{status,history,cancel,resume,upgrade}`, `api/billing/portal` | management |
| `api/collectives/activate` | create a paid collective from a verified add-on subscription |

## Flow

```
POST /api/checkout {productId}  → Creem checkout URL, metadata {userId, collectiveId?}
  → payment in iframe → /checkout-popup-success → parent page detects it
  → POST /api/checkout/activate {subscriptionId}
Creem → POST /api/webhooks/creem   (independent of the browser)
```

`activate` grants only what Creem's API confirms: the subscription belongs to this user, is active and is a personal plan. Otherwise it returns 402, 403, 409 or 503 (pending; the webhook will grant).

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

Cancel is always scheduled: access lasts until the period ends (`status = 'scheduled_cancel'`). Resume sets it back to `active`. Creating a new collective is blocked while Premium is scheduled to cancel.

## Environment

`CREEM_API_KEY` (a `creem_test_` prefix selects the test API; never hardcode the base URL), `CREEM_WEBHOOK_SECRET`, `NEXT_PUBLIC_CREEM_PREMIUM_PRODUCT_ID`, `NEXT_PUBLIC_CREEM_BASIC_PRODUCT_ID`, `NEXT_PUBLIC_CREEM_COLLECTIVE_{SMALL,MEDIUM,LARGE}_PRODUCT_ID`. `NEXT_PUBLIC_APP_URL` for local development behind ngrok (browse through the ngrok URL).

## Before deploying payment changes

Matching key and secret for the environment, correct webhook URL, migrations applied, `npx vitest run -c vitest.unit.config.mjs`, then subscribe → cancel → resume, and once with the browser closed (webhook only).

| Symptom | Likely cause |
|---|---|
| Paid, but nothing changes | wrong webhook secret or unknown product ID |
| "Subscription does not exist" on cancel | a `ch_` ID reached Creem |
| Basic purchase not recorded | migration 213 missing |
