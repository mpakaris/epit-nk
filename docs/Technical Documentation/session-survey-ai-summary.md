# Session Summary — Survey AI Context Engine + Material Pricing + Labour Rates
_Branch: Jarvis | Last updated: 2026-12-09_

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

## Key files
```
src/lib/surveyPricing.js                                          ← fetchMaterialPrices + fetchLabourRates
src/app/[locale]/felmeres/mobile/NewSurveyMobile.jsx
src/app/[locale]/felmeres/mobile/ItemsMobile.jsx                  ← SwipeToDismiss exported
src/app/[locale]/felmeres/mobile/SurveyDetailMobile.jsx
src/app/api/surveys/[id]/generate-from-voice/route.js
src/app/api/surveys/[id]/entries/[entryId]/generate-items/route.js
src/app/api/surveys/[id]/items/route.js
src/app/api/surveys/[id]/items/[itemId]/route.js
src/app/api/labour-rates/route.js
src/app/[locale]/superadmin/labour-rates/page.js
supabase/migrations/195–198_*.sql
messages/hu.json + de.json + en.json
```
