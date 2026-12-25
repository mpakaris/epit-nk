# Project pipeline: design and user stories

> **Archived 2026-12-25.** All stories are finished or dropped. Kept for reference; open work lives in `openTask.md` (E6). Migrations 215-219 are applied. The work after `e6374c3` and the two `style(mobile)` commits is not committed or deployed, and has not been tried on a real phone or desktop with real data.
> Paths: `A/` = `src/app/[locale]/`. Line numbers move; search for the names.

## 0. Final status

- **Built:** `jobs` table and automatic grouping; project cards with search and filter; "+" creation; rename, close and reopen; one client per project; desktop project cards on the dashboard; demo support; follow-up step with the after-sales email.
- **Also fixed:** acceptance creates a project (F6), survey and pre-check access checks (S10, S12, S13, F7), prefill and survey-to-offer (F4, F9, F10).
- **Dropped by the owner:** combined list, Dock tabs, moving or merging documents.
- **Carried to `openTask.md`:** desktop pre-check pages (B7), stale data after edits (F3), small clean-ups and device testing (E6).

## 1. What changes

Today an open workspace Pod switches between document types (surveys, quotes, projects). Instead it shows **projects**, each with the documents it contains: Előzetes, Felmérés, Ajánlat, and the running work.

```
Személyes                            12
[ Keresés: projekt, ügyfél, cím       ]

Fürdőszoba felújítás     Ajánlat elküldve
Kovács Péter
[✓ Felmérés] — [✓ Ajánlat]

Tetőcsere                          Aktív
[– Felmérés] — [✓ Ajánlat ×2]

[ Több mutatása ]
```

### Decided by the owner

1. **No new word.** Users only ever see "Projekt". "Munka" as a name for this is rejected.
2. **No new screen.**
3. Workspace Pods stay: own colour, one open at a time.
4. The open Pod shows the last 3 active projects by default, and always the pipeline of each.
5. A search field in the Pod returns 3 results; "show more" returns more. It finds document names and client names. One client can have several projects.
6. The user never has to create a project first. The create screens offer: add to an existing project, or a new one made automatically. Fewer steps is better.
7. No database backup before this work. Real users: 2 testers and 1 superadmin.
8. Ajánlat is purple (`#6D3FD1`).

### Assumed defaults (overtaken by what was built)

- **D1.** The strip shows documents only. The state of the work is a badge, not a third step.
- **D2.** "Active" means not closed, so enquiries and open quotes count.
- **D3.** Transferring a document to a collective moves only that document, and the confirmation says so.
- **D4.** Dock after the merge (J10): Kezdőlap, Projektek, +, Naptár, Ügyfelek.
- **D5.** Phase D merges the three lists into `/projektek`.

## 2. Rules

**Naming in code.** `projects` already exists and means won work with costs, invoices and limits. The new parent table is called **`jobs`** in code only. Never show "job" or "Munka" to users. Do not put enquiries into `projects`: the client portal returns every `projects` row with a matching `client_id` (`api/portal/data`), so clients would see them.

