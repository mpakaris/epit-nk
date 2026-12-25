# Website Builder — Weboldalam

## What it is
A one-page public profile that contractors can publish under `okosszaki.hu/pro/[slug]`. It acts as a digital business card and service listing — built in minutes, no web design knowledge required.

## The problem it solves
Most small contractors have no online presence, or they rely on a Facebook page that is hard to control and not SEO-friendly. The website builder gives every contractor a clean, professional landing page they own, without monthly hosting costs or a web agency.

## Key functionality

- **Slug selection** — choose a custom URL slug (e.g. `okosszaki.hu/pro/kovacs-peter`).
- **Profile sections** — About, Services, Gallery, Pricing, Contact. Each section is independently editable.
- **Photo gallery** — upload photos of past work (subject to media limits by tier).
- **Contact form** — enquiry form sends leads directly to the contractor's email.
- **Lead inbox** — unread enquiries tracked in the app.
- **Publish / unpublish** — toggle the page live or hidden at any time.
- **SEO-ready** — each page has a unique URL and is indexable.

## Availability

| Tier | Access |
|---|---|
| Free | ❌ |
| Basic | ✅ |
| Trial / Premium | ✅ |

## Routes
- `/weboldalam` — website editor (authenticated)
- `/pro/[slug]` — public profile page (no auth required)
