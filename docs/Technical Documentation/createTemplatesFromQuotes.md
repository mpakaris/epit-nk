# Template Generation from Uploaded Quotes

**Last updated:** 2026-12-12 (session 3)
**Status:** Phase 1 complete. Upload pipeline, generation, and UI all working with multi-format support, R2 storage, structured extraction, and usage tracking foundation. Limits raised for multi-year full-history uploads.
**Route:** `POST /api/uploaded-quotes/generate-templates`
**Model:** `gpt-6.2-sol` via Responses API
**Trigger:** "Sablonok generálása" button in AI Sablon Generátor panel (My Templates tab, mobile)

---

## Product Vision

Contractors repeat the same types of work across dozens of quotes. Instead of rebuilding each quote from scratch, the system learns from their past quotes and generates reusable templates. The LLM goal is **80% pre-fill** — not 100%. The user always reviews and adjusts manually. The remaining 20% is intentional: job-specific details, one-off conditions, and the contractor's judgment.

The templates then feed:
1. **LLM-Survey generation** — when a contractor describes a job, the AI pre-fills a survey using the right template
2. **LLM-Quote creation** — the AI generates a quote using the template as the backbone, with pricing already embedded

---

## Architecture

### Three-layer design

```
uploaded_quotes           → Historical knowledge (immutable raw docs + structured extraction)
templates                 → Operational knowledge (AI-generated or manual, editable)
template_usage_events     → Behavioural signal (which templates used, in which quotes, what trade)
```

Historical offers are **never modified** after upload. Structured knowledge (`templates`, `template_entries`) is derived from them. The LLM never overwrites a template directly — it always proposes, the contractor decides.

### Two output categories

Every generation run produces exactly two types of templates:

**1. Általános sablonok** (`is_general: true`, `trade: 'általános'`)
Work phases that appear across **multiple different trades** — e.g. site prep, pressure test (shows up for vízszerelő, fűtésszerelő, gázszerelő), system commissioning, documentation. Multiple general templates allowed if distinct clusters exist.

**2. Szakma sablonok** (`is_general: false`, `trade: 'vízszerelő'` etc.)
Trade-specific recurring work sequences — the typical job for that contractor in that trade. Minimum 2 quotes from the same trade required as evidence.

---

## Database Schema

### `uploaded_quotes` (migration 194 + 209)

