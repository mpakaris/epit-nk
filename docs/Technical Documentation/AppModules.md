# OkosSzaki — Core Module Map

> **For agents:** This document is the authoritative spec for the four core modules. Use it alongside `docs/Jarvis.md` (JARVIS AI layer) and `CLAUDE.md` (non-negotiable rules). Every feature listed here maps to real API routes and DB tables. Implementation status is marked where known.

## How to read this document

- **Required** = field that blocks creation if missing
- **Optional** = can be added/edited after creation
- **API route** = exact path relative to `src/app/api/`
- **✅ Built** = implemented and tested
- **🔧 Pending** = specified but not yet built
- **Status flow** = the only valid state transitions

The four core modules follow the contractor's natural workflow:

```
Pre-Check → Survey → Quote → Project
  (qualify)   (document)  (price)  (execute)
```

Each module is independent but feeds into the next. A Pre-Check can become a Survey. A Survey can generate a Quote. A Quote can seed a Project.

---

## 1. Pre-Check (`/elozetesek`)

**Purpose:** Qualify a job BEFORE committing to a site visit. Send a questionnaire to the client — they answer questions and upload photos/videos. Contractor reviews and decides whether to proceed.

**Saves:** unnecessary site visits, time wasted on bad-fit jobs.

### Information Blocks

| Block | Required | Notes |
|---|---|---|
| Title | Yes | Subject of the check |
| Contact name | No | Client's name |
| Contact email | No | Where the link is sent |
| Contact phone | No | Alternative contact |
| Questions | No | AI-generated or manual list |
| Voice notes | No | Dictated input for AI question generation |
| Workspace (collective_id) | No | Personal by default |

### Client Answers (submitted via public link)
- Text answers per question
- Photo / video uploads per question
- Submitted timestamp

### Status Flow
```
Draft → Sent → Submitted → Reviewed
                          ↳ Accepted (→ Survey or Quote)
                          ↳ Declined
```

### Major Tasks
- Write questions (manual or AI-generated from voice note)
- Send public link to client (email / WhatsApp / copy link)
- Review client's photos and answers
- Decide: proceed or decline

### Key Files
- Page: `src/app/[locale]/elozetesek/`
- API: `src/app/api/pre-checks/route.js`
- Public submit: `src/app/api/check/[token]/submit/route.js`
- Public upload: `src/app/api/check/[token]/upload/route.js`
- DB table: `pre_checks`, `pre_check_media`

### Actions
| Action | API Route | Status |
|---|---|---|
| Create pre-check | `POST /api/pre-checks` | ✅ Built |
| Generate questions from voice | AI call on `voice_notes` field | ✅ Built |
| Send link to client | Email with public token URL | ✅ Built |
| Client submits answers + media | `POST /api/check/[token]/submit` | ✅ Built |
| Create Survey from Pre-Check | `POST /api/surveys` with prefill | ✅ Built |
| Create Quote from Pre-Check | `POST /api/quotes` with prefill | ✅ Built |
| Decline | Soft-delete | ✅ Built |
| Delete | Soft-delete (`deleted_at`) | ✅ Built |

### JARVIS Commands (target)
- *"Küldj előzetes kérdőívet Kovács Péternek"*
- *"Nyisd meg a Horváth előzetest"*
- *"Fogadd el és hozz létre felmérést"*

---

## 2. Survey (`/felmeres`)

**Purpose:** Document an on-site visit. Organise work by room/area, record dimensions, add work items (materials + labour), attach photos, sketches, and voice notes. The survey becomes the source of truth for quoting.

**Saves:** memory loss between site visit and desk, miscalculations from missing dimensions.

### Information Blocks

| Block | Required | Notes |
|---|---|---|
| Title | Yes | e.g. "Kovács — fürdőszoba felújítás" |
| Date | No | Site visit date |
| Client | No | Linked from client list |
| Location / address | No | Site address |
| General notes / description | No | Free text |
| Voice notes | No | Audio recordings → AI transcription |
| Workspace (collective_id) | No | Personal by default |
| Shared with (members) | No | For collective access |

