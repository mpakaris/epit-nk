# Templates — Sablonok

## What it is
Reusable section templates that pre-fill a quote or survey section with a standard set of line items. A plumber can save their typical bathroom plumbing section once and apply it in seconds to every new quote — no retyping.

## The problem it solves
Contractors write the same line items over and over for recurring job types. Templates turn a 15-minute manual entry task into a 5-second apply-and-adjust workflow.

## Key functionality

- **Platform templates** — curated library of professional templates built by OkosSzaki, covering 10+ trade types (plumbing, tiling, electrical, plastering, etc.). Available to duplicate.
- **Own templates** — contractors save their own sections as templates, either manually or by approving AI-generated suggestions.
- **Apply to survey or quote** — templates work in both modules. Apply a template to any section; items are copied in and can be edited freely.
- **Multiple templates per section** — apply several templates to the same section (Lego-brick model); they stack.
- **AI Template Generation (Upload Quotes)** — upload an existing PDF or DOCX quote; AI extracts the structure and proposes templates matching your style.
- **Downgrade locking** — templates are never deleted on downgrade; extras beyond the tier limit become locked (visible, not editable or applicable).

## Limits by tier

| | Free | Basic | Trial / Premium |
|---|---|---|---|
| Duplicate from platform | ❌ | 5 max | Unlimited |
| Own templates (manual + AI-approved) | ❌ | 5 max | Unlimited |
| AI generation from uploaded quotes | ❌ | ✅ | ✅ |

## Template source values
| `source` | Meaning |
|---|---|
| `duplicated` | Copied from a platform template |
| `manual` | Created or approved by the user |
| `ai_generated` | Pending AI suggestion (not yet approved; doesn't count toward limits) |

## Availability

| Tier | Access |
|---|---|
| Free | ❌ |
| Basic | ✅ — 5 duplicated + 5 own; AI generation enabled |
| Trial / Premium | ✅ — unlimited |

## Routes
- `/sablonok` — template library (platform + own)
