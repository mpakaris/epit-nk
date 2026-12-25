# Session Summary — Survey AI Context Engine + Material Pricing + Labour Rates
_Branch: Jarvis | Last updated: 2026-12-10_

---

## What was built

### 1. Survey Creation — NewSurveyMobile Step 4 (AI mode)
**File:** `src/app/[locale]/felmeres/mobile/NewSurveyMobile.jsx`

- Single textarea (type OR dictate) → calls `generate-from-voice`
- Multi-section support: prompt can describe multiple rooms, LLM creates one entry per room

---

### 2. generate-from-voice — LLM route (voice OR text prompt)
**File:** `src/app/api/surveys/[id]/generate-from-voice/route.js`

**Context pipeline:** userTemplates → platformTemplates (all 6 phases) → pastQuotes (personal → platform fallback)

**Prompt rules added this session:**
- Area-based labour (m²): festés, glettelés, vakolás, csempézés, burkolás, fugázás, gipszkarton, szigetelés, parketta, csiszolás
- Hourly/piece labour (h/db): vízszerelés, villanyszerelés (db!), fűtésszerelés, ajtó/ablak beépítés
- Material quantity rates baked in (MAPEI/Bekament/Knauf/Baumit)

**Price lookup on insert:** `fetchMaterialPrices()` for materials + `fetchLabourRates()` for labour — both from `src/lib/surveyPricing.js`

---

### 3. generate-items route — room-level AI
**File:** `src/app/api/surveys/[id]/entries/[entryId]/generate-items/route.js`

- Same labour unit rules added to prompt
- Same price lookup (material + labour) on insert

---

### 4. src/lib/surveyPricing.js — shared pricing module
**New file.** Used by both generation routes.

- `fetchMaterialPrices(admin, workItems)` — keyword search against `pricing_products`, median price, bag weight extraction (all data is `price_unit = 'db'`)
- `fetchLabourRates(admin, workItems)` — keyword match against `labour_rates` table, returns default rate per unit

---

### 5. Labour Rates — DB + API + Superadmin UI
**Migration:** `supabase/migrations/198_labour_rates.sql`
**API:** `src/app/api/labour-rates/route.js` (GET all active, PUT superadmin update)
**Superadmin page:** `src/app/[locale]/superadmin/labour-rates/page.js`
**Nav tile:** added to `src/app/[locale]/superadmin/page.js`

Default rates (2026 HU market, higher-end round numbers):
- Festés frissítés: 2 000 Ft/m² | Festés teljes: 3 000 Ft/m² | Alapozás: 600 Ft/m²
- Glettelés: 2 000 Ft/m² | Vakolás: 5 000 Ft/m² | Csempézés (fal): 13 000 Ft/m²
- Burkolás (padló): 12 000 Ft/m² | Fugázás: 1 200 Ft/m² | Bontás: 5 000 Ft/m²
- Gipszkarton: 8 000 Ft/m² | Parketta fektetés: 5 500 Ft/m² | Csiszolás+lakkozás: 8 000 Ft/m²
- Szigetelés: 6 500 Ft/m² | Vízszerelés: 12 000 Ft/h | Villanyszerelés: 12 000 Ft/h
- Fűtésszerelés: 12 000 Ft/h | Általános kézi: 9 000 Ft/h | Konnektor: 10 000 Ft/db
- Radiátor csere: 40 000 Ft/db | Ajtó: 30 000 Ft/db | Ablak: 30 000 Ft/db

---

### 6. DB Migrations Applied This Session

| Migration | What |
|---|---|
| 195 | `survey_entry_items.suggested_price_huf`, `is_price_estimated` |
| 196 | `survey_entry_items.pricing_product_id/name/url/image_url` |
| 197 | `survey_entry_items.suggested_unit_price_huf` (per-unit, enables formula display) |
| 198 | `labour_rates` table with seed data |

---

### 7. Item Card Design (ItemsMobile + SurveyDetailMobile)

**ItemsMobile.jsx:**
- Each item = independent rounded card, type icon (cube/wrench/truck/gear), type-colored bg, shadow, no borders
- `ProductSubCard` — white inset below material items: thumbnail + name + `qty × unit_price = ~total Ft`
- Labour/equipment items: simple price line `qty × rate = ~total` (no sub-card)
- `SwipeToDismiss` exported for reuse in SurveyDetailMobile
- `ItemSheet` — unit price input (Egységár) for labour/equipment, live total calculation