### Sections (Rooms / Areas)
Each section has:
- Name (e.g. "Fürdőszoba", "Nappali")
- Dimensions: width, length, height (m)
- Window count, door count
- Computed: floor area (m²), gross wall area, net wall area
- Description / notes
- Sort order

### Work Items (per section)
Each entry has:
- Work description (name)
- Notes
- Entry type: `material` | `labour` | `transport` | `equipment` | `other`
- Quantity + unit (m², fm, db, óra, …)
- Unit price (Ft)
- Total amount

### Media
- Photos and videos per section
- Stored in R2 / Supabase storage
- Analysed by AI (layout detection from photos)

### Drawings / Sketches
- Freehand sketches per section
- Stored as SVG/canvas data

### Status
- `draft` | `completed` | `archived`
- `is_read_only` (locked for free tier after limit)

### Major Tasks
- Create sections with dimensions
- Add work items to each section (manual / AI / dictation)
- Upload site photos per section
- Add sketches / floor plan notes
- Dictate voice notes → AI generates entries
- Review AI-generated entries

### Key Files
- Mobile page: `src/app/[locale]/felmeres/mobile/SurveyDetailMobile.jsx`
- Desktop page: `src/app/[locale]/felmeres/[id]/desktop/`
- New survey: `src/app/[locale]/felmeres/uj/page.js`
- API (list/create): `src/app/api/surveys/route.js`
- API (detail): `src/app/api/surveys/[id]/route.js`
- DB tables: `surveys`, `survey_entries`, `survey_items`, `survey_media`, `survey_drawings`

### Actions
| Action | API Route | Status |
|---|---|---|
| Create survey | `POST /api/surveys` — requires `title`; `collective_id: null` = personal | ✅ Built |
| Update survey | `PATCH /api/surveys/[id]` — includes `voice_notes` field | ✅ Built |
| Generate sections + entries from voice | `POST /api/surveys/[id]/generate-from-voice` — reads `survey.voice_notes` | ✅ Built |
| AI-fill a single entry | `POST /api/surveys/[id]/entries/[entryId]/fill-entry` | ✅ Built |
| Generate work items for entry | `POST /api/surveys/[id]/entries/[entryId]/generate-items` | ✅ Built |
| Analyse photo layout | `POST /api/surveys/[id]/analyze-layout` | ✅ Built |
| Fill property from AI | `POST /api/surveys/[id]/fill-property` | ✅ Built |
| Share (read-only link) | Public token generated on survey | ✅ Built |
| Generate Quote from Survey | `POST /api/quotes` with section/entry data | ✅ Built |
| Duplicate survey | `POST /api/surveys/[id]/duplicate` | ✅ Built |
| Upload media | `POST /api/surveys/upload` | ✅ Built |
| Export PDF | Not yet implemented | 🔧 Pending |
| Delete | Soft-delete (`deleted_at`) | ✅ Built |

### Important: `generate-from-voice` prerequisite
The route reads `survey.voice_notes` (JSONB array `[{ text, created_at }]`).
JARVIS must `PATCH /api/surveys/[id]` to save the transcript as a voice note **before** calling generate-from-voice.
This is the bridge between JARVIS input and existing AI generation.

### JARVIS Commands (target)
- *"Új felmérés — Horváth fürdőszoba, csempézés, festés, szaniter"*
- *"Nyisd meg a Kovács felmérést"*
- *"Add hozzá a nappalit 4x5 méteres mérettel"*
- *"Diktálj új munkatételt a fürdőszobába"*

---

## 3. Quote (`/ajanlatok`)

**Purpose:** Create and send a professional, itemised quote to a client. Track status through acceptance. Seed a project when accepted.

**Saves:** time writing quotes, inconsistency between quotes, forgotten positions.

### Information Blocks

