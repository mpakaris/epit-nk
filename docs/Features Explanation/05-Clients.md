# Clients & Client Portal — Ügyfelek

## What it is
A personal contact book for clients, combined with a secure portal where clients can view their quotes and project progress without creating an account. Client data is always personal (never shared inside a collective) in compliance with GDPR.

## The problem it solves
Contractors store client contact details in phone contacts, WhatsApp, or paper notebooks — with no link to quotes or projects. The client module creates a single record per client that connects to all their documents, and gives the client a professional access point to review their work.

## Key functionality

### Client management
- **Contact record** — name, email, phone, address, notes.
- **Document overview** — see all surveys, quotes, and projects linked to this client in one place.
- **GDPR-safe** — client records always belong to the individual contractor (`owner_id`), never to a collective. Even in a collective workspace, clients remain personal.
- **Share across collectives** — a client record can optionally be shared (read-only) with specific collectives for reference.

### Client Portal
- **Secure link** — each client gets a unique portal URL tied to their email.
- **Quote review** — clients see sent quotes, can read all items and totals, and can accept or reject.
- **Comments** — clients can leave comments on quote sections.
- **Project diary** — clients see the diary feed of their active project (photos, notes, milestones).
- **No account required** — access via OTP email verification or a direct token link.

## Availability

| Tier | Access |
|---|---|
| Free | ❌ |
| Basic | ✅ — full client management + portal |
| Trial / Premium | ✅ |

## Routes
- `/ugyfelek` — client list
- `/ugyfelek/[id]` — client detail
- `/ugyfelek/uj` — new client form
- `/clients/[id]` — public client portal (no auth required)
- `/portal` — portal login / OTP entry