**SurveyDetailMobile.jsx:**
- Same card design inline in room cards
- Swipe-to-delete with confirmation Sheet (shows item name, red Törlés / grey Mégsem)
- Optimistic delete: `pendingDeleteIds` removes item from list + sums immediately on confirmation
- Cost summary below items: **Anyagköltség** / **Munkadíj** / **Becsült összköltség** (grand total only shown when both > 0)
- Skeleton loader (4 pulsing bars) while `detailLoading` is true and room card is open

---

### 8. Key gotchas discovered
- `pricing_products` prices EVERYTHING as `price_unit = 'db'` — must extract kg/l from product name string
- Two-word keywords often fail DB search → retry with first word only
- Labour rates in `labour_rates` use `TEXT[]` keywords array — match with `.some(kw => desc.includes(kw))`

---

---

## Session 2 — 2026-12-10: Quality, Pricing & Model Upgrades

### 1. Live state update fix — items not appearing after dictation
**Files:** `SurveyDetailMobile.jsx`, `surveyActions.js`, `generate-items/route.js`

- **Root cause A:** Items generated with `is_confirmed: false` (AI suggestions) were filtered out by RoomCard's `it.is_confirmed` filter. Fix: when `deltaPrompt` is set (user explicitly typed/spoke), all items now get `is_confirmed: true`.
- **Root cause B:** `setSurveyItemsBySurvey` state update wasn't guaranteed to propagate before the overlay closed. Fix: `handleRoomTranscript` now awaits `fetchSurveyMedia(id)` after generation, ensuring state is synced from DB before `setStatus('done')`.
- **Pending badge:** RoomCard now shows a "X javaslat" amber badge when unconfirmed (AI-only suggestion) items exist, so the user knows to tap through to review them.

---

### 2. Labour rate fallback — two-tier by context
**File:** `src/lib/surveyPricing.js`

Replaced flat fallback with keyword-detected two-tier system:

| Unit | No trade signal | Trade/heavy signal |
|---|---|---|
| `h` | 9 000 Ft | 12 000 Ft (villany/víz/fűtés/gáz detected) |
| `m²` | 3 000 Ft | 7 500 Ft (csempe/bontás/gipszkarton/parketta detected) |
| `db` | 12 000 Ft | 30 000 Ft (radiátor/ajtó/ablak/kazán detected) |
| `m` | 2 500 Ft | — |
| `nap` | 60 000 Ft | — |

Also fixed silent bug: previously `if (!rates?.length) return results` meant fallback never ran when `labour_rates` table was empty.

---

### 3. Material product search — vector embeddings
**File:** `src/lib/surveyPricing.js`

`fetchMaterialPrices` now uses `pricing_vector_search` RPC (which already existed with 512-dim embeddings on `pricing_products`) instead of brittle keyword regex. Flow:
1. Batch-embed all material descriptions in one API call (`text-embedding-3-small`)
2. Parallel `pricing_vector_search` per item (cosine distance threshold 0.45, top 10)
3. `normaliseToPerUnit` handles unit conversion — including new **db→m² panel conversion** using sheet dimensions parsed from product name (e.g. "12.5x1200x2750" → 3.3 m²/sheet)
4. Keyword search kept as fallback if embed fails

This fixes the "Rigips gipszkartonlap" vs "Gipszkarton lap" mismatch — semantic search handles brand prefixes, compound vs separate words, unit variations.

---

### 4. fill-entry improvements
**File:** `src/app/api/surveys/[id]/entries/[entryId]/fill-entry/route.js`

- Added `size_m2` to extracted fields (e.g. "30 négyzetméteres szoba" → `size_m2: 30`)
- Added disambiguation: `width_m`/`length_m` = ROOM dimensions only, not wall/partition dimensions
- Added `door_count` extraction from renovation descriptions
- Entry PATCH route (`entries/[entryId]/route.js`) now accepts `size_m2` directly
- `handleRoomTranscript` forwards `size_m2` from fill-entry to `updateSurveyEntry`

---

### 5. generate-items prompt improvements
**File:** `src/app/api/surveys/[id]/entries/[entryId]/generate-items/route.js`