| Block | Required | Notes |
|---|---|---|
| Title | Yes | e.g. "Kovács — fürdőszoba ajánlat" |
| Offer number | No | e.g. "2026/001" |
| Issue date | No | Defaults to created_at |
| Valid until | No | Quote expiry date |
| Start date / End date | No | Planned work period |
| Client | No | Linked from client list |
| Location | No | Site address |
| Work type | No | e.g. "Burkolás" |
| Description | No | Intro text on the PDF |
| VAT rate (%) | No | Defaults to 0% (KATA) |
| Payment deadline (days) | No | X days after completion |
| Payment method | No | Transfer / cash |
| Deposit % | No | Upfront payment |
| Warranty (months) | No | Guarantee period |
| Terms text | No | Footer note on PDF |
| T&C attachment | No | Linked PDF file |
| Workspace (collective_id) | No | Personal by default |

### Sections
Each section has:
- Name (e.g. "Fürdőszoba", "Általános tételek")
- Description
- Dimensions (width, length, height, windows, doors) — mirrors survey sections
- Sort order
- Subtotal (computed)

### Entries (per section or unsectioned)
Each entry has:
- Work description
- Notes
- Entry type: `material` | `labour` | `transport` | `equipment` | `other`
- Quantity + unit
- Unit price (Ft)
- Total amount (Ft)
- Sort order within section

### Status Flow
```
draft → sent → accepted
             ↳ rejected
```
Only Owner / Admin may change status.

### Major Tasks
- Create sections from survey or manually
- Add entries (manual / AI / dictation / template)
- Apply templates (per section — multiple templates supported)
- Set pricing and commercial terms
- Send to client
- Manage acceptance / rejection
- Digital signature

### Key Files
- Mobile detail: `src/app/[locale]/ajanlatok/mobile/OfferDetailMobile.jsx`
- Desktop detail: `src/app/[locale]/ajanlatok/[id]/desktop/`
- Print/PDF preview: `src/app/[locale]/ajanlatok/[id]/nyomtatas/page.js`
- PDF template: `src/lib/OfferPdfTemplate.jsx`
- PDF generator: `src/lib/generateOfferPdf.js`
- API (list/create): `src/app/api/quotes/route.js`
- API (detail): `src/app/api/quotes/[id]/route.js`
- DB tables: `quotes`, `quote_sections`, `quote_entries`

### Actions
| Action | API Route | Status |
|---|---|---|
| Create quote | `POST /api/quotes` — requires `title`; `collective_id: null` = personal | ✅ Built |
| Update quote | `PATCH /api/quotes/[id]` | ✅ Built |
| AI-fill entries from voice/description | Quote AI engine (template + AI stepper) | ✅ Built |
| Apply template to section | Template picker — multiple templates per section supported | ✅ Built |
| Send to client (email + PDF) | `POST /api/quotes/[id]/send` | ✅ Built |
| Change status (accept/reject) | `PATCH /api/quotes/[id]` with `status` | ✅ Built |
| Digital signature | Sketchpad (mobile) / name typed (desktop) | 🔧 Pending — planned |
| Create Project from Quote | `POST /api/projects` with `quoteId` | ✅ Built |
| Duplicate | `POST /api/quotes/[id]/duplicate` | ✅ Built |
| Export PDF | `GET /api/quotes/[id]/pdf` | ✅ Built |
| Share read-only link | Public token | ✅ Built |
| Delete | Soft-delete (`deleted_at`) | ✅ Built |

### PDF gaps vs competitor (see `docs/Innonest.md`)
Missing from our PDF: company logo, contractor email/website in footer, "Teljesítés" date field, payment reference ("Közlemény") field. These are planned but not yet implemented.

### PDF Output Fields
Contractor header: company name, name, address, tax number, phone, bank account, IBAN/BIC
Document: title, offer number, date, valid until, start/end dates
Client: name, address, phone, email
Line items: description, type, quantity, unit price, total
Totals: net, VAT, gross
Footer: payment terms, deposit, warranty, T&C reference
Signatures: contractor + client lines

