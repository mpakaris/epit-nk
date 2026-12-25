# Document transfer to a collective

Move a personal survey, quote or project into a collective.

## Flow

- The document owner requests the transfer (`POST /api/transfer-requests`). Needs Premium.
- The collective owner accepts or rejects; the requester can withdraw.
- Seed and read-only documents cannot be transferred.
- A daily job is meant to reject requests older than 7 days and lock the document (see the cron open question in [PRICING.md](../../../PRICING.md)).

## Mobile and desktop

Revoking a pending transfer from the list is mobile only for surveys, offers and projects. Project transfer is started from the mobile project list.
