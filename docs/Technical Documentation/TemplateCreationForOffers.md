# Template Creation for Offers — Design & Architecture

## The Problem

Contractors waste time building quotes from scratch every time. They repeat the same 10–15 line items for every tiling job, every bathroom renovation, every drywall project. The goal of templates is to eliminate that repetition — but only if the templates themselves are well-structured and complete.

The original template system was a flat list of entries with no structure. Users would name a template "No. 1" and add items without thinking about what they were doing. The result: vague, incomplete templates that don't actually save time.

---

## The Core Insight

**The Knowledge Base contains how things *should* be done. The template contains what the contractor *thinks* he needs to do. The gap between those two is where AI adds value.**

A contractor builds "Fürdőszoba csempézés" with 6 entries. The Mapei installation guide says there are 11 steps. The AI spots the delta and says: *"Az aljzategyengetést és az alapozást nem látom a sablonban — Mapei előírja ezeket nedves helyiségeknél."*

That is not generic AI advice. That is grounded in an actual manufacturer document the contractor trusts.

---

## The Six Fixed Sections

Every template has exactly 6 sections, always in this order. Users can rename sections but cannot delete them. Empty sections are ignored in view/quote mode.

| Key | Hungarian | English | Purpose |
|---|---|---|---|
| `bontas` | Bontás | Demolition | Tear-out, dismantling |
| `terulet_elokezes` | Munkaterület előkészítése | Site preparation | Protection, access, logistics |
| `aljzat_elokezes` | Aljzat előkészítése | Substrate prep | Priming, levelling, waterproofing |
| `fo_munka` | Fő munka | Main work | The core trade activity |
| `takaritas` | Takarítás | Cleaning | Post-work cleanup, debris |
| `befejezas` | Befejező munkák | Finishing | Handover, documentation, touch-ups |

**Why fixed sections matter:**
- Forces contractors to think through every phase of a job, not just the main activity
- Structures data for AI gap analysis ("you forgot substrate prep")
- Builds a dataset: "Hungarian tilers include Bontás in 73% of templates" — that becomes proprietary knowledge
- Later: "Takarítás is skipped by 69% of contractors" → AI prompts "do you want to include cleanup?"

---

## The Stepper Creation Flow

New template creation is a guided multi-step process, not a flat form.

```
[+ Új Sablon]
     │
     ▼
STEP 0 — Kiindulópont
  ┌─────────────────────────────────┐
  │  Üres sablon   │  Alapsablon   │
  │  (from scratch)│  (copy default│
  └─────────────────────────────────┘
     │                    │
     ▼                    ▼
                  Pick a platform template
                  (pre-fills name, work type, entries)
     │                    │
     └────────────────────┘
                  │
                  ▼
STEP 1 — Név és Munkafajta
  - Template name input
  - Amber hint nudges descriptive naming (disappears after 12 chars)
  - Work type: chip grid (Tiling / Painting / Drywall / …) + free text
  - Chips store HU DB key, display localised label (EN/DE/HU)
                  │
                  ▼
STEP 2 — Hogyan építed fel?
  ┌─────────────────────────────────┐
  │  AI segítséggel  │  Kézzel     │
  └─────────────────────────────────┘
     │                    │
     ▼                    ▼
  AI Generate          Section Pods
  (stub → "hamarosan")  (manual editor)
```

---

## The Section Pods UI (Manual Step)

The manual editing screen shows 6 collapsible pods — one open at a time (accordion).

```
┌─────────────────────────────────────────────┐
│  ●  Bontás                              ▸   │  ← collapsed
└─────────────────────────────────────────────┘

┌─────────────────────────────────────────────┐
│  ●  Fő munka                        3  ▾   │  ← open
│─────────────────────────────────────────────│
│  · Csempe lerakás      munka   2.4 m²       │
│  · Mapei Kerabond      anyag   25 kg        │
│  · Fugázás             munka   1.4 m²/h     │
│                                             │
│  + Tétel hozzáadása                         │
└─────────────────────────────────────────────┘
```

- Pod header: dark section colour, dot, name, entry count chip, chevron
- Inline rename: pencil icon in header → editable text field (saves to `section_names` JSONB)
- Add entry: opens EntrySheet with section pre-set (no section picker shown on create)
- Edit entry: section picker chips shown so user can move item to another section

---

## Work Item (EntrySheet) Design