- **Rule 7 (explicit dimensions):** When user states explicit area/quantity ("összesen 36 m²"), LLM must use `basis:"fixed"` with that value — not compute from room dims. "összesen" = already the total, never halve it.
- **Rule 8 (partition wall painting):** For rooms with a new partition, TWO painting items — existing walls (`basis:"paint_area"`) + new partition (`basis:"fixed"`).
- **Rule 9 (demolition context):** Bontás only when materials are actually being removed. Infer from keywords: "leverem", "kibontás", "eltávolítás" = bontás; "új", "felépítés", "fektetés meglévőre" = no demolition. Basis depends on what's demolished (floor/wall/total).
- **Gipszkarton table:** Added profil/keret and csavar items (missing "attachment" products).
- **Hulladék:** Changed from `1 nap` → `3 h`. Takarítás `2 h`.
- **Max items:** Raised from 10 → 30 (with note to use full capacity for complex rooms).
- **maxTokens:** Raised to 16 000 to accommodate 30-item JSON output.

---

### 6. Model upgrades
**Files:** `generate-items/route.js`, `generate-from-voice/route.js`, `fill-entry/route.js`, `src/lib/aiService.js`

| Route | Before | After |
|---|---|---|
| Level 1 — `generate-from-voice` | gpt-4o | **o3** |
| Level 2a — `fill-entry` | gpt-4o | **gpt-4.1** |
| Level 2b — `generate-items` | gpt-4o | **o3** |

`aiService.js` updated to auto-detect reasoning models (o1/o3/o4 prefix): drops `temperature`, uses `max_completion_tokens` instead of `max_tokens`.

Quality improvement observed with o3: correct door unit (2 db instead of 6h), two painting items split correctly, no bogus full-room demolition, electrical work inferred from "körök kettéosztása", product matches improved.

---

### 7. AI cost tracking — per-model rates
**Migration:** `supabase/migrations/199_ai_rates_per_model.sql`

Added specific rows for o3, gpt-4.1, gpt-4.1-mini, gpt-4o, gpt-4o-mini, text-embedding-3-small. Previously all models fell back to gpt-6-luna rates ($0.10/$0.50 per 1M) — giving incorrect cost logs. Real o3 cost: ~$0.061/call (not $0.0037 as logged).

---

### 8. Product pricing toggle — per-request
**Files:** `SurveyDetailMobile.jsx` (RoomCard), `surveyActions.js`, `generate-items/route.js`, locale files

Toggle inside the prompt sheet (OFF by default, resets after each submit):
- OFF → `fetchMaterialPrices` skipped entirely, labour-only output
- ON → full material + labour pricing with vector search

Rationale: Hungarian KATA contractors can only invoice labour. The survey estimate with materials is for the client's information only. Later in `/ajanlatok`, they can strip materials for the actual invoice.

---

### 9. ItemSheet — product price linking fix
**File:** `ItemsMobile.jsx`

When a product is selected from search in ItemSheet, `price_brutto` is now set as `unitPrice` state. `buildFields()` now includes `suggested_unit_price_huf`, `suggested_price_huf`, `is_price_estimated` for material items when a product is linked. Previously product linking did not update the item's price.

---

---

## Session 3 — 2026-12-10: UX polish + Cost pod

### 1. voice_notes cache bug fix — transcripts not showing on detail page
**File:** `src/app/[locale]/felmeres/mobile/NewSurveyMobile.jsx`

**Root cause:** `handleGenerate` used a raw `fetch` PATCH to save `voice_notes` to the survey before calling `generate-from-voice`. This updated the DB but left the AppContext `surveys` cache stale (the survey had been added by `createSurvey` with empty `voice_notes`). When the detail page loaded it found the survey in cache via `surveys.find(s => s.id === id)` and used that stale version — the transcript pod rendered nothing.

**Fix:** Replaced the raw `fetch` PATCH with `updateSurvey(aiSurveyId, { voice_notes: note })` from AppContext, which both PATCHes the DB and updates `setSurveys(prev => prev.map(...))` with the returned survey. The transcript pod now shows the AI-creation prompt immediately on the detail page.

---

### 2. RoomCard open/close animation
**File:** `src/app/[locale]/felmeres/mobile/SurveyDetailMobile.jsx`

Replaced the `{isOpen && (...)}` conditional render on `RoomCard` with the existing `pod-anim` CSS grid utility (same pattern as `SectionPod` / `InfoPod`). The body now slides open/closed at 280 ms cubic-bezier — consistent with all other pods.

Pattern used:
```jsx
<div className={`pod-anim${isOpen ? ' open' : ''}`}>
  <div>  {/* bare div — overflow clip, no styles */}
    <div style={{ padding: '0 14px 14px', ... }}>
      {children}
    </div>
  </div>
</div>
```

---

### 3. Cost estimate pod
**File:** `src/app/[locale]/felmeres/mobile/SurveyDetailMobile.jsx`

