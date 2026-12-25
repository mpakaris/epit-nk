# Surveys — Felmérések

## What it is
A digital site-survey tool that lets contractors document the scope of work room by room before writing a quote. Replaces paper sketches, photo folders, and voice memos.

## The problem it solves
Contractors visit a job site, take notes on paper or in WhatsApp, then try to reconstruct everything when writing the quote days later. Details get lost, rooms get forgotten, measurements are inconsistent. The survey module captures everything on-site, structured, in one place.

## Key functionality

- **Rooms / sections** — organise work by space (bathroom, kitchen, hallway). Each room has its own item list, photos, sketches, and dimensions.
- **Items per room** — line items describing the work: material, labour, or equipment. Items feed directly into the quote when imported.
- **Voice / AI dictation** — speak the work description; AI fills out the item list automatically.
- **Templates** — apply a pre-built section template to a room to pre-fill common item lists (e.g. full bathroom renovation).
- **Photos & sketches** — attach up to 10 (Basic) or 25 (Premium) photos per section; draw freehand sketches over photos.
- **AI layout analysis** — AI reads a floor-plan photo and suggests room breakdown.
- **Link to quote** — one survey can be imported into a quote; sections become quote sections with entries pre-filled.
- **Link to project** — a survey can be associated with a project for tracking purposes.
- **Share / transfer** — surveys can be shared with collective members or transferred between accounts.

## Availability

| Tier | Access |
|---|---|
| Free | 3 seed surveys (read-only on downgrade) |
| Basic | Unlimited; no AI dictation; 10 photos/section |
| Trial / Premium | Unlimited; AI dictation (20 calls/mo); 25 photos/section; videos |

## Routes
- `/felmeres` — survey list
- `/felmeres/[id]` — survey detail + room editor
- `/felmeres/[id]/tetelek/[entryId]` — item editor (mobile)
- `/felmeres/uj` — new survey wizard
