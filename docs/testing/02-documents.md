# Documents

Plans as in the gate table; unless listed otherwise, run on Basic and Premium.

## Pre-Check (Premium, phone only)

| ID | Case | Expected | On | How |
|---|---|---|---|---|
| PRE-01 | Create with contact and typed description | AI questions proposed; can edit and remove | M | A |
| PRE-02 | Create by voice | Transcribed correctly | M | H |
| PRE-03 | Send by email | Client receives it; link works | M | A |
| PRE-04 | Copy link and SMS text | Correct link | M | A |
| PRE-05 | Client answers, adds photo, video, note | Saved; status `submitted`; contractor gets mail | M D | A |
| PRE-06 | Client sends empty or oversized input | Message, nothing lost | M | A |
| PRE-07 | Altered or closed link | Friendly refusal | M | A |
| PRE-08 | Start survey and quote from answers | Client and description prefilled | M | A |
| PRE-09 | Open and create a Pre-Check on desktop | List, form and answers work | D | A |

## Surveys

| ID | Case | Expected | On | How |
|---|---|---|---|---|
| SUR-01 | Create with client and address | In list and dashboard | M D | A |
| SUR-02 | Required fields empty | Inline message | M D | A |
| SUR-03 | Add, rename, delete sections | Confirmation before delete | M D | A |
| SUR-04 | Dimensions, including "2.5" and "2,5" | Saved exactly; area correct | M D | A |
| SUR-05 | Items: add, edit, delete, sub-items | Saved; totals right | M D | A |
| SUR-06 | Product search and link on item | Product attached | M | A |
| SUR-07 | Apply default and own template | Items copied, editable | M | A |
| SUR-08 | Photo, video, drawing on a section | Shown after reload | M D | A |
| SUR-09 | Voice note and transcript | Listed | M | H |
| SUR-10 | AI: additions to a section | Each waits for accept or reject (also on the phone section card); accept all and reject all work | M D | A |
| SUR-11 | AI layout from a floor plan photo | Sections proposed | M | A |
| SUR-12 | Property info and AI fill | Saved | M | A |
| SUR-13 | Done, reopen, archive, restore | Status and filters follow | M | A |
| SUR-14 | Filters, sorting, search | Correct results | M | A |
| SUR-15 | Duplicate | Sections, items, photos, videos, sketches, property data all copied | M D | A |
| SUR-16 | Delete | Confirmation; gone from lists and calendar | M D | A |
| SUR-17 | Change a read-only survey, incl. duplicating it | Upgrade sheet; API 403; delete allowed | M D | A |
| SUR-18 | AI: change and remove existing items | Proposed next to the current value; reject keeps the item, accept applies; refused if the item changed meanwhile | M D | A |
| SUR-19 | Survey from a voice or text description | All items start as suggestions | M D | A |

## Quotes

| ID | Case | Expected | On | How |
|---|---|---|---|---|
| QUO-01 | Create blank | Saved as `draft` | M D | A |
| QUO-02 | Create from survey (also from the survey screen) | Sections with all sizes, items, photos, videos, sketches copied; unaccepted AI suggestions left out. Repeat on the live site | M D | A |
| QUO-03 | Create by duplicating | Sections with all sizes, lines, photos, sketches, terms files copied | M D | A |
| QUO-04 | Sections and items: add, edit, delete | Totals and tax correct; confirmation on delete | M D | A |
| QUO-05 | Decimal, zero, negative, very large amounts | Right result or a message | M D | A |
| QUO-06 | AI lines per section (all three screens) | Nothing saved before accept; single lines can be rejected; replace asks first | M D | A |
| QUO-07 | Send to client | Mail arrives; status `sent` | M D | A |
| QUO-08 | Send without client email or with missing data | Prompt for what is missing | M D | A |
| QUO-09 | Print view and PDF | Matches the screen; terms attached | M D | A |
| QUO-10 | Client accepts, rejects with comment | Status updates; contractor sees comment | M D | A |
| QUO-11 | Create project from accepted quote | One project, sections copied; double tap makes one | M | A |
| QUO-12 | Change history | Shows edits | M D | A |
| QUO-13 | Delete a sketch and a section | Asks first | D | A |
| QUO-14 | Delete a media file | Asks first, then removes it | D | A |
| QUO-15 | Change a read-only quote by every route, incl. duplicating it | Refused | M D | A |
| QUO-16 | Delete quote | Confirmation; gone | M D | A |
| QUO-17 | Change what the client saw on an accepted or rejected offer | Client, title, place, description, dates, number, validity and terms are refused | M D | A |

## Projects

| ID | Case | Expected | On | How |
|---|---|---|---|---|
| PRJ-01 | Create blank and from quote | In list; spend vs quote shown | M D | A |
| PRJ-02 | Expense with invoice photo and PDF | File opens after reload | M D | A |
| PRJ-03 | Invoice AI reading | Amount, date, vendor filled; editable | M | A |
| PRJ-04 | Split cost across sections | Sums match | M D | A |
| PRJ-05 | Labour entries | Priced from rates (known: no add button on phone) | M D | A |
| PRJ-06 | Paid and unpaid | Totals follow | M | A |
| PRJ-07 | Send expense or payment request | Client gets mail with working link | M | A |
| PRJ-08 | Payment plan with files | Saved, sent | D | A |
| PRJ-09 | Diary with notes and photos | Shown in order | M D | A |
| PRJ-11 | Rooms, sync from quote | Match the quote | M D | A |
| PRJ-12 | Pause, close, reopen with reason | Reason required; closed rejects new invoices | M D | A |
| PRJ-13 | Filters and sorting | Correct | M | A |
| PRJ-14 | Burndown and history | Numbers match entries | M | A |
| PRJ-15 | Delete | Confirmation; gone (known: desktop only offers it for locked ones) | M D | A |

## Clients

| ID | Case | Expected | On | How |
|---|---|---|---|---|
| CLI-01 | Create with GDPR consent | Saved with consent record | M D | A |
| CLI-02 | Invalid email, missing name, very long text | Inline message | M D | A |
| CLI-03 | Edit, search, delete | Works; confirmation on delete | M D | A |
| CLI-04 | Client page | Lists linked documents | M D | A |
| CLI-05 | One client per project | Cannot change once sent | M D | A |
| CLI-06 | After-sales: review, next project, bonus | Mails arrive; review page saves | M | A |
| CLI-07 | Another account opens this client by ID | Refused | - | A |