### JARVIS Commands (target)
- *"Új ajánlat — Horváth fürdőszoba felújítás"*
- *"Nyisd meg a legutóbbi Kovács ajánlatot"*
- *"Változtasd meg a csempe egységárát 3500-ra a Kovács ajánlatban"*
- *"Küldd el az ajánlatot Horváthnak"*

---

## 4. Project (`/projektek`)

**Purpose:** Track actual costs of an ongoing job. Compare what was quoted vs. what was spent. Manage the team. Share progress with the client.

**Saves:** profit leakage from untracked costs, disputes from unclear progress, time spent chasing unpaid invoices.

### Information Blocks

| Block | Required | Notes |
|---|---|---|
| Name | Yes | e.g. "Kovács — fürdőszoba" |
| Description | No | |
| Client | No | Linked from client list |
| Linked Quote | No | Budget reference for cost comparison |
| Start date / End date | No | |
| Status | No | `open` / `closed` |
| Team members | No | For collectives — who works on it |
| Workspace (collective_id) | No | Personal by default |

### Cost Tracking (Rooms / Cost Entries)

Rooms mirror the quote sections. Each room has cost entries:
- Description
- Category: `material` | `labour` | `transport` | `equipment` | `other`
- Amount (Ft)
- Date
- Invoice reference (linked uploaded invoice)
- Notes

### Invoice Management
- Upload invoice photo → OCR reads: vendor, amount, date, payment due date
- Track payment status: `unpaid` | `paid`
- Automatic payment reminder emails (CRON job checks due dates)

### Diary
- Daily progress notes
- Text + voice → AI transcribes
- Photos
- Timestamps

### Payment Plan
- Milestone-based payment schedule
- Track which milestones are paid

### Client Portal
- Read-only view shared with client via secure link
- Shows: progress photos, diary entries, cost summary (optional)
- Client can see project status without calling the contractor

### Team (Collectives)
- Assign members to project
- Each member sees the project in their workspace
- Contributor role: can add costs and diary entries, cannot delete

### Major Tasks
- Upload invoices (OCR auto-reads amounts)
- Log labour costs (manual or via voice dictation)
- Write diary entries (voice → AI transcribes)
- Track payments (against plan or invoices)
- Compare budget (quote) vs. actual spend
- Share progress with client

### Key Files
- Mobile detail: `src/app/[locale]/projektek/mobile/ProjectDetailMobile.jsx`
- Desktop detail: `src/app/[locale]/projektek/[id]/ProjectDetailClient.jsx`
- New project: `src/app/[locale]/projektek/uj/page.js`
- API (list/create): `src/app/api/projects/route.js`
- API (detail): `src/app/api/projects/[id]/route.js`
- API (rooms/costs): `src/app/api/projects/[id]/rooms/route.js`
- API (invoice media): `src/app/api/projects/[id]/invoice-media/route.js`
- DB tables: `projects`, `project_rooms`, `project_room_entries`, `project_media`, `diary_entries`

### Actions
| Action | API Route | Status |
|---|---|---|
| Create project | `POST /api/projects` — requires `name`; `collectiveId: null` = personal | ✅ Built |
| Update project | `PATCH /api/projects/[id]` | ✅ Built |
| Upload invoice (OCR) | `POST /api/projects/[id]/invoice-media` — ElevenLabs OCR reads amount/date/vendor | ✅ Built |
| Log cost entry | `POST /api/projects/[id]/rooms/[roomId]` entries | ✅ Built |
| Log labour via voice | Diary entry + voice transcription | ✅ Built |
| Add diary entry | `POST /api/naplo` or project diary endpoint | ✅ Built |
| Sync rooms from Quote | `POST /api/projects/[id]/rooms/sync-from-quote` | ✅ Built |
| Send payment reminder | Manual trigger; CRON checks `payment_due_date` on uploaded invoices | ✅ Built |
| Share client portal | `/clients/[id]` public portal link | ✅ Built |
| Assign team members | `POST /api/projects/[id]/members` | ✅ Built |
| Close project | `PATCH /api/projects/[id]` with `status: 'closed'` | ✅ Built |
| Delete | Soft-delete (`deleted_at`) | ✅ Built |

