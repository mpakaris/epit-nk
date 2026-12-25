# AI Dictation — AI Diktálás

## What it is
Voice-to-items AI that lets contractors describe a scope of work verbally (or by typing) and have it instantly converted into structured line items — quantities, units, and descriptions — ready to include in a survey or quote section.

## The problem it solves
Writing individual line items for every section of a quote is tedious and slow. A contractor on-site can speak naturally: "full bathroom tiling, floor and walls, 12 m², include adhesive and grout" — and the AI produces the item list in seconds.

## Key functionality

- **Voice recording** — tap the mic button, speak the work description, AI transcribes and structures it into line items.
- **Text prompt** — alternatively, type the description and generate items without recording.
- **Per-section scope** — each section of a survey or quote has its own AI prompt. The AI generates items only for that section and doesn't touch existing entries.
- **Review before commit** — generated items are shown in a preview list; the user can edit, delete, or add before saving.
- **Survey AI** — in surveys, generates room items. In quotes, generates section entries.
- **Monthly call limit** — 20 AI calls per month (resets on the 1st of each month). One call = one generation request.

## Availability

| Tier | AI calls / month |
|---|---|
| Free | ❌ |
| Basic | ❌ |
| Trial | 20 / month |
| Premium | 20 / month |

Basic users always see the AI button but clicking it shows an upgrade prompt.

## Model
Calls routed through `src/lib/aiService.js` using the configured LLM. Usage tracked in the `ai_usage` table per `user_id` and `year_month`.
