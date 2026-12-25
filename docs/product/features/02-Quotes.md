# Quotes (Ajánlatok)

Build a price offer, send it to the client and track the answer.

## What it does

- Sections with items: quantity, unit, unit price, totals.
- Import rooms, items, photos and drawings from a survey.
- Status: `draft`, `sent`, `accepted`, `rejected`. Owner or collective owner changes it.
- Send by email; the client answers in the [client portal](05-Clients.md). Client comments and change history.
- Accepting a quote can create a project.
- Print/PDF view with a prompt for missing details.
- Custom terms PDF, duplicate, drawings, media, transfer to a collective.

## Mobile and desktop

Only on mobile:

- AI items per section (dictate or type) and AI-generated whole quote.
- Applying a template to a section.
- Product search and linked products on items.
- New offer by duplicating an existing quote.
- Client portal card; list sorting, duplicate, preview and transfer revoke.

Desktop only: client comments on offers.

## Known problem

The mobile "copy/open portal link" buttons point to `/clients/[id]`, which does not exist. The portal is `/portal`.

## Access

Creating needs Basic or higher; AI is Premium. See [PRICING.md](../../../PRICING.md).

## Routes

`/ajanlatok`, `/ajanlatok/uj`, `/ajanlatok/[id]`, `/ajanlatok/[id]/szerkesztes`, `/ajanlatok/[id]/tetelek/[sectionId]`, `/ajanlatok/[id]/nyomtatas`