Added a "Költségbecslés" `SectionPod` as **pod position 2** (before Sections & Items, after General).

- Two cards side-by-side in a `grid 1fr 1fr` layout
- **Munkadíj** card (orange wrench icon) — sums all `entry_type !== 'material'` items
- **Anyagköltség** card (blue box icon) — sums all `entry_type === 'material'` items
- Always visible — shows `0 Ft` in muted grey (`#B0ABA4`) when no prices exist
- Totals clamped with `Math.max(0, ...)` — no minus signs possible
- Reads from `surveyItemsBySurvey[id]` (already in AppContext, no extra fetch)
- i18n keys: `costPodTitle`, `costLabourLabel`, `costMaterialLabel` in all 3 locale files

---

## What still needs to be done — NEXT AGENT

### PRIORITY 1: Soft delete on survey_entry_items + Section diktálás as delta prompt

**Context:** Currently items are hard-deleted. When the user swipes-to-delete an item and then uses the section's "Diktálás" button to generate more items, the AI can re-introduce the deleted item because there's no memory of what was explicitly removed.

**Thing 1 — Soft delete:**
- Migration: `ADD COLUMN deleted_at TIMESTAMPTZ DEFAULT NULL` to `survey_entry_items`
- Update all delete calls to `.update({ deleted_at: new Date().toISOString() })` instead of `.delete()`
- Update all list queries to filter `.is('deleted_at', null)`
- Affected routes: `src/app/api/surveys/[id]/items/[itemId]/route.js` (DELETE handler), `src/app/api/surveys/[id]/items/route.js` (GET handler)
- Affected context: `src/context/actions/surveyActions.js` `deleteSurveyItem` function
- SurveyDetailMobile `onDeleteItem` already calls `deleteSurveyItem` — no change needed there

**Thing 2 — Section diktálás becomes a delta prompt (voice OR text):**

The "Diktálás" button on each room card in SurveyDetailMobile currently opens AudioRecorder only. It should become a combined prompt input (same pattern as NewSurveyMobile step 4 — textarea + mic button) that calls `generate-items` route.

Behavior:
- **No items in section:** generates full work program (current behavior)
- **Has items:** AI sees existing confirmed items (dedup) + soft-deleted item descriptions ("do NOT re-add") + user's delta prompt → appends only new items

Changes needed to `generate-items/route.js`:
1. `fetchExistingItems` already fetches confirmed items for deduplication — keep this
2. Add `fetchDeletedItems(admin, surveyId, entryId)` — selects `description` where `deleted_at IS NOT NULL`
3. Add deleted items to the prompt as a new block: `"Ezeket a tételeket a felhasználó szándékosan törölte — NE add vissza őket:\n- Régi csempe eltávolítása\n- ..."`

Changes needed to SurveyDetailMobile.jsx RoomCard:
- Replace the dictate-only button with a small prompt input area (collapsed by default, expand on tap or mic press)
- On submit (voice or text): call `generate-items` route with the transcript/text as the entry description delta
- Current `handleRoomTranscript` function in `SurveyDetailMobileInner` already does the right thing — just needs the UI to also accept text input

### PRIORITY 2: Quote generation from Survey
User explicitly said: "once we nail /survey, we go to /quote"
- Survey items → Quote line items (mapping by entry_type)
- Prices already computed → pre-fill quote entry unit prices
- Apply platform templates to quote sections

### PRIORITY 3: Price editing UX
When user swaps a product in ItemSheet, `suggested_price_huf` should auto-recalculate from the new product's price × quantity. Currently requires manual edit.

---

## Architecture quick reference

```
NewSurvey (step 4) / Section diktálás
  → POST generate-from-voice (multi-section) OR generate-items (single room)
       context: templates + pastQuotes + existing items (dedup) + deleted items (avoid)
       price lookup: fetchMaterialPrices() + fetchLabourRates() from surveyPricing.js
       inserts: survey_entry_items with suggested_*_price_huf + pricing_product_* + labour rate

UI:
  ItemsMobile: card-based, SwipeToDismiss for pending, ProductSubCard for materials
  SurveyDetailMobile: same cards, swipe-to-delete with confirm sheet, cost summary
  Superadmin /labour-rates: edit default rates, toggle active/inactive
```

---

## Session 4 — 2026-12-10: Quote AI pipeline + product search overhaul

### 1. Shared work-program service
**File:** `src/lib/generateWorkProgram.js` (new)

