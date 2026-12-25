# Projects (Projektek)

Costs, labour, diary and payments of a running job.

## What it does

- Expenses and invoices with photo upload and OCR/AI reading; section cost splits.
- Labour entries, priced with labour rates.
- Contributor invoices can need approval by the owner or admin; paid/unpaid state.
- Send an expense invoice or a payment request to the client by email.
- Payment plan with attached files.
- Diary with notes and photos; public diary feed at `/p/[token]` with share tokens that can expire.
- Rooms, which can be synced from the quote. Team members on collective projects.
- Spend compared with the quote value, burndown chart, history.
- Status: active, paused, closed. A change needs a reason. Closed projects reject new invoices.

## Mobile and desktop

Only on mobile: approve contributor invoices, paid/unpaid toggle, send invoice to client, list filters (paused, closed, expired), sorting, transfer to collective and retract.
Desktop only: client messages tab.

## Known problem

Mobile portal link buttons point to the non-existent `/clients/[id]`.

## Access

Creating needs Basic or higher. See [PRICING.md](../../../PRICING.md).

## Routes

`/projektek`, `/projektek/uj`, `/projektek/[id]`, `/projektek/[id]/szerkesztes`, `/projektek/[id]/naplo/[entryId]`, `/naplo/[id]`, `/p/[token]`
