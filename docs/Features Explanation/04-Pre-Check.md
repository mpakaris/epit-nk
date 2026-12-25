# Pre-Check — Előzetes

## What it is
A digital pre-inspection form that contractors send to prospective clients before visiting the site. The client fills in answers to a set of questions; the contractor reviews responses to decide whether to take the job and what to quote.

## The problem it solves
Contractors waste time visiting sites that aren't a good fit — wrong scope, wrong budget, unrealistic timeline. A pre-check filters enquiries before an on-site visit is booked, saving 30–60 minutes per unqualified lead.

## Key functionality

- **AI-generated questions** — describe the job type (e.g. "bathroom renovation, 8 m²") and AI generates a tailored question set.
- **Custom questions** — add, remove, or reorder questions manually.
- **Share via link** — send the client a unique URL; no account required to respond.
- **Response collection** — view client answers in a structured summary.
- **Status tracking** — New / Reviewed / Accepted / Declined.
- **Email notification** — contractor is notified when the client submits.

## Availability

| Tier | Access |
|---|---|
| Free | ❌ |
| Basic | ✅ |
| Trial / Premium | ✅ |

## Routes
- `/elozetesek` — pre-check list
- `/elozetesek/[id]` — pre-check detail + response view
- `/precheck/[token]` — public client response page (no auth)