**On create** (from a pod's + button):
- Title: "Új tétel" / "New Item"
- Section is implicit — set by which pod was tapped, not shown
- Type picker (Labour / Material / Other)
- Name, quantity stepper, unit chips, unit price
- "Save" and "Save & add another" (stays in same section)
- Material type: stub "🔍 Árlista" button (coming: pricing DB search)

**On edit** (tapping an existing entry row):
- Title: "Tétel szerkesztése" / "Edit Item"
- Section picker chips shown → user can reassign to any section
- Delete button in footer

---

## The Product Link (Pricing DB Reference)

When creating a material entry, the user can search the pricing database for a reference price. This is **not a hard link** — the entry keeps its own `suggested_price_huf`. The product is stored as:

```
template_entries.pricing_product_id   UUID → pricing_products (nullable)
template_entries.pricing_product_name TEXT  → snapshot at time of linking
```

The snapshot ensures the entry survives product deletions or renames. On the offer it reads:

> *Csemperagasztó — Mapei Kerabond T.Plus 25 kg (pl.) · 2 490 Ft/kg*

"pl." / "e.g." / "z.B." signals to the client: this is a reference price, alternatives are accepted.

---

## The AI Integration (Planned)

### Two endpoints to build

**POST `/api/sablonok/ai-generate`**
- Input: template name, work type, optional context text
- Process: query KB for trade-relevant chunks → GPT-4o → structured JSON
- Output: `{ sections: { bontas: [...entries], fo_munka: [...entries], … } }`
- Uses `AI_SECTION_PROMPT_HU` from `src/lib/templateSections.js` to keep output aligned with our taxonomy

**POST `/api/sablonok/[id]/ai-check`**
- Input: existing template entries
- Process: query KB for gap analysis → GPT identifies missing steps
- Output: `{ suggestions: [{ section, name, entry_type, unit, source, source_label }] }`
- `source`: `'kb'` (from Knowledge Base) or `'general'` (GPT general knowledge)
- `source_label`: e.g. "Mapei útmutató alapján" or "Általános javaslat"

### UX principle: we never decide for the user

- AI only suggests, never auto-inserts
- Every suggestion shows its source so the contractor knows why it's there
- "Mindet hozzáadom" / "Kiválasztom" / "Kihagyom" — always the last word with the user
- AI check is offered at the bottom of the manual screen after entries exist, not forced

### The flywheel

```
Phase 1: KB → suggests to users (Mapei spec says add primer)
Phase 2: User accepts/rejects → signal collected
Phase 3: Accepted patterns aggregate → "94% of Hungarian tilers add fugázás"
Phase 4: New users get Hungarian workflow knowledge, not just manufacturer specs
```

Nobody else has Hungarian contractor workflow data. This is the moat.

---

## Data Model

```sql
-- New columns on template_entries (migration 175)
section               TEXT NOT NULL DEFAULT 'fo_munka'
  CHECK (section IN ('bontas','terulet_elokezes','aljzat_elokezes','fo_munka','takaritas','befejezas'))
pricing_product_id    UUID REFERENCES pricing_products(id) ON DELETE SET NULL
pricing_product_name  TEXT  -- snapshot

-- New column on templates (migration 175)
section_names         JSONB DEFAULT NULL
-- e.g. { "fo_munka": "Csempézés", "bontas": "Teljes Bontás" }
-- Only renamed sections stored; falls back to SECTION_DEFAULTS in code
```

### Key shared constants

`src/lib/templateSections.js` — single source of truth used by mobile UI, desktop UI, API routes, and AI prompts:
- `TEMPLATE_SECTIONS` — ordered array with keys, label keys, colours
- `getSectionName(template, key, locale)` — resolves custom name or platform default
- `groupEntriesBySections(entries, template, locale)` — groups flat entry array into ordered sections
- `AI_SECTION_PROMPT_HU` — Hungarian prompt fragment describing the taxonomy for GPT

---

## What's Built vs. What's Next

| Item | Status |
|---|---|
| DB migration (section columns) | ✅ Applied |
| `templateSections.js` constants | ✅ Done |
| API: section fields threaded through | ✅ Done |
| Mobile stepper UI (all steps) | ✅ Done |
| Section pods with accordion, rename | ✅ Done |
| EntrySheet: section picker on edit | ✅ Done |
| Work type chips localised HU/EN/DE | ✅ Done |
| AI generate endpoint | ⬜ Next |
| AI check endpoint | ⬜ Next |
| Product search sheet (pricing DB) | ⬜ Next |
| Template → Quote: re-check with AI | ⬜ Planned |
| User template patterns → KB signal | ⬜ Future |
