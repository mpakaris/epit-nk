# Upload Quotes — Ajánlatok feltöltése (AI Style Learning)

## What it is
A tool that lets contractors upload their existing quotes (PDF, Word, or images) and have AI extract the structure, section names, item descriptions, quantities, and units — then suggest them as reusable templates matching the contractor's own quoting style.

## The problem it solves
Every contractor has years of quotes stored in files, containing all their pricing knowledge and work breakdown structures. This feature mines that institutional knowledge and converts it into templates that can be reused in every future quote — without manually recreating each section.

## Key functionality

- **Multi-format upload** — accepts PDF, DOCX, and images (photos of printed quotes).
- **AI extraction** — parses the document and extracts: section names, item descriptions, quantities, units, and estimated unit prices.
- **Template suggestion** — extracted sections are proposed as new templates ready for review and approval.
- **User review flow** — the contractor reviews each suggested template, edits as needed, and approves. Approved templates become own templates (counted toward the 5-own limit for Basic, unlimited for Premium).
- **Style learning** — repeated uploads from the same contractor reinforce consistent naming conventions and pricing logic in future AI generations.
- **R2 storage** — uploaded documents stored securely in Cloudflare R2.

## Availability

| Tier | Access |
|---|---|
| Free | ❌ |
| Basic | ✅ — AI generation enabled; approved templates count toward 5-own limit |
| Trial / Premium | ✅ — unlimited approved templates |

## Routes
- `/api/uploaded-quotes` — upload and list
- `/api/uploaded-quotes/[id]` — single document
- `/api/uploaded-quotes/generate-templates` — trigger template generation
- `/sablonok` — where suggested templates appear for review (POD 2)
