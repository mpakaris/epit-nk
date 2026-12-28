# Website builder (Weboldalam)

A one-page public profile at `/pro/[slug]`.

## What it does

- Choose a trade and a slug; publish or unpublish.
- Sections that can be switched on and edited, among them hero, about, services, gallery, pricing, certifications, testimonials, FAQ, service area and contact.
- Image library and uploads.
- The contact form is always shown. Each enquiry is stored and **emailed to the owner** (reply goes to the visitor); no screen lists them yet. A published page can be taken offline again.
- Premium pages show more (8 instead of 3 services, extra header image).

## Mobile and desktop

Changing the slug after creation is not available on desktop. The website QR code is desktop only.

## Access

Editor needs Basic or higher (checked in the UI only). See [PRICING.md](../../../PRICING.md).

## Pre-Check in 5 minutes (Premium)

After sending the contact form, the visitor can describe the job (500 characters, background for the AI only), answer 10 questions and add photos or video on `/precheck/[token]`. The owner gets a project card, the pre-check and the usual mail.

- Offered only if the owner's plan has `pre_check`; limit per day in `lib/websitePreCheck.js` ([PRICING.md](../../../PRICING.md)).
- One enquiry starts one pre-check (`pre_checks.website_lead_id`, migration 232). Unfinished ones are not listed.
- A hidden field drops bot submissions. There is no captcha.

## Routes

`/weboldalam`, `/pro/[slug]`
