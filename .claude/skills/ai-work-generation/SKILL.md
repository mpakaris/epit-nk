---
name: ai-work-generation
description: How Epitek's AI turns a description into survey and offer lines - the product decisions, the prompts, the price list, sub-items, and how to test a change. Use when adjusting AI prompts, work items, labour rates, templates in AI context, or when the AI output is too detailed, too thin, wrongly priced or unpriced.
---

# AI work generation

The prompt text lives in the code. This file holds the reasons and the procedure; when a rule changes, change the code **and** this file in the same commit.

## What the owner wants (decided 2026-12-26)

- A **survey** is a quick overview of the work on site. An **offer** is the best possible price estimate.
- **Labour only.** No material lines; no labour/material toggle. Contractors add material by hand.
- Not too detailed: nobody knows what is behind the wall. A renovated room has **6-8 lines** (fewer for a small job, more only if the contractor names more). Two to four lines look lazy.
- **One line = one job.** Never "és", "&", "+", "/" or a comma list in a name: a joined line cannot be edited or deleted alone.
- Grouped work is the exception: one line with **sub-items** (see below).
- Prices: **quoted prices beat averages** (offers in `docs/Quotes`). A missing price stays empty; never invent one.
- It must work for any trade **without hand-written rules per trade**. Prefer data (price list rows) over prompt text.
- The long-term goal: contractors drop their own packages on site with a tap, and we learn how they write offers. The AI supplies about 80% of the lines; the user adds the rest.
- Templates by tier: Free default only, Basic 5 own, Premium unlimited (`PRICING.md`). Own templates take priority over defaults. No "save as my package" yet.

## Where it lives

| What | File |
|---|---|
| Shared rules (scope, size, joins, waterproofing, once-per-job lines, template priority) | `src/lib/labourPrompt.js` |
| Price list sent to the model, code matching, sub-items of a row | `src/lib/priceList.js` |
| Templates and past quotes as context | `src/lib/aiContext.js`, `tradeKeywords.js` |
| Quantity from room size; a typed price is never overwritten | `src/lib/aiQuantity.js` |
| Survey from a prompt, and new offer from a prompt | `src/lib/generateWorkProgram.js` (routes `surveys/[id]/generate-from-voice`, `quotes/ai-generate`) |
| AI inside a survey section | `api/surveys/[id]/entries/[entryId]/generate-items` |
| AI inside an offer section | `api/quotes/[id]/sections/[sectionId]/generate-entries` |
| Template generation | `api/sablonok/ai-generate`, `api/uploaded-quotes/generate-templates` |

A rule that must hold everywhere goes into `labourPrompt.js`, not into one route.

## Prices

The model never supplies a price. It returns a `price_code` of a `labour_rates` row; the code takes, in order: the user's own template price for the same name and unit, else that row **if the unit matches**, else empty.

To fix an unpriced or wrong price, look in this order:
1. Is there a row for the job? If not, add one in a migration (prefer a price from a real offer).
2. Is the unit right (m², fm, db, alk)? A different unit gives no price.
3. Is a vague row winning over the specific one? Set it `is_active = false`.
4. Only then add a matching rule to the prompt.

`labour_rates` changes are migrations, applied by hand in the Supabase SQL Editor (225-229 so far).

## Sub-items (groups)

- A group is an ordinary item with `steps TEXT[]` (migration 228): one name, quantity and price. Sub-items have no price. No parent/child rows: totals are summed flat in many places.
- A `labour_rates` row with `steps` is offered to the AI as one job; the steps are copied to the line.
- Users add, rename and delete sub-items in the edit sheet. The price does not change by itself.
- Every path that copies items must carry `notes` and `steps` (import from survey, duplicate, copy, AI insert). In bulk inserts pass `{ defaultToNull: false }`, or one row without steps rejects the whole batch.
- Limits and cleaning: `src/lib/itemSteps.js`.

## Testing a change

1. `npx vitest run --config vitest.unit.config.mjs` (never `npm test`).
2. Run real prompts with the test account (`.env.local`) on a phone view; the app picks mobile by user agent. Name test documents "... (Claude)" and tell the owner what was created.
3. Try at least: a bathroom plus a living room; a facade plus a roof; AI inside an existing section.
4. Check: 6-8 lines per room, no joined names, no material, unpriced lines, the right price row, no line twice.
5. Survey to offer: same lines, sections, notes and sub-items.

Cost per run is a few US cents; every call is logged in `wa_ai_usage` and shown in `/superadmin`.

## Open points

See `openTask.md` ("AI work generation", "Sub-items on work items"). Draft list of further groups: `docs/product/work-groups-draft.md`. Undecided with the owner: are list prices net or gross (the offer currently adds VAT on top).

## Screens: change both

Item display and editing exist twice (R1). A change to notes, sub-items or prices on one side goes to the other.

| | Phone | Desktop |
|---|---|---|
| Row: note, sub-items, price | `components/mobile/ItemExtras`, `ItemPriceLine` | `components/desktop/ItemExtras`, `ItemPrice` |
| Edit sub-items | `components/mobile/itemForm/StepsField` | `components/desktop/StepsField` |
| Survey item dialog | `ItemSheet` | `felmeres/[id]/desktop/SurveyItemModals` |
| Offer item dialog | `OfferItemSheet` | `ajanlatok/[id]/desktop/OfferDetailDesktop` |

The phone and desktop layouts are picked differently (user agent vs. width), so test desktop with a desktop browser and phone with a phone user agent.
