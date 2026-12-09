# Quote Creation Flow — Design & Architecture

## The Problem

Contractors were dropped onto a blank form every time they needed a new quote. No guidance on what to fill in first, no shortcuts for repeat jobs, no way to reuse previous work. The result: slow quote creation, inconsistent data, and abandoned half-filled forms.

---

## The Core Insight

**A quote always starts from somewhere.** Either the contractor knows the job from memory (blank), has just measured the site (survey), or has done a similar job before (duplicate). The creation flow should reflect this — not present a generic form but ask "where are you starting from?" and pre-fill everything it can.

---

## The Four Starting Points (Step 2 — Kiindulópont)

Every new quote goes through the same Step 1 (workspace) and Step 2 (origin picker). Step 2 shows four cards, each with an info box that expands on selection:

| Key | Hungarian | Colour | Status |
|---|---|---|---|
| `blank` | Üres ajánlat | `#15181E` | Live |
| `survey` | Felmérésből | `#0A7F72` | Live |
| `duplicate` | Másol | `#C4860A` | Live |
| `ai` | AI segítségével | `#1E3A5F` | Visible — coming soon |

The AI card is intentionally visible with a "Hamarosan" badge. Tapping "Tovább" with AI selected shows an informational alert. It signals product direction without blocking the other paths.

---

## Step Structure Per Path

```
All paths → Step 1: Workspace

Blank:     1 → 2 → 3 (details)
Survey:    1 → 2 → 3 (survey picker) → 4 (details)
Duplicate: 1 → 2 → 3 (quote picker)  → 4 (details)
AI:        1 → 2 → [coming soon alert, no navigation]
```

The step counter in the header badge (`2 / 3` or `3 / 4`) updates dynamically based on the chosen path. Navigation uses a stack (`stepStack`) so Back always goes to the previous step.

---

## Survey Picker (Step 3 — Felmérésből)

- Lists all surveys sorted by `updated_at DESC` (freshest first)
- Full-page list, no sheet — search input + "show inactive" toggle
- Grouped by workspace (personal / collective)
- Selecting a survey pre-fills: title, client, location in the details step
- Sections are fetched in background immediately on selection (`GET /api/surveys/[id]`)

---

## Quote Picker (Step 3 — Másol)

- Lists all quotes sorted by `updated_at DESC`
- Search input + horizontal status filter chips: **Mind / Tervezet / Kiküldve / Elfogadva / Elutasítva**
- Each row shows: title, client name, date, status badge
- Selecting a quote pre-fills: title (with "– Másolat" suffix), client
- Sections + entries are fetched in background immediately on selection (`GET /api/quotes/[id]`)

---

## Details Step (Step 3 or 4)

**Always shown — minimum fields to create the quote:**

| Field | Required | Pre-filled from |
|---|---|---|
| Title | Yes | Survey title / "Quote – Másolat" |
| Client | No | Survey client / source quote client |

Everything else (location, VAT, dates, description, work type) is set inside QuoteDetailsView after creation. This keeps the creation flow fast.

**Survey path — Section Picker:**

A `SectionPicker` component appears below the client field showing the survey's rooms. All rooms are checked by default. The user can deselect specific rooms before creating. Only selected rooms are imported via `POST /api/quotes/[id]/import-survey` (passes `entry_ids[]` for selective import).

**Duplicate path — "Mit másolsz?" block:**

A unified container with:
- `SectionPicker` showing the source quote's sections (all checked by default, individual toggles + Mind/Egyik sem)
- Thin divider
- If the source quote has a client: client checkbox row showing the actual client name
- Client is also editable via the main client dropdown above

The two are visually unified — same container, same row style, same checkbox language — because they answer the same question: "what carries over?"

---

## Section Picker Component

Reusable across survey and duplicate paths. Props: `label`, `items[]`, `selected` (Set), `loading`, `onToggle`, `onAll`, `onNone`, `tAll`, `tNone`.

Behaviour:
- Skeleton shimmer rows while `loading = true`
- White row background = selected; translucent = deselected
- "Mind" selects all; "Egyik sem" clears all
- If no sections exist (empty source), the picker is hidden

---

## import-survey Endpoint Change

`POST /api/quotes/[id]/import-survey` now accepts an optional body:

```json
{ "entry_ids": ["uuid1", "uuid2"] }
```

If `entry_ids` is provided, only those survey rooms are imported as quote sections. If omitted, all rooms are imported (fully backward compatible). The endpoint still copies media, drawings, and flips the survey to `done` status regardless of which rooms are selected.

---

## Critical: Always Use AppContext `createQuote`

**Never call `POST /api/quotes` directly with raw `fetch`.**

`OfferDetailMobile.jsx` populates its `quote` state exclusively from AppContext's `quotes` array:

```js
const quoteData = useMemo(() => quotes.find(q => q.id === quoteId), [quotes, quoteId]);
```

Raw `fetch` bypasses AppContext — the new quote never lands in `quotes` — the detail page renders "Offer not Found" immediately on navigation.

`createQuote` from AppContext makes the same API call AND pushes the result into the local `quotes` array. Always use it:

```js
const newQuote = await createQuote({
  title, clientId, collectiveId, taxPercent, surveyId,
  workType, description, startDate, endDate, location,
});
// throws { code: 'LIMIT_REACHED', docType } on free-tier limit
```

---

## What Stays Out of the Creation Flow

- **Work items** (entries, quantities, prices) — always in QuoteDetailsView
- **Template application** — per-section in QuoteDetailsView (see `TemplateCreationForOffers.md`)
- **Location, VAT, dates, description** — QuoteDetailsView
- **Workspace switch shortcut** — removed from the details step; user uses Back

---

## Desktop

Desktop quote creation (`uj/page.js`) still uses the old linear form. Mobile was redesigned first. Desktop redesign is a future task — the same step structure applies when it's built.

---

## What's Built vs. What's Next

| Item | Status |
|---|---|
| Mobile stepper — all 3 live paths | ✅ Done |
| AI card visible (coming soon) | ✅ Done |
| Survey section picker (selective import) | ✅ Done |
| Duplicate section picker | ✅ Done |
| `import-survey` selective `entry_ids` | ✅ Done |
| AppContext `createQuote` fix | ✅ Done |
| Template apply per-section in QuoteDetailsView | ⬜ Next |
| AI quote generation pipeline | ⬜ Future |
| Desktop creation flow redesign | ⬜ Future |
