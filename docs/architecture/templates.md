# Templates

Reusable line-item sets (`templates`, `template_entries`), applied per section inside a survey or quote. Tier limits: [/PRICING.md](../../PRICING.md); gates `templates_default`, `templates_duplicate`, `templates_own`, `templates_manual`, `templates_ai`, `upload_quotes`.

## Kinds

| `source` / flag | Meaning |
|---|---|
| `is_platform` | seeded for everyone, read only; users duplicate them |
| `manual`, `duplicated` | user's own |
| `ai_generated` | built from uploaded quotes; `is_general` for cross-trade, `quote_count` = supporting quotes |

A template can belong to a collective (`collective_id`).

## Sections

Six keys, fixed order, single source `src/lib/templateSections.js`: `bontas` (demolition), `terulet_elokezes` (site prep), `aljzat_elokezes` (substrate), `fo_munka` (main work), `takaritas` (cleaning), `befejezas` (handover only, never trade work).

Users can rename (`templates.section_names`), not delete. AI-from-quotes templates are flat: all entries are `fo_munka` and the UI shows no section groups. A linked product is stored as `pricing_product_id` plus a name snapshot, as a reference price only. Entry types use British `labour`; normalise `labor` from model output.

Applying: `POST /api/quotes/[id]/sections/[sectionId]/apply-template` also writes `template_usage_events` (for future analysis; no job reads it yet). Principle: suggest, the contractor decides.

## AI generation from a description

`POST /api/sablonok/ai-generate`, model `gpt-5.2`. Gate `ai_prompts`; the clarifying-question phase does not count toward the quota.

1. Analyze: at most two multiple-choice questions, only if the answer changes the structure.
2. Level 1: structure with the section routing rules; labour prices anchored to the hourly rate (default 10 000 HUF).
3. Level 2: enrichment from the knowledge base; may only adjust quantities, names and add missing pairs, never move entries.
4. Level 3: match materials to priced products, or leave `null`.

Rule: every material has a matching labour entry in the same section. No tools or machinery entries.

`POST /api/sablonok/product-search` searches the price DB.

## AI generation from uploaded quotes

`POST /api/uploaded-quotes` (upload) then `POST /api/uploaded-quotes/generate-templates`.

- Formats: PDF, DOCX, images; 10 MB per file; up to 40 files; 40 uploads per hour. Originals are kept in R2.
- Extraction (`src/lib/documentExtract.js`): `pdfjs-dist` legacy build (not `pdf-parse`, `workerSrc` must be set), `mammoth`, image OCR with `gpt-4.1-mini`, scanned PDF with `gpt-5.2`.
- At upload, `gpt-4.1-mini` turns each quote into structured items with a normalised professional name; a 512-dim embedding is stored.
- Generation (`gpt-6.2-sol`, 10 per hour): up to 40 latest quotes. Finds the common core of each trade, not identical text. A template needs at least 2 quotes and 4 entries.
- Prices: most common or newest/highest value, never an average across years; a spread of 3x or more gives `null`.
- Basic may run it once (`profiles.ai_templates_generated`, claimed atomically and released on failure); Premium and trial do not consume it.

Limits to know: assumes labour-only billing (material rows are ignored), Hungarian output only. Quality needs several quotes of the same trade.

Cleanup of a user's template data: `scripts/cleanup-user-templates.mjs` (supports `DRY_RUN=1`).

## Platform templates

`scripts/generate-platform-templates.mjs` (`gpt-4o-mini`) builds them from a `SPECS` array (trade, name, rich description), translates to DE and EN, prices always `null`.

- **Warning:** the script writes to `supabase/migrations/176_platform_templates_v2.sql`, an applied migration, and the SQL deletes all platform templates. Change the output to a new migration number first and check what references the old rows.
- Truncated JSON skips a template; patch those separately.
- Grounding: plumbing and heating are based on many real quotes; drywall, masonry, gas and parquet on few; tiling, painting, electrical and carpentry on none.

Trade patterns found in real quotes, worth keeping in prompts: plumbing is billed in two phases (rough-in before tiling, fittings after); water and heating jobs end with a pressure test; a boiler comes with a manifold, sludge separator and flue; heating ends with filling, venting and start-up.

## Not built

AI completeness check of an existing template, monthly re-analysis from usage events, cross-user benchmarks.
