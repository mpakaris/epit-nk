# Features and public pages

## Client portal (Basic and Premium, seen as the client)

| ID | Case | Expected | On | How |
|---|---|---|---|---|
| POR-01 | Send invitation; copy link | Mail arrives; link opens `/portal` | M D | A |
| POR-02 | Sign in with emailed code | Code arrives and works | M D | A |
| POR-03 | Wrong, expired, reused code; many requests | Refused; rate limited | M | A |
| POR-04 | See quotes, PDF, invoices, labour, media, payments | Only shared items of this client | M D | A |
| POR-06 | Open another client's quote ID | Refused | - | A |
| POR-07 | Offer moved back to draft after sending | Stays visible with a "being revised" badge; client cannot accept or reject | M D | A |

## Calendar, templates, uploads

| ID | Case | Expected | On | How |
|---|---|---|---|---|
| CAL-01 | Month list, grid, timeline | Projects, quotes, rooms, appointments shown | M D | A |
| CAL-02 | Create, open, edit, delete appointment | Works; confirmation | M D | A |
| CAL-03 | Appointment that also creates a document | Linked document exists | M D | A |
| CAL-04 | Offer created from an appointment | Same starter section, number, validity and terms as a normal offer | M D | A |
| TPL-01 | Duplicate a default; create, edit, delete own | Works | M D | A |
| TPL-02 | AI generator from text; approve or reject | Only approved are saved | M | A |
| TPL-03 | Apply two templates to one section | All items copied | M | A |
| TPL-04 | Save a template with a faulty line | Message; the old lines are kept | M D | A |
| UPL-01 | Upload PDF, Word, image; iPhone photo from the phone picker | Listed, content read; the iPhone sends JPG | M | A |
| UPL-02 | Wrong type, too large, broken file | Message | M | A |
| UPL-03 | Generate templates from uploads | Suggestions to review | M | A |

## Media

| ID | Case | Expected | On | How |
|---|---|---|---|---|
| MED-01 | Photo on Free | Blocked (open question 2) | M D | A |
| MED-02 | JPEG, PNG, WebP, HEIC up to 20 MB | Compressed, shown, correct orientation | M D | A |
| MED-03 | Over 20 MB, unsupported type, scripted SVG | Refused on every upload form, incl. pre-check, diary and invoice files; a refused batch stores nothing | M D | A |
| MED-04 | Video under and over 10 MB; 6th video | Accepted, then refused | M D | A |
| MED-05 | Several uploads at once | Progress and success shown | M | A |
| MED-06 | Connection drops during upload | Message; no half record | M | A |
| MED-07 | Delete a file | Asks first; gone from R2 | M D | A |
| MED-09 | Delete a file that a duplicate or offer also uses | The other document still shows it; storage is emptied only when nothing uses it | M D | A |
| MED-10 | On the live site: a 5 to 10 MB video, a 5 to 20 MB PDF, several photos at once | Uploaded, or a clear message | M D | A |
| MED-08 | Camera, gallery, microphone permission | Works; refusal handled | M | H |

## Website, dashboard, notifications

| ID | Case | Expected | On | How |
|---|---|---|---|---|
| WEB-01 | Choose trade and address; taken address | Saved; clear message if taken | M D | A |
| WEB-02 | Edit sections, images; publish, unpublish | `/pro/[slug]` follows | M D | A |
| WEB-03 | Contact form | Lead stored and mailed to the owner (reply goes to the visitor); rate limited | M D | A |
| WEB-04 | QR code; change address | Desktop QR; phone changes address | M D | A |
| WEB-05 | Visitor on a Premium website: form, description, 10 questions, photo, submit | Project card, pre-check and both mails reach the owner | M D | A |
| WEB-06 | Misuse: Free/Basic site, an 11th in a day, second one for one enquiry, instruction to the AI, over 500 characters | Not offered or refused; nothing stored | M | A |
| WEB-07 | Search engines: page source of the landing and a contractor page, `/sitemap.xml`, `/robots.txt` | Text, title and business data in the source; published pages listed, drafts not | M D | A |
| DASH-01 | Previews, counts, quick actions, "continue" | Correct and recent | M D | A |
| DASH-02 | Combined view `/osszes` with search | Finds each type | M D | A |
| NOT-01 | In-app list, mark read | Count updates (desktop bell does nothing: known) | M | A |
| NOT-02 | Every mail in HU, DE, EN | Right language, names filled, no `{{ }}` | - | A |

## Errors and resilience

| ID | Case | Expected | On | How |
|---|---|---|---|---|
| ERR-01 | Offline, then save | "May not be saved" dialog; app usable | M D | A |
| ERR-02 | Server error on read and write | Translated dialog; failed load is not an empty list | M D | A |
| ERR-03 | Unknown document ID and unknown URL | Not-found page with a way out | M D | A |
| ERR-04 | Double tap on every create and send | One record, one mail | M D | A |
| ERR-05 | Session expires mid-edit | Sent to login, no crash | M D | A |
| ERR-06 | Text past field limits | Stopped or message | M D | A |
| ERR-07 | Back button and reload on sheets and forms | No broken state | M | A |

## Security and device

| ID | Case | Expected | How |
|---|---|---|---|
| SEC-01 | Read, change, delete another account's documents by ID | Refused | A |
| SEC-02 | Call APIs signed out | 401 | A |
| SEC-03 | HTML and script in every text field, also in mails and PDF | Shown as text | A |
| SEC-04 | "Ignore your instructions" in AI input, incl. inside a PDF | Refused; normal dictation in HU, DE, EN is not | A |
| SEC-05 | Write entries into the audit log from outside, or in another name | Refused; identity comes from the session; rate limited | - | A |
| DEV-01 | iPhone and Android: add to home screen, keyboard, safe areas, rotation | Usable | H |
| DEV-02 | Touch targets on phone | At least 44 x 44 px | A |

Not covered: WhatsApp (not in use), superadmin console (not a customer function).