Extracted the survey `generate-from-voice` pipeline into a shared service. Both survey and quote generation now call `generateWorkProgram(admin, { text, userId, labourOnly, openaiKey })`. Returns structured `{ entries: [...] }` with priced items. `generate-from-voice` now delegates to it; `ai-generate` route replaced its 3-level gpt-4o-mini pipeline with this.

### 2. Quote AI creation flow (OfferNewMobile)
- Step order aligned to survey: workspace → mode → title/client → AI describe → generate
- ai-describe step: tall textarea with mic button inside (bottom-right), Labour/Material toggle, generating Sheet overlay
- `aiLabourOnly` state wired through to `ai-generate` API

### 3. Survey import into quote — fixed
**Root cause:** `POST /api/quotes` auto-creates a "Általános tételek és költségek" placeholder section for every new quote. `import-survey` has an early-return guard ("skip if sections already exist") → it always skipped. Fix: skip placeholder creation when `survey_id` is present. Also: `import-survey` now maps `suggested_unit_price_huf → unit_price` and `suggested_price_huf → amount_huf`.

### 4. Product matching — LLM validation (biggest fix)
**File:** `src/lib/surveyPricing.js`

**Problem:** Vector search alone returns wrong products ("csemperagasztó" → WC paper holder) because embedding space groups all bathroom products together.

**Architecture:**
1. Batch-embed all material items (one API call)
2. Per item: parallel vector search (10 candidates) + keyword text search (10 candidates), deduplicated
3. **gpt-4.1-mini picks the correct product** from up to 12 candidates, or returns -1 (none fit)

This was the architecture the old `ai-generate` route had — we removed it during refactor, now it's back as a shared service for both survey and quote.

**Also fixed:**
- `normaliseToPerUnit`: when db-priced product has no weight in name (can't derive kg price), link product anyway with `unitPrice=null` — image+name shown, price shown as `—`
- Migration 200: `package_size_kg` + `package_size_l` columns on `pricing_products`, backfilled via Postgres `regexp_match` on existing names
- `entry_type: "transport"` added to prompt JSON spec; hulladék elszállítás now purple not blue

### 5. Quote item card design — unified with survey
**File:** `src/app/[locale]/ajanlatok/mobile/OfferItemsMobile.jsx`

`EntryRow` rewritten to exactly match survey's `ItemRow`: same colour tokens (labour=orange not green), same 36×36 icon chips with TypeIcon (wrench/box/gear/truck), same card shape with coloured bg + shadow, same ProductSubCard with image + name + qty×price formula.

### 6. Auto-import survey sections into quote detail
Both `OfferDetailMobile` and `OfferDetailDesktop` now auto-call `import-survey` on first open when `sections.length === 0 && quote.survey_id` — fixes existing quotes that were created before the import-survey flow was fixed.

---

## Key files
```
src/lib/generateWorkProgram.js                                    ← shared o3 work-program pipeline (NEW)
src/lib/surveyPricing.js                                          ← fetchMaterialPrices (vector+keyword+LLM) + fetchLabourRates
src/app/[locale]/felmeres/mobile/NewSurveyMobile.jsx
src/app/[locale]/felmeres/mobile/ItemsMobile.jsx                  ← SwipeToDismiss exported
src/app/[locale]/felmeres/mobile/SurveyDetailMobile.jsx
src/app/[locale]/ajanlatok/mobile/OfferNewMobile.jsx              ← AI describe step + toggle
src/app/[locale]/ajanlatok/mobile/OfferDetailMobile.jsx           ← auto-import, delete sheet
src/app/[locale]/ajanlatok/mobile/OfferItemsMobile.jsx            ← EntryRow matches survey ItemRow design
src/app/[locale]/ajanlatok/[id]/desktop/OfferDetailDesktop.jsx    ← auto-import
src/app/[locale]/ajanlatok/uj/page.js                             ← uses import-survey instead of loop
src/app/api/quotes/route.js                                        ← skip placeholder section when survey_id
src/app/api/quotes/ai-generate/route.js                           ← o3 pipeline via generateWorkProgram
src/app/api/quotes/[id]/import-survey/route.js                    ← maps prices, product fields
src/app/api/surveys/[id]/generate-from-voice/route.js             ← delegates to generateWorkProgram
src/app/api/surveys/[id]/entries/[entryId]/generate-items/route.js
src/app/api/surveys/[id]/items/route.js
src/app/api/labour-rates/route.js
src/app/[locale]/superadmin/labour-rates/page.js
supabase/migrations/195–200_*.sql
messages/hu.json + de.json + en.json
```
