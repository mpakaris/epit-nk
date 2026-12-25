# Projects — Projektek

## What it is
A lightweight project management module for tracking active jobs: costs, labour, diary entries, payment milestones, and team members. Designed for a contractor who runs 1–10 simultaneous jobs and needs a single place to see where money is going.

## The problem it solves
Contractors manage jobs via phone calls and WhatsApp. There is no central record of what was spent, who worked, and whether the client has paid. The project module creates a simple operational record — not a full PM suite, but enough to stay on top of a job.

## Key functionality

- **Cost tracking** — log invoices and expenses against the project. See total spent vs. quote value with a progress bar.
- **Labour entries** — record hours worked by team members. Linked to labour rates for cost calculation.
- **Diary** — chronological feed of notes, photos, and updates. Shareable with the client via a portal link.
- **Payment plan** — define milestone payments; mark each as due / paid.
- **Team** — assign collective members to a project. Contributors can add costs and diary entries.
- **Client portal link** — share read-only project progress with the client.
- **Linked survey & quote** — a project can be linked to the quote that created it; budget vs. spend comparison is automatic.
- **Burndown chart** — visual of cumulative spend over time vs. budget.
- **Status** — Open / Closed. Closed projects remain readable but no new entries.

## Availability

| Tier | Access |
|---|---|
| Free | 3 seed projects (read-only on downgrade) |
| Basic | Unlimited; no AI; 10 photos/section |
| Trial / Premium | Unlimited; AI; 25 photos/section; videos |

## Routes
- `/projektek` — project list
- `/projektek/[id]` — project detail (costs, diary, payment plan, portal)
- `/projektek/uj` — new project
