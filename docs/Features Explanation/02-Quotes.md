# Quotes — Ajánlatok

## What it is
A professional quote builder that lets contractors create, send, and track price offers to clients. Quotes are structured into sections and line items, support AI-assisted entry generation, can be linked to surveys and projects, and are delivered to clients as a PDF or interactive portal link.

## The problem it solves
Contractors write quotes in Excel or Word, attach a PDF to an email, and then lose track of whether the client accepted it. The quote module handles the full lifecycle: create → send → client responds → status tracked → linked to project.

## Key functionality

- **Sections & entries** — organise work into named sections (e.g. Plumbing, Tiling). Each section holds line items with quantity, unit, unit price, and totals.
- **AI dictation per section** — speak or type a work description; AI generates the entry list for that section.
- **Templates** — apply a saved section template to pre-fill a section with standard items.
- **Import from survey** — pull rooms and items directly from a linked survey.
- **Status flow** — Draft → Sent → Accepted / Rejected. Only owners may change status.
- **Client portal link** — share a secure link with the client; they can review, comment, and accept/reject without an account.
- **PDF export** — generate a branded PDF with all entries, totals, tax, and terms.
- **Terms & attachments** — attach a custom terms PDF to the quote.
- **Duplicate** — clone a quote as a starting point for a new offer.
- **Upload existing quotes (AI learning)** — upload old PDF/DOCX quotes; AI extracts structure and suggests templates.

## Statuses
| Status | Meaning |
|---|---|
| `draft` | Being edited; not yet sent |
| `sent` | Delivered to client |
| `accepted` | Client accepted |
| `rejected` | Client rejected |

## Availability

| Tier | Access |
|---|---|
| Free | 3 seed quotes (read-only on downgrade) |
| Basic | Unlimited; no AI dictation; 10 photos/section; templates with 5-copy limit |
| Trial / Premium | Unlimited; AI dictation; 25 photos/section; videos; unlimited templates |

## Routes
- `/ajanlatok` — quote list
- `/ajanlatok/[id]` — quote detail + section editor
- `/ajanlatok/[id]/tetelek/[sectionId]` — section item editor (mobile)
- `/ajanlatok/[id]/nyomtatas` — PDF preview + send
- `/ajanlatok/uj` — new quote wizard
