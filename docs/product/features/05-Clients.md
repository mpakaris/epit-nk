# Clients and client portal (Ügyfelek)

A personal client book and a portal where clients see their documents.

## Client records

- Name, contact data, address, company name, tax number, notes, GDPR consent record.
- Always personal (`owner_id`). A record can be shared read-only with chosen collectives after a GDPR confirmation.
- Client detail lists the linked documents.

## Portal

- The contractor emails an invitation (`/api/clients/[id]/send-portal`).
- The client signs in at `/portal` with a one-time code sent by email. No account.
- Sees sent quotes (with PDF), accepts or rejects with a comment, sees shared invoices, labour, media and payment items.
- Message threads with the contractor.

## Mobile and desktop

Sending the portal link by email is mobile only. Message threads for contractors are on desktop.

## Known problem

There is no `/clients/[id]` portal page, although mobile offer and project screens link to it.

## Access

The gate table says Basic+, but no code enforces it. See [PRICING.md](../../../PRICING.md).

## Routes

`/ugyfelek`, `/ugyfelek/uj`, `/ugyfelek/[id]`, `/portal`, `/portal/dashboard`
