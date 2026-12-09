# Session Summary — Survey AI Context Engine
_Branch: Jarvis | Date: 2026-12-09_

---

## What was built this session

### 1. Survey Creation — NewSurveyMobile Step 4 (AI mode)
**File:** `src/app/[locale]/felmeres/mobile/NewSurveyMobile.jsx`

- Replaced multi-note voice recording list with a **single textarea** (type OR dictate)
- Mic button in bottom-right of textarea appends transcript to field (like pre-check Step 3)
- Generate button saves textarea content as one voice_note, then calls `generate-from-voice`
- Removed: voiceNotes[], editingNote, editText state + edit recording sheet
- Added: aiText string state, handleAddRecording appends to aiText

---

### 2. generate-from-voice — 3-Layer Context + Phase Prompting
**File:** `src/app/api/surveys/[id]/generate-from-voice/route.js`

**Context pipeline (all graceful fallbacks):**
1. `fetchUserTemplateContext` — user's own templates
2. `fetchPlatformTemplateContext` — platform templates matched by TRADE_KEYWORDS regex; presents all 6 phases (bontas/terulet_elokezes/aljzat_elokezes/fo_munka/befejezas/takaritas) in construction order
3. `fetchPastQuoteContext` — vector search: personal quotes first; if none → `uploaded_quotes_trade_search` (platform community quotes fallback)

**Prompt improvements:**
- Construction phase mindset: bontás → csőcsere → faljavítás → vízszigetelés → csempézés → szerelvények → takarítás
- Wall area formula: assume square room if no W/L (side=√area), assume 3m height if none
- Ceiling included in painting: (fal + mennyezet) × rate
- Grouping rule: "Új WC+mosdó+csaptelep+zuhany = EGY labour tétel (8h), not 4 items"
- Null quantity fallback: `quantity: item.quantity ?? 1` — nothing ever blank
- **Material rates from KB** (MAPEI/Bekament/Knauf/Baumit):
  - Csemperagasztó (30×60): 5 kg/m²
  - Fugázóanyag (30×60, 2mm): 0.2 kg/m²
  - Vízszigetelő (Mapelastic, 2 layers): 2.4 kg/m² floor only, unit: kg
  - Festék (2 réteg): 0.3 l/m² | Alapozó: 0.15 l/m²
  - Glett (simítás): 0.5 kg/m² | Glett (teljes): 2.0 kg/m²
  - Gipsz vakolat (1.5cm): 22 kg/m² | Parketta ragasztó: 0.6 kg/m²

---

### 3. generate-items — basis/rate Local Computation
**File:** `src/app/api/surveys/[id]/entries/[entryId]/generate-items/route.js`

**Key architectural change:** AI returns `basis` + `rate`, app computes quantity locally.
```js
computeQty("total_area", 5.0) → dims.total_area × 5.0 = exact kg
```
AI never does arithmetic — eliminates hallucinated quantities.

**6 dimension bases** (with fallbacks):
- `floor_area` = area (or √area × √area if no dims)
- `wall_area` = perim × effH − windows×1.5 − doors×2 (effH = h || 3.0m)
- `ceiling_area` = area (ceiling ≈ floor plan)
- `paint_area` = wall_area + ceiling_area ← painting
- `total_area` = floor_area + wall_area ← full tile
- `fixed` = rate is the quantity directly

**Context pipeline:**
1. `fetchExistingItems` — dedup against confirmed items
2. `fetchPastQuoteContext` — personal RAG → platform trade fallback
3. `fetchTemplateContext` — TRADE_KEYWORDS detection → all 6 template phases

**Response format** (new):
```json
{ "work_program": [{ "phase", "description", "entry_type", "unit", "basis", "rate", "explicit" }] }
```
`explicit: true` → `is_confirmed: true` | `explicit: false` → pending for user review

---

### 4. ItemsMobile.jsx — Holistic Pending Items UI
**File:** `src/app/[locale]/felmeres/mobile/ItemsMobile.jsx`

