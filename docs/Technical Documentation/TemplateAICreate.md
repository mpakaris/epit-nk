# AI Template Generation — Architecture & Lessons Learned

## Overview

The AI template generation pipeline creates structured quote templates for Hungarian contractors. It runs three sequential LLM calls, each building on the previous. The user provides a job description and an hourly rate reference; the pipeline returns a JSON object with entries pre-distributed across 6 fixed sections.

---

## The 3-Level Pipeline

### Level 1 — General Structure (fast, no KB)

**Input:** description, work type, clarifying answers, hourly rate, locale  
**Output:** 6-section template with entries, null prices for platform, realistic prices for user templates  
**Model:** `gpt-4o-mini`  
**Tokens:** ~1000 in / ~600 out  
**Temperature:** 0.15 (low = systematic, doesn't skip entries)  
**max_tokens:** 1600 (critical — 1200 cuts off entries before finishing)

The prompt includes:
- Hard section routing table (what goes where, no exceptions)
- Hourly rate reference with pre-computed examples (tile laying: 0.35h/m² × rate = X Ft/m²)
- Trade-specific material+labour pairs for tiling, painting, drywall
- Explicit forbidden items: tools, machines, equipment

### Level 2 — Knowledge Base Enrichment

**Input:** L1 sections + 3 targeted KB queries + locale  
**Output:** Enriched sections with better quantities/specs from real manufacturer docs  
**Model:** `gpt-4o-mini`  
**Tokens:** ~2000 in / ~700 out  
**Temperature:** 0.15

KB queries are derived from L1's own entry names (not generic), giving more precise retrieval. L2 is **constrained** — it can ONLY:
- Update qty_rate from KB specs
- Add missing material-labour pairs
- Correct entry names to proper technical terminology

L2 is **forbidden** from:
- Moving entries between sections
- Adding tools/equipment
- Adding entries to `befejezas` that are actual trade work

### Level 3 — Product Cost Matching

**Input:** material entries from L2 + product vector search  
**Output:** `pricing_product_id`, `pricing_product_name`, `suggested_price_huf` for matched materials  
**Model:** `gpt-4o-mini`  
**Tokens:** ~400 in / ~150 out  

For each material entry: embed name → `pricing_vector_search` RPC → top 3 candidates → LLM picks best match. If no good match: null (never forced).

---

## The 6 Fixed Sections

| Key | Purpose | Critical rule |
|---|---|---|
| `bontas` | Demolition/tearout | ONLY if explicitly requested or answered yes to question |
| `terulet_elokezes` | Site protection, logistics | Max 1–2 entries |
| `aljzat_elokezes` | ALL substrate prep: sanding, priming, waterproofing, levelling | Waterproofing REQUIRED for wet rooms |
| `fo_munka` | THE MAIN TRADE ACTIVITY | Always the largest section |
| `takaritas` | Waste removal, cleaning | 1–2 entries |
| `befejezas` | Handover, inspection, documentation ONLY | NEVER actual trade work |

**Common mistake:** painting, tiling, or any main work ending up in `befejezas`. This happens when the AI tries to include "touch-ups" as trade work. The constraint `NOT actual trade work` must be explicit.

---

## The Material + Labour Pairing Rule

Every material entry **must** have a paired labour entry in the **same** section.

```
"Csemperagasztó" [material, 5 kg/m², 850 Ft/kg]
"Ragasztó felhordása" [labour, 1 m², 3500 Ft/m²]
```

This is why well-generated templates have 13–19 entries instead of 6–10. 6–10 entries means unpaired materials (no application labour), which produces incomplete quotes.

---

## Hourly Rate Reference

Passed from the UI as `hourly_rate` (default 10,000 Ft/h). The L1 prompt pre-computes concrete examples:

```
Tile laying: ~0.35 h/m² → 3,500 Ft/m²
Painting:    ~0.25 h/m² → 2,500 Ft/m²
Door install: ~2 h/db   → 20,000 Ft/db
```

This anchors ALL labour prices to a consistent rate. Without this, the AI produces wildly inconsistent prices or underestimates systematically.

---

## Clarifying Questions (Analyze Phase)

Before L1 runs, a quick analyze call decides if 1–2 questions are needed. Questions are **always** `choice` type — the AI provides the option labels (never implied yes/no).

Good question format:
```json
{ "text": "Is there demolition work?", "options": ["Yes, full tearout", "Yes, partial", "No demolition"] }
```

Bad format (caused confusion in early versions):
```
"Is the existing subfloor in good condition or does it need repairs? Yes/No"
```

Max 2 questions. Only ask if the answer **significantly** changes the template structure (demolition included? wet room? indoor/outdoor?).

---

## Token Tracking

Every call logs `tokens_in`, `tokens_out`, `tokens_total` in the audit log. Summed per pipeline run and stored in `details.tokens`.

Approximate cost per full pipeline run (gpt-4o-mini pricing):
- Analyze: ~1000 tokens → ~$0.0003
- L1: ~1600 tokens → ~$0.0005
- L2: ~2700 tokens → ~$0.0008
- L3: ~550 tokens → ~$0.0002
- **Total: ~6000 tokens → ~$0.002 per generation**

At 10 AI generations/month per Premium user: ~$0.02/user/month in AI costs. Negligible.

---

## Known Issues & Lessons Learned

**`labor` vs `labour` spelling:** OpenAI returns American `"labor"` but the DB CHECK constraint requires British `"labour"`. Both API routes normalise on insert: `e.entry_type === 'labor' ? 'labour' : ...`. The prompts now also explicitly say `"labour"`.

**max_tokens too low:** Using 1200 caused the model to cut off entries mid-template. 1600 gives consistent results. If templates start truncating again, raise to 2000.

**L2 drift:** Early versions of L2 reclassified entries between sections ("improvements"). The strict "ONLY ADD, NEVER MOVE" constraint fixed this. Without it, L2 would move `fo_munka` items to `aljzat_elokezes`.

**Temperature matters:** 0.2 produces inconsistent entry counts (sometimes thorough, sometimes lazy). 0.15 is more systematic. Never go above 0.25 for structured JSON output.

**Platform templates:** Skip L3 (no product pricing on platform templates — users set their own rates). Generate in Hungarian + translate EN+DE in one batch call per template. All `suggested_price_huf: null`.

**Entry type `"other"`:** Rarely used but needed for items like "Disposal fee" or "Permit". The DB allows it but the UI shows it with a neutral grey badge.

---

## Usage Limits & Cost Control

Current limits (via `globalRateLimit`): 20 AI template generations per user per hour.

Planned: 10 AI template generations per month per Premium account.  
Manual templates: unlimited (no AI cost).  
Platform template copies: unlimited (no AI cost — pre-generated).

See `/api/sablonok/ai-generate/route.js` for the full pipeline implementation.