**Data**
1. `jobs`: `title` (empty until renamed; the card then shows its leading document's name), `owner_id`, `collective_id`, `deleted_at`, timestamps, and since 219 `client_id` and `client_locked_at` (see rule 5).
2. Every survey, quote, project and pre-check belongs to exactly one job. There is no "unlinked" state.
3. A job lives in one workspace. A document only joins a job in its own workspace. A personal survey behind a collective quote stays a reference through `survey_id`.
4. A job never gives access to its documents. All existing per-document checks stay.
5. One client per project (owner, 2026-12-25; migration 219). `jobs.client_id` is the source; the database copies it to surveys, offers and projects, which the portal, PDFs and email read. Set from the card menu, documents only show it. Fixed once an offer is sent, also if the offer returns to draft. In a collective only the collective owner may pick, create or change the client; other members see its name and email. The owner accepts that editing a client's email moves portal access with it. Only a rename changes titles.
6. Moving is refused for documents that are read-only, locked, seed or in a pending transfer.
7. The UI creates at most one document of each type per job. Older data may hold more, and the card shows them all.
8. Closing a job does not change its documents. Jobs without live documents are hidden.

**Badge,** first match wins, derived and never stored:

| Situation | Badge |
|---|---|
| Job closed, or it has projects and all are closed | Lezárt |
| An open project | Aktív or Szünetel (from the project) |
| Accepted quote, no project | Elfogadva |
| Sent quote | Ajánlat elküldve |
| Draft quote | Ajánlat: Tervezet |
| Only rejected quotes | Elutasítva (stays active until the user closes it) |
| Survey only | Felmérés |
| Pre-check only | Előzetes |

Use existing translation keys where they exist.

**Strip:** Felmérés and Ajánlat always; Előzetes only if one exists. Present = filled with icon and check; missing = thin grey dash, never red. Do not rely on colour alone.

## 3. Working rules

- Rules for every agent in `openTask.md` apply: safe tests only, no commits, no migrations and no database calls unless the owner asks. The owner applies SQL by hand.
- Read `CLAUDE.md`, `docs/design/mobile.md`, `docs/architecture/data-model.md`, `docs/architecture/auth-and-permissions.md`.

## 4. Stories

### Phase A: repair the links

These exist in `openTask.md` with details. Do them first, in this order.

- [x] **A1 = F6.** Accepting a quote always leads to a project.
- [x] **A2 = S10, S12.** Server checks for `survey_id` and for the pre-check's `collective_id`.
- [x] **A3 = F9.** Survey to quote in one tap on mobile.
- [x] **A4 = F10.** The chosen workspace is respected, and not asked again when known.
- [x] **A5 = F4.** Pre-check fills in and links the survey or quote.
- [x] **A6.** "Revoke transfer" on mobile: the list page is no longer used; revoke is on the detail pages.

### Phase B: data

**J1. Every document belongs to a project group.** As a contractor I want my documents kept together per project, so that I do not have to link anything myself.
- **Status:** **done** (216, grouped by a trigger). `NOT NULL` is optional and carried to `openTask.md`.
- Ask the `advisor` to review the SQL before handing it to the owner.
- Migration 1 (next free number; 214 is the last today): table `jobs` following R12 (RLS, deny policy, indexes), and a nullable, indexed `job_id` on `surveys`, `quotes`, `projects`, `pre_checks`.
- The same migration groups existing rows, including soft-deleted ones: join by `quotes.project_id` first, then `survey_id`, only within the same workspace and owner, without conflicting clients and without mixing seed and real documents. Everything else gets its own job. A job whose documents are all deleted is marked deleted.
- If one survey feeds several quotes with different or missing clients, keep them apart.
- Migration 2, applied only **after** the new code is deployed and a query shows no empty `job_id`: `NOT NULL` on all four columns. The old code would fail with it.
- Include the check queries as comments. The owner reviews the testers' groups by hand.

**J2. New documents get their group automatically.** As a contractor I want to start with any document, so that I never create a project first.
- **Status:** **done** through the trigger and `src/lib/jobs.js`. The guard test is carried to `openTask.md`.
- One server helper, `src/lib/jobs.js`: takes the user, workspace, optional `jobId`, title and client; checks workspace, role and rule 6; returns a job or creates one.
- Use it at every place that inserts one of the four document types: `api/surveys`, `api/surveys/[id]/duplicate`, `api/quotes`, `api/quotes/ai-generate`, `api/quotes/[id]/accept`, `api/quotes/[id]/duplicate`, `api/quotes/[id]/duplicate-survey-media`, `api/projects`, `api/appointments` (3 places), `api/pre-checks`, `lib/seedPersonalDocs.js`, `lib/seedCollectiveDocs.js`, `lib/waAssistant/agentTools.js`, `lib/waAssistant/actions/createSurvey.js`. Search again for others.
- Same group as the source: quote from a survey, project from a quote, survey or quote from a pre-check. If the source is in another workspace: new group.
- Duplicating creates a new group, unless started inside a project.
- The three personal seed documents share one group; so do the collective ones.
- `A/ajanlatok/[id]/components/SectionPhotoZone.jsx` creates a survey only to store photos. It joins the quote's group and must not appear as a Felmérés; mark it with a flag.
- If the document insert fails, no empty group stays visible.
- A unit test fails when a document insert bypasses the helper.

**J3. Rename, close, reopen, move.** As a contractor I want to correct a wrong grouping, so that my list stays right.
- **Status:** **done**: rename, close, reopen and client (`PATCH /api/jobs/[id]`). Move dropped.
- `PATCH /api/jobs/[id]`: title, client, close, reopen. `POST /api/jobs/[id]/documents`: move a document into this job, or into a new one.
- Permissions as for documents (R3): the owner, or collective owner. Contributors cannot. Audit log (R17).
- Closing does not close running projects; tell the user if one is still open.

**J4. The rest of the app knows about groups.** As a contractor I want nothing to get lost when documents move or are deleted.
- **Status:** **done**: transfer, account deletion with pre-checks, `GET /api/jobs`, demo, data model doc. Stale data is F3.
- Transfer accept and retract (`api/transfer-requests`): the document gets a new group in the target workspace (D3).
- Collective deletion with document transfer (`api/collectives/[id]`): documents that end up with different owners get separate groups.
- `src/lib/softDeleteUser.js`, `scripts/purge-user.mjs`: include `jobs`. With it do S13 (pre-checks survive account deletion).
- `api/workspace/combined` returns jobs and pre-checks, respecting who may see each. Keep the effective user logic there (GM-5/6).
- `api/entity/data`: job changes must change the ETag (F3).
- Demo: `DemoContext.jsx` supports groups; bump `SEED_VERSION`.
- Update `docs/architecture/data-model.md`.

### Phase C: the Pod (mobile)

**J5. The open Pod shows my last 3 active projects.** As a contractor I want to see where each project stands, so that I know what to do next.
- **Status:** **done** on mobile, without the `/projektek` link.
- `components/mobile/pods/PodStack.jsx`: replace the type tiles and "Folytasd, ahol abbahagytad" with search and project cards.
- Card: title, client, badge, strip. Client name only if the user may see that client.
- Order: latest activity in any document of the project. Count in the Pod strip = active projects, real number.
- "Több mutatása" loads up to 10 in place, then a link opens `/projektek` in the same workspace.
- Empty: one sentence and a button to create the first document. Frozen, loading and contributor states still work. Includes F8 and F11.
- Put the badge, strip and order logic into a pure file with unit tests for every row of the badge table.

**J6. Tapping a project shows its documents.** As a contractor I want to open or add a document from the project.
- **Status:** **done**: documents open from the card, "+" adds them, rename, close and reopen in the menu. Move dropped.
- The card opens in place, one at a time. One row per document with its own status; accepted quotes first, then newest.
- Existing document: opens it. Missing one: quiet "Hozzáadás". The next logical step is the main button: Ajánlat készítése, or start the project once a quote is accepted.
- Menu on the card: rename, close or reopen. Menu on a document row: move to another project.
- Contributors see everything they see today, without create actions. Tier gates apply (R9).

**J7. Search in the Pod.** As a contractor I want to find a project by its name, a document's name, the client or the address.
- **Status:** **done** in the Pod.
- Searches the open workspace, ignores accents and capitals, includes closed projects (marked Lezárt), covers all projects and not only the loaded ones.
- 3 results, "Több találat" up to 10 in place, then "Összes találat (n)" opens `/projektek` with text and workspace carried over.
- In a collective only the user's own clients are searchable.
- With the keyboard open the field moves to the top and results stay visible. The Pod scrolls inside a scrolling page today; test on a small iPhone and on Android.

**J8. Creating a document: one line instead of a step.** As a contractor I want a new project by default, and to pick an existing one if I need to.
- **Status:** **replaced** by the card "+".
- On the details screen of new survey, new quote, new project and pre-check: a row "Projekt: Új projekt [Módosítás]". Módosítás opens a searchable list of this workspace's projects in a `Sheet`.
- Started from a project, survey, quote or pre-check: that project is preset.
- If the chosen client has active projects, show a hint such as "2 aktív projekt". Never choose one automatically.
- A new project takes the title the user typed. Changing the workspace resets the choice.
- Add "Új projekt" to `CreateSheet` in `Sheets.jsx`.
- Check copy that becomes wrong, e.g. that accepting a quote "creates a project".

**Phase C is done when,** on a phone in HU, DE and EN: pre-check → survey → quote → accept → running project ends up as **one** card; a lone quote shows as one card; moving a document works; and the client portal shows exactly what it showed before.

### Phase D: one list (optional for launch)

**J9. `/projektek` shows projects and can switch to documents.** As a contractor I want one place for everything.
- **Status:** **dropped** on mobile.
- Switch: Projektek (default) / Felmérések / Ajánlatok / Előzetes. One kind of row at a time; no mixed view.
- Sorting and status filters go into one "Szűrő" sheet, depending on the type.
- Transfer, revoke, duplicate, PDF, resend and delete stay in the document's menu. Nothing from today's lists gets lost: make a checklist from the four list files first.
- Type, search and workspace are in the URL. Today the lists ignore query parameters and reset to personal.
- `/projektek/[id]` stays the page for running work.

**J10. Old lists and Dock.** As a contractor I want a simple bottom bar. Only after J9 covers everything.
- **Status:** **done** differently: redirects and a floating "+".
- `/felmeres`, `/ajanlatok`, `/elozetesek` redirect to the right type on mobile; detail and create pages stay. Keep `/demo` working.
- Back buttons in the detail pages return to the same type, search and workspace.
- Dock: fixed tabs (D4). Retire `/osszes`.

**J11. Desktop.** As a desktop user I want the same projects. Separate UI tree (R1).
- **Status:** **done** for project cards on the dashboard. Combined list dropped; pre-check pages are B7.
- From phase B on, desktop must keep working unchanged: its creations get groups automatically.
- Later: project cards on the dashboard, the project row in create forms, a combined list. Desktop has no pre-check pages yet (B7).

## 5. Test data (owner's call)

The new structure only adds a table and columns, so no cleanup is needed to build it.

If the local test accounts should go: use `scripts/purge-user.mjs` per account, first with `DRY_RUN=1`. The owner confirms the account list before anything is deleted; it cannot be undone. **Never reset the whole database or R2 bucket:** they also hold the price database, knowledge base, platform templates and plan settings.

## 6. Not part of this

- **Pricing by project** (Free: 1 in total; Basic and Premium unlimited): idea only. Plans stay as in `PRICING.md`; no gate counts jobs.
- **AfterSales:** later. Reminders after a project closes: call the client, ask if they are happy, ask for a review (every client, not only happy ones), note further work.
- Digital signature, own invoicing.
