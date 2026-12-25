# Competitive Analysis — innonest.hu

> Competitor analysis, a point-in-time view. Not a description of our product: offline resilience and cross-contractor suggestions mentioned here are not built.

Primary competitor. Desktop-first, heavyweight SaaS targeting office-managed contracting businesses. Strong tool, wrong audience for solo contractors.

---

## Their product positioning

- Designed for someone sitting at a desk all day (office assistant, not the contractor himself)
- Small icons, dense UI, many functions — requires training
- No good mobile web app
- Focal point: desktop, business administration management
- Target: mid-size contracting companies with office staff

## Our positioning

- Designed FOR the contractor, not for someone managing contractors
- Mobile-first, phone-only workflow
- Voice/dictation over typing
- Minimal navigation depth, big touch targets
- Target: solo contractors + small collectives (2–6 people)

---

## Quote / Document comparison

Analysed against: a sample innonest work sheet PDF (kept under `docs/Quotes/`) (their "Munkalap" / Work Sheet format)

### Where we match or exceed them

| Feature | Innonest | OkosSzaki |
|---|---|---|
| Company name, address, tax number | ✅ | ✅ |
| Phone in footer | ✅ | ✅ |
| Document number | ✅ | ✅ |
| Issue date | ✅ | ✅ |
| Subject / Title | ✅ | ✅ |
| Client name + address | ✅ | ✅ |
| Line items: description + notes | ✅ | ✅ |
| Line items: quantity + unit | ✅ | ✅ |
| Line items: unit price | ✅ | ✅ |
| Net / VAT / Gross totals | ✅ | ✅ |
| Bank account in footer | ✅ | ✅ |
| Free text footer note | ✅ | ✅ |
| Signature lines | ❌ none | ✅ two lines |
| Sections with subtotals | ❌ | ✅ |
| Entry type (material / labour / transport / equipment) | ❌ | ✅ |
| Room measurements + area calculation | ❌ | ✅ |
| Deposit % / warranty months / payment terms | ❌ | ✅ |
| T&C attachment | ❌ | ✅ |
| Multilingual PDF (HU / EN / DE) | ❌ | ✅ |

### Where we have gaps (to close)

| Gap | Priority | Notes |
|---|---|---|
| **Company logo** on PDF | High | File upload in /profil + render top-right in PDF header |
| **Contractor email + website** in PDF footer | High | Fields exist in profile, just not rendered in PDF |
| **"Teljesítés" date** (performance date) | Medium | Hungarian legal concept: when work was performed. Distinct from quote start/end date. KATA contractors use quotes as near-invoices — this date matters for their records |
| **Per-line VAT rate** | Low | We apply one VAT rate per document. They support 0% per line. KATA contractors are all 0% anyway, so this only matters for mixed-rate edge cases |
| **"Közlemény"** (bank transfer reference note) | Low | Explicit field for payment reference text e.g. "rendelésszám" |

---

## Their structural weakness (cannot pivot away from)

They built for office administrators. Their existing customers expect the desktop experience.
Simplifying or going mobile-first would alienate their base.

This is a structural moat — not a feature gap we need to close, but a positioning advantage we need to amplify.

---

## Feature gaps they can copy (not a moat)

- Logo on PDF — they probably have this
- Email/website in footer — they probably have this

## Feature gaps they cannot copy easily

- Voice / dictation as primary input
- JARVIS-style AI routing (pre-fill from voice → bottom sheet confirm)
- Mobile-first UX optimised for one hand, sun glare, gloves
- Offline resilience for construction sites with poor signal
- Schwarmwissen quote suggestions (collective intelligence across users)
- Pre-Check (client questionnaire before site visit)

---

## Public site check (2026-12-25)

Read from innonest.hu, not from inside the app.

| Plan | Price + VAT / month | Users |
|---|---|---|
| Go | 3 990 Ft | 2 |
| Pro | 9 990 Ft | 10 |
| Max | 29 990 Ft | 50 |

- 14-day trial without a bank card. "Unlimited documents" in every plan and no fee per user are main selling points.
- Browser-based, phones included. How well it works on a phone is untested.
- Documents are created from each other: quote, order, worksheet, invoice request, invoice.
- Clients can sign or reject documents online in every plan, so "Signature lines: none" above does not mean they lack signing. The sender sees when a quote was opened.
- Invoicing runs through Számlázz.hu (Pro, or 790 Ft on Go). Projects and templates cost extra on Go.
- Tradesperson profiles: visible to logged-in users now, to anyone from January 2027 according to their FAQ. Reviews only from customers with a recorded job.
- No mention of AI or dictation found on the homepage.
- Audience: any small or medium business (services, warehouses, webshops, contractors). No trade focus.

---

## Open questions / things to investigate

- What does their mobile app actually look like? Test on iPhone.
- Who is their typical paying customer?
- Do they support collectives / shared workspaces?
- Do they have AI-assisted quote creation?