### Invoice OCR → Payment Reminder flow
1. Contractor uploads invoice photo → OCR reads: `vendor`, `amount`, `teljesites_date`, `payment_due_date`
2. Entry saved with `status: 'unpaid'`
3. CRON job runs daily → checks `payment_due_date` → sends reminder email if overdue and contractor opted in
4. Contractor marks as `paid` manually

### JARVIS Commands (target)
- *"Nyisd meg a Kovács projektet"*
- *"Töltsd fel ezt a Bauhaus számlát a Kovács projektbe"*
- *"Logolj 5 óra munkát a Horváth projektbe ma"*
- *"Küldj fizetési emlékeztetőt Kovácsnak"*

---

## Cross-module Flows

| Flow | From | To | What carries over |
|---|---|---|---|
| Pre-Check → Survey | `/elozetesek/[id]` | `/felmeres/uj` | Title, client, client photos as reference |
| Pre-Check → Quote | `/elozetesek/[id]` | `/ajanlatok/uj` | Title, client |
| Survey → Quote | `/felmeres/[id]` | `/ajanlatok/uj` | Sections, dimensions, work items |
| Quote → Project | `/ajanlatok/[id]` | `/projektek/uj` | Name, client, start/end dates, budget |
| Project → Invoice | `/projektek/[id]` | Invoice tracking | Linked cost entries |

---

## Shared Concepts Across All Modules

| Concept | Applies to | Rule |
|---|---|---|
| Personal vs. Collective workspace | All | `collective_id: null` = personal. Pass explicitly in body — never rely on profile's `active_collective_id` from JARVIS flows |
| Soft delete | All user content | `.update({ deleted_at: new Date().toISOString() })` — never `.delete()` |
| Transfer request (personal → collective) | Survey, Quote, Project | `POST /api/transfer-requests` |
| Read-only lock | Survey, Quote | Check `is_read_only` before every mutation; return 403 with `read_only: true` |
| Audit logging | All mutations | `logAudit(...)` from `src/lib/audit.js` — required on every create/update/delete |
| AI via voice / dictation | Survey, Quote, Pre-Check | `elevenLabsTranscribe` → `openaiChat` via `src/lib/aiService.js` |
| Client linking | All | Clients are ALWAYS personal (`owner_id`) — never collective (GDPR) |
| Share / public link | Survey, Quote, Project portal | Token generated server-side, stored on document |
| Duplicate | Survey, Quote | Full deep copy including sections + entries |
| `is_read_only` guard | Every sub-resource mutation | Always select `is_read_only` from parent doc; guard before body parse |

---

## Agent Quick-Start Checklist

Before writing any code touching these modules:

1. **Read `CLAUDE.md`** — non-negotiable rules (soft delete, permissions, overlays, tokens, audit)
2. **Check `is_read_only`** on parent doc for every sub-resource mutation
3. **Use `createAdminClient()`** in all API routes — bypasses RLS
4. **Use `createClient()`** to verify JWT — always auth-check first
5. **Never read `user_id` from request body** — always from server-side auth
6. **Add translation keys** to all three files: `messages/hu.json`, `messages/de.json`, `messages/en.json`
7. **Run `npx vitest run tests/i18n.test.js`** after any locale file change
8. **Log audit** for every mutation via `logAudit()` from `src/lib/audit.js`
9. **Soft-delete only** on `surveys`, `quotes`, `projects`, `clients`, `diary_entries`
10. **Apply `navPrefix`** to every `<Link>` and `router.push()` in shared components (demo mode)