```sql
CREATE TABLE public.uploaded_quotes (
  id                UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id          UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  file_name         TEXT        NOT NULL,
  trade             TEXT,               -- from structured_items.trade (LLM), fallback: keyword match
  content           TEXT,               -- full extracted text
  content_embedding vector(512),        -- text-embedding-3-small, 512 dims, first 8000 chars
  r2_key            TEXT,               -- R2 object key for original file (migration 209)
  file_format       TEXT,               -- 'pdf_digital' | 'pdf_scanned' | 'docx' | 'image' (migration 209)
  structured_items  JSONB,              -- [{original_text, normalized_text, section, quantity, unit, unit_price, total_price}] (migration 209)
  uploaded_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

Two pgvector search functions:
- `uploaded_quotes_personal_search(owner_id, embedding, count)` — user's own quotes
- `uploaded_quotes_trade_search(trade, embedding, count, exclude_owner)` — cross-user benchmarking (Phase 3)

### `templates` (migration 161 + 208)

Additional columns added in migration 208:
```sql
source      TEXT NOT NULL DEFAULT 'manual'  -- 'manual' | 'ai_generated' | 'duplicated'
is_general  BOOLEAN NOT NULL DEFAULT FALSE
quote_count INTEGER DEFAULT NULL            -- how many uploaded quotes backed this template
```

`template_entries.section` is `NOT NULL DEFAULT 'fo_munka'`. AI-generated templates set all entries to `'fo_munka'` — sections are only meaningful for platform templates and manually-structured user templates. The UI detects `source === 'ai_generated'` and renders a flat list instead of section pods.

### `template_usage_events` (migration 210)

```sql
CREATE TABLE public.template_usage_events (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id     UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  template_id  UUID        NOT NULL REFERENCES public.templates(id) ON DELETE CASCADE,
  quote_id     UUID        REFERENCES public.quotes(id) ON DELETE SET NULL,
  trade        TEXT,       -- denormalized from template at time of use
  event_type   TEXT        NOT NULL DEFAULT 'applied',
  details      JSONB,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

Fires on every `POST /api/quotes/[id]/sections/[sectionId]/apply-template` call. Powers future analytics: "which trade do you quote most, where do you earn most."

---

## Upload Pipeline

### Supported formats (migration 209 + `src/lib/documentExtract.js`)

| Format | Detection | Extraction method |
|---|---|---|
| Digital PDF | `.pdf` + text found | `pdfjs-dist` legacy build |
| Scanned PDF | `.pdf` + empty/sparse text | `gpt-5.2` Responses API (`input_file` — sends full PDF) |
| DOCX / DOC | `.docx` / `.doc` / `application/msword` | `mammoth` npm package |
| Image | `.jpg` `.jpeg` `.png` `.webp` `.heic` `.heif` | `gpt-4.1-mini` vision (Chat Completions), resized to 2000px via `sharp` |

**Critical pdfjs note:** `pdf-parse` v2 has no default export and cannot be used. `pdfjs-dist` legacy build requires explicit `GlobalWorkerOptions.workerSrc` set to absolute path.

**HEIC:** Sharp handles HEIC → JPEG conversion before sending to vision model. If sharp HEIC support unavailable, falls back to sending as-is.

### Per-file pipeline (`POST /api/uploaded-quotes`)

```
1. Validate type (ACCEPTED_MIME / ACCEPTED_EXT) + size (10 MB max)
2. Upload original to R2:  uploaded-quotes/{userId}/{timestamp}-{random}.{ext}
3. Extract text via documentExtract.extractDocumentText(buffer, mimeType, fileName)
   → returns { text, format, error? }
4. Run structured extraction: openaiChat(gpt-4.1-mini, STRUCTURE_SYSTEM, rawText)
   → returns { trade, project_type, labour_items: [{original_text, normalized_text, section, quantity, unit, unit_price, total_price}] }
5. Trade detection: structured_items.trade → keyword fallback (TRADE_KEYWORDS)
6. Embed: openaiEmbed(text[0..8000]) → 512-dim vector
7. INSERT uploaded_quotes with owner_id, r2_key, file_format, structured_items, content_embedding
```

Rate limit: 40/h/user. Max batch: **40 files per request** (raised from 20 to support full multi-year history upload in one shot).
DELETE route also removes the R2 object (best-effort, non-fatal).

### Structured extraction prompt (`STRUCTURE_SYSTEM` in route.js)

Runs at upload time on `gpt-4.1-mini` (cheap, fast). Key rule: `normalized_text` must be a canonical professional name, not the contractor's literal wording. Examples embedded in prompt:
- "Régi csempe leverése" → "Meglévő burkolat bontása"
- "Fal szilikon" → "Szilikonozás"
- "Radi leszedés" → "Radiátor eltávolítása"

This normalization at upload time is what enables the generate-templates step to do greatest-common-denominator matching across quotes with different phrasings.

---

## Template Generation Prompt

### Core principle: greatest common denominator

The goal is NOT to find items that are textually identical across quotes. The goal is to find the **largest content overlap** — what would appear in a typical job of this type for this contractor, even if the wording varies.

Mental model: "If you had to describe this contractor's typical vízszerelő job to someone who'd never seen their quotes — what would definitely be in it?"

### 5-step reasoning chain

**Step 1 — Atomization:** Extract every individual work item from every quote.

**Step 2 — Aggressive normalization (key step):** Merge items that describe the same work regardless of phrasing. When in doubt — merge, don't split. The structured_items `normalized_text` from upload time already pre-normalizes; this step does a second pass across quotes.

**Step 3 — Greatest common denominator clustering:** For each trade/work type, find the maximum conceptual overlap across quotes. Cross-trade items → general template candidates. Same-trade recurring items → trade template candidates.

**Step 4 — Template assembly:**
- Minimum 2 different quotes as evidence (for general: 2 different-trade quotes)
- Minimum 5 entries — if fewer, merge with a similar template or drop
- `backed_by_count` = number of quotes that support this template

**Step 5 — Price assignment (multi-year aware):**
Quotes may span 3-4 years. Prices rise annually — averaging old and new rates produces outdated numbers.
- Multiple quotes → use most common or highest value (not average); older prices are outdated
- 3×+ price spread across quotes → return null rather than a misleading value
- Single quote → use as-is
- End-sum only → divide by quantity
- Labour only (AAM contractors) — material cost rows ignored

### Sections removed from AI templates

Sections (`bontas`, `fo_munka`, etc.) are **not assigned** by the generation LLM. All entries default to `'fo_munka'` in DB. The UI renders AI templates as a flat list (no section pods). Sections only apply to platform templates and manually-structured user templates.

### Key constraints baked in

- 2-quote minimum per template (prompt + code filter)
- 4-entry minimum hard filter in route code (before DB insert)
- `is_general` detection: cross-trade → `is_general: true`, `trade: 'általános'`
- `backed_by_count` stored on template for future confidence display

---

## Model Architecture

### Model assignments

| Model | API | Use |
|---|---|---|
| `gpt-6.2-sol` | Responses API | Template generation, work program, survey/quote AI |
| `gpt-5.2` | Responses API | Scanned PDF OCR (`input_file`), sablonok AI-generate, fill-entry |
| `gpt-4.1-mini` | Chat Completions | Structured extraction at upload, image OCR |
| `gpt-4o` | Chat Completions | Invoice OCR (existing) |

### Responses API vs Chat Completions

Routing in `src/lib/aiService.js`: models starting with `gpt-4` or `o1/o3/o4` → Chat Completions. All others → Responses API.

Responses API differences:
- Endpoint: `/v1/responses`
- System message → `instructions` param
- Messages → `input` array
- `max_tokens` → `max_output_tokens`
- No `temperature` → `reasoning: { effort: 'low'|'medium'|'high' }`
- JSON: `text: { format: { type: 'json_object' } }`
- **IMPORTANT:** The word "json" must appear in the `input` messages (not just `instructions`) for json_object to work
- File input: `{ type: 'input_file', filename: 'x.pdf', file_data: 'data:application/pdf;base64,...' }` — used for scanned PDF OCR with gpt-5.2

---

## UI (Mobile — `SablonokMobile.jsx`)

### OfferUploadsSection

- File input accepts: `.pdf,.docx,.doc,.jpg,.jpeg,.png,.webp,.heic,.heif,image/*`
- Validation: extension-based (`ACCEPTED_EXT` regex), 10 MB max
- Generate button unlocks at 3 uploads (`MIN_FOR_GENERATE = 3`)
- Progress bar shows 0/3
- Uploaded file row shows: filename + trade chip + format chip (amber, only for non-digital-PDF)
- On success: `onGenerated(templates)` → parent prepends to tile grid

### Template tile

- AI badge (dark blue chip, top-right) when `source === 'ai_generated'`
- Title padded right to avoid overlap with badge

### My Templates tab listView

When not searching:
- **Általános tételek** section header (grey kicker, uppercase) — shown if any `is_general: true` templates exist
- **Szakma sablonok** section header — shown below if both groups exist
- Each section renders its own `TileGrid`

### TemplateDetailSheet — AI template rendering

When `template.source === 'ai_generated'`:
- Bypasses `groupEntriesBySections` entirely
- Renders a flat always-expanded card — entries in `sort_order`, no section header, no collapsing
- Same entry row design (type badge, formula badge, price)

Platform and manual templates continue to show collapsible section pods.

---

## Test Results

### Kócs Nándor — target dataset

Multi-trade contractor (vízszerelő + fűtésszerelő + gázszerelő + kőműves). AAM labour-only billing. **36 quotes spanning 3-4 years** in `docs/Quotes/Nandor/`. Not yet run with final prompt — this is the main test case.

**Session 1 run (old prompt, 10 quotes):** 12 templates — 6 strong (≥2 quotes), 6 thin (1 quote only, now filtered by rules).

**Smoking-gun evidence of real pattern detection:**
Quotes 8 (Klotz Kitti) and 10 (Horváth Bianka) had exactly `280,000 + 150,000 + 50,000 Ft` for the same radiátor/kazán/kémény items — proves cross-quote price matching works.

### Session 3 run — 10 mixed quotes (before 36-quote upload)

Uploaded 10 of Nándor's quotes (diverse trades) → **3 templates generated**:

| Template | Trade | Backed by | Quality note |
|---|---|---|---|
| Víz- és csatornahálózat alapszerelése | vízszerelő | 7 quotes | Strong — 8 entries, prices mostly null (lump-sum quotes) |
| Vízszerelvények és készülékek bekötése | vízszerelő | 3 quotes | Good — 5 entries with prices |
| Belső szárazépítés és padlókialakítás | építőipar | 2 quotes | Borderline — from Kovács+Győri mixed jobs |

**Why only 3:** 10 quotes spread across many different trades → most trades appeared only once → filtered. Only vízszerelő appeared 7× → strong clustering.

**Null price issue:** Plumbing network work is typically quoted as a job total, not per-meter. The LLM correctly returns null when no consistent unit price exists across quotes. This is expected, not a bug.

**Key learning:** Quality improves dramatically with focused same-trade uploads. 36 quotes from one contractor (all Nándor) will produce much better results than 10 mixed quotes.

**Cost:** $0.0532 for 4,821 input + 4,351 output tokens (structured_items as input — much more compact than raw text).

### David Vanyo — 4 reference quotes

4 quotes in `docs/Quotes/David Vanyo/` uploaded as a quick reference test case. Different contractor, likely burkoló/renovation work based on filenames (Gát utca fürdőszoba, Dohány utca, Marton Gábor, Miskolc egységárak). Results pending.

**Cost per upload (10 files):** ~$0.02 total (10× gpt-4.1-mini structured extraction + 10× embedding). Bundled as one row in /superadmin LLM usage log via `batchSessionId`.

---

## Product Roadmap

### Phase 1 — Starter Templates ✅ Complete

Upload past quotes (PDF/DOCX/image) → structured extraction at upload → one-time generation → "Starter Templates" saved as Általános + Szakma sablonok. User reviews and edits.

### Phase 2 — Monthly Re-analysis (Planned)

**Foundation now in place:** `template_usage_events` captures every template → quote application.

**Trigger:** Monthly cron (1st of month, 06:00 UTC) per Premium user with 1+ quotes in past 30 days.

**Logic:**
1. Query `template_usage_events` + `quote_entries` for last 30 days
2. Compare `quote_entries` names (embedded) against existing `template_entries` names
3. Identify entries added manually that aren't in any template (potential new template items)
4. Identify template items that were repeatedly removed from quotes (should be optional)
5. Generate recommendation object → store in `template_recommendations` table (migration pending)

**Key design decision:** Monthly job reads **pre-computed statistics** from `template_usage_events`, not raw quotes. No LLM re-analysis of full documents. One targeted LLM call to format the recommendation in natural language.

**UX:** Notification → recommendation sheet → accept/decline per item → accepted items applied immediately.

```sql
-- Pending: template_recommendations table
CREATE TABLE public.template_recommendations (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id        UUID NOT NULL REFERENCES auth.users(id),
  generated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'partial')),
  summary_text    TEXT NOT NULL,
  items           JSONB NOT NULL,  -- [{type, template_id, proposed_entries, reason, occurrence_count}]
  accepted_items  JSONB,
  declined_items  JSONB,
  quote_count     INTEGER,
  deleted_at      TIMESTAMPTZ DEFAULT NULL
);
```

### Phase 3 — Cross-User Benchmark (Planned)

Aggregate opted-in templates into `benchmark_entries` table: `trade, item_name_normalized, price_p25, price_median, price_p75, sample_count`. Requires canonical item catalogue (see below).

**Prerequisite: Canonical item catalogue** — deferred until 20+ contractors. The `structured_items.normalized_text` values now stored are the raw material. When ready, batch-normalize existing records into a canonical table without re-uploads.

---

## Architecture Decisions Made (Session 2)

| Decision | Chosen | Rejected | Reason |
|---|---|---|---|
| File storage | R2 (original files kept) | Discard after extraction | Re-processing later (better OCR, format changes) |
| Multi-format | PDF+DOCX+image in single pipeline | PDF-only | Contractors share quotes via messenger/email as photos |
| Human verification | None | Review UI for uncertain items | Too much friction — contractors won't do it |
| Structured extraction | At upload time (gpt-4.1-mini) | At generation time only | Pre-normalized data → better clustering in generate step |
| General templates | Multiple clusters allowed | Single "Általános munkafázisok" | One cluster too restrictive for multi-trade contractors |
| Sections in AI templates | No sections (flat list) | 6-section taxonomy | 6 sections → mostly empty pods for user's own templates |
| Monthly analytics | Pre-computed from usage events | Re-run LLM on all documents | Cost and consistency — statistics not full re-analysis |
| Canonical item catalogue | Deferred | Build now | Zero value until 20+ contractors; existing normalized_text is the seed |
| pgvector vs OpenAI Vector Stores | pgvector (keep existing) | Migrate to OpenAI | Same function, already set up, no migration benefit yet |
| Price strategy for multi-year data | Most recent/highest value | Average across all years | Averaging 2022 and 2026 rates gives outdated prices |
| Upload batch limit | 40 | 20 | Kócs Nándor has 36 quotes — needs single-shot upload |
| Superadmin cost display | Bundle by batchSessionId | One row per AI call | 36 files × 2 calls = 72 rows is unreadable |

---

## Known Issues and Limitations

- **Trade detection for mixed-trade quotes:** `TRADE_KEYWORDS` still used as fallback. Structured extraction LLM now provides trade from semantic understanding, which is better — but mixed-trade quotes (e.g. a generál renovation) may get one trade assigned.
- **Labour-only assumption hardcoded:** Contractors who invoice materials (non-AAM) will have material costs stripped. Need a toggle or detection in the future.
- **Hungarian output only:** System prompt is in Hungarian. Output will always be Hungarian regardless of user locale.
- **Max 40 quotes per generation:** Raised from 20. With structured_items as compact input (~1,500 chars/quote), 40 quotes ≈ 15,000 tokens — well within gpt-6.2-sol's context. maxTokens raised to 24,000 to allow output for more templates.
- **HEIC OCR reliability:** Depends on sharp's libvips build having HEIC support. Falls back to sending as-is if conversion fails. Test on production deployment.

---

## Cleanup Script

`scripts/cleanup-user-templates.mjs` — removes all template data for a user (dry-run supported):

```bash
DRY_RUN=1 node scripts/cleanup-user-templates.mjs user@email.com   # preview
node scripts/cleanup-user-templates.mjs user@email.com              # live delete
```

Deletes: `template_usage_events` + `uploaded_quotes` (+ R2 objects) + `templates` (cascade: `template_entries`). Never touches platform templates (`is_platform = true`).

---

## File Index

| File | Purpose |
|---|---|
| `src/app/api/uploaded-quotes/route.js` | GET (list) + POST (multi-format upload, R2, structured extraction, embed) |
| `src/app/api/uploaded-quotes/[id]/route.js` | DELETE + R2 cleanup |
| `src/app/api/uploaded-quotes/generate-templates/route.js` | POST — greatest-common-denominator LLM generation + DB save |
| `src/app/api/quotes/[id]/sections/[sectionId]/apply-template/route.js` | Template application to quote + usage event logging |
| `src/lib/documentExtract.js` | Multi-format text extraction (PDF/DOCX/image/scanned) |
| `src/app/[locale]/sablonok/mobile/SablonokMobile.jsx` | UI: OfferUploadsSection, TemplateTile (AI badge), flat detail view |
| `src/lib/aiService.js` | openaiChat with Responses API routing + cost logging |
| `src/lib/r2.js` | uploadToR2, deleteFromR2, copyR2Object |
| `scripts/cleanup-user-templates.mjs` | Dev/admin: clean all template data for a user |
| `supabase/migrations/194_uploaded_quotes.sql` | Base table + pgvector search functions |
| `supabase/migrations/208_templates_ai_columns.sql` | source, is_general, quote_count on templates |
| `supabase/migrations/209_uploaded_quotes_v2.sql` | r2_key, file_format, structured_items on uploaded_quotes |
| `supabase/migrations/210_template_usage_events.sql` | Usage tracking table |