- **SwipeToDismiss** wrapper — swipe left reveals red trash, auto-dismiss past 110px
- **PendingItemRow** — teal dashed border (`#F0FAF9` bg), sparkle icon, green ✓ accept button
- **Holistic view** (when pending items exist): flat list sorted by sort_order, confirmed + pending interleaved, Accept All / Dismiss All banner
- **Grouped pods view** (no pending): existing collapsible pods by type, unchanged
- **Mic button** wired (was "coming soon") — triggers AudioRecorder directly

---

### 5. SurveyDetailMobile.jsx — Type-Colored Item Rows
**File:** `src/app/[locale]/felmeres/mobile/SurveyDetailMobile.jsx`

- Removed hardcoded teal dot (`background: '#0A7F72'`)
- Each row: `background = ITEM_TYPE_BG[entry_type]` (blue=material, orange=labour, etc.)
- Quantity text: `color = ITEM_TYPE_FG[entry_type]`
- Added `ITEM_TYPE_BG` + `ITEM_TYPE_FG` constants inline

---

## What still needs to be done

### PRIORITY 1: Pricing feature (±20% on-the-spot estimate)
The user's core business ask: contractors want to give a rough price estimate on-site.

**Plan:**
- Add `suggested_unit_price_huf` to `generate-items` work_program items (material price from Bauhaus KB + labour rate from uploaded quotes)
- The dc scripts (`dc-extract-local.mjs`, `dc-embed.mjs`) already scrape Bauhaus/Weber prices and embed them
- Query `POST /api/knowledge-base/search` for current material prices during generation
- Add `labour_rate_huf` from uploaded quotes similarity search
- Show in ItemsMobile as "becsült ár: X Ft" per item, faded/editable
- Total estimate shown at bottom of section

**Implementation touch points:**
- `generate-items/route.js` — add price lookup, include in response
- `ItemsMobile.jsx` — show price column in ItemRow and PendingItemRow
- New translation keys for price display

### PRIORITY 2: Quote generation from Survey
User explicitly said: "once we nail /survey, we go to /quote"

- Survey items → Quote line items (mapping by entry_type)
- Apply platform templates to quote sections
- AI-assisted quote from survey data with pricing

### PRIORITY 3: Perfect item interleaving
Currently pending items appear after all confirmed items (not perfectly interleaved).
Future: assign fractional sort_orders based on AI's complete_section order.
Not blocking — holistic flat list is good enough for v1.

### MINOR: generate-from-voice still uses AI arithmetic
Unlike `generate-items` (which uses local `computeQty`), `generate-from-voice` still asks the AI to calculate quantities. The AI mostly gets it right now but could drift. Future: also apply basis/rate approach here by extracting room dimensions from voice transcript before calling the AI.

---

## Architecture quick reference

```
NewSurveyMobile (step 4 AI)
  → textarea + mic → aiText
  → PATCH voice_notes → POST generate-from-voice
       context: userTemplates + platformTemplates(all phases) + pastQuotes(personal→platform fallback)
       prompt: construction phases + material rates from KB
       result: entries[] with items[], quantity computed by AI

ItemsMobile (?mode=dictate or ?mode=ai)
  → AudioRecorder / direct → handleTranscript / handleGenerateDirect
  → POST generate-items/[entryId]
       context: existingItems(dedup) + pastQuotes(personal→platform) + templateContext(all phases)
       prompt: construction phases + basis/rate table
       AI returns: work_program[{basis, rate, explicit}]
       App computes: computeQty(basis, rate) → deterministic quantity
       explicit:true → is_confirmed:true | explicit:false → pending (swipe/accept UI)
```

## Key files changed this session
```
src/app/[locale]/felmeres/mobile/NewSurveyMobile.jsx
src/app/[locale]/felmeres/mobile/ItemsMobile.jsx
src/app/[locale]/felmeres/mobile/SurveyDetailMobile.jsx
src/app/api/surveys/[id]/generate-from-voice/route.js
src/app/api/surveys/[id]/entries/[entryId]/generate-items/route.js
messages/hu.json (aiDescriptionHint, aiDescriptionPlaceholder)
messages/de.json (same)
messages/en.json (same)
```
