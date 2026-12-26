# Collective permissions audit, 2026-12-26

**Verdict: not working as designed.** Outsiders are kept out and documents cannot be created or deleted by contributors, but a contributor can change things that are not theirs.

## Status after the fixes (same day, uncommitted, not deployed)
Findings 1-10 and 12 are fixed on the server, plus two found in review: any user could edit or delete **any** offer line by id, and could take over other people's diary photos. Refusals now answer `OWNER_ONLY`, shown as "This is allowed only for the owner" (hu/de/en). Desktop shows the owner's controls to contributors. Live re-run of 133 actions: no leak (the two flagged were a silent reset to personal and data left from the first run), offer drawings still owner-only. A second pass closed the gaps found in review (ids from other documents, other users' templates, survey copies, sharing after removal, closed offers, frozen collectives) and lets contributors add drawings and photos to offers; live re-run: 136 actions, no leak. Refusal tests: `tests/unit/collectivePermissions.test.js`. The text below is the state **before** the fixes. Open items: `openTask.md`.

## Rule tested
- The collective owner may do everything, including with contributors' entries.
- A contributor may not create or delete documents; they add entries and edit or delete only their own.
- Someone outside the collective gets nothing.

Deleting *own entries* is counted as allowed (CLAUDE.md). Confirm if it should not be.

## How
Local dev server against the real database. Collective "Claude Audit (teszt)": `claude@anthropic.com` owner, `TestUser1`/`TestUser2` contributors. One survey, offer and project created by the owner. 132 API actions, each checked against the database; screens opened on desktop (1440 px) and phone (390 px). Profile emails were blanked during the run so no mail went out, then restored.

## What holds
- Stranger: cannot open, add, edit or delete anything (switching into the collective is silently reset to personal).
- Contributor: cannot create, rename, delete, accept or send documents, manage members, the payment plan or share links; cannot edit or delete the owner's rooms, items, lines, expenses, hours, diary notes, drawings or photos. A second contributor cannot touch the first one's entries.
- Owner: can edit and delete every contributor entry, and approve expenses. The one failure is finding 12.

## Leaks and faults on the server
| # | Severity | What a contributor can do | Where | How proven |
|---|---|---|---|---|
| 1 | High | Raise an **already approved** expense (5 000 to 900 000) and it stays approved | `api/invoices/[id]` PATCH | live |
| 2 | High | Mark own unapproved expense as paid; make own expense visible to the **client** in the portal | same | live |
| 3 | High | Add a line into any offer section by its id, including in the owner's **personal** offer | `api/quotes/[id]/entries` POST does not check `section_id` | live |
| 4 | High | "Generate items" (AI) on the owner's survey room can remove or rewrite the **owner's** items | `api/surveys/[id]/entries/[entryId]/generate-items` | code only (fix verified live later) |
| 5 | High | Delete own room and the owner's item inside it is destroyed | `api/surveys/[id]/entries/[entryId]` DELETE | live |
| 6 | Medium | Copy the collective's whole survey into their personal workspace (13 rooms, 6 items) | `api/surveys/[id]/duplicate` | live |
| 7 | Medium | Change the survey's property data (plot size, notes) | `api/surveys/[id]` PATCH, property fields | live |
| 8 | Medium | Sign an offer line with someone else's name | `quotes/[id]/entries` POST takes `created_by_name` from the body | live |
| 9 | Low | Delete own offer section: the owner's line in it is moved out | `quotes/[id]/sections/[sectionId]` DELETE | live |
| 10 | Low | Delete own project section: the owner's expense in it is unassigned | `projects/[id]/rooms/[roomId]` DELETE | live |
| 11 | Info | Cannot add a drawing to an offer (403), although own entries are allowed | `quotes/[id]/drawings` POST | live |
| 12 | Bug | Editing hours without sending the hourly rate fails, also for the owner (the screens send it) | `api/labour-entries/[id]` does not load `hourly_rate` | live |

Also by code reading: adding survey items and deleting a room skip the frozen-collective check.

## Buttons offered to a contributor that the server refuses
| Screen | Desktop | Phone |
|---|---|---|
| Survey | Actions: Edit, **Delete** survey. Owner's room: Rename, Dimensions, Apply template, Note | Owner's room menu: Edit, Dimensions, **Delete** |
| Offer line of the owner | Edit dialog with **Delete** and Save | Edit sheet with **Delete** and Save |
| Project | Status Active / Paused / Closed; menu "Edit" | none seen |
| Owner's diary note | Editable form with Save and the publish switch | read only |

Desktop shows no "you are a contributor" note on the survey or project; the phone does.

## Not covered
- AI routes were not run in the audit. After the fix, "generate items" was run live: a contributor removes only own items. That run also showed AI removals had never worked (missing `deleted_at` column); fixed.
- Real file uploads, sending to a client, transfers between workspaces, frozen or read-only documents.
- Phone survey item sheet; the phone screens had another session's unfinished refactor in them.
- The client portal's view of the data.
