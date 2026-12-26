# Mobile code map (refactoring backlog)

Snapshot: 2026-12-26, commit `fa36f4d` plus uncommitted desktop work. Nothing was changed in the code. Line numbers will drift.

**Method:** import graph from all routes, duplicate-block and component outline scripts, ESLint unused-variable run, and reading of the code (logic and structure read with inline styles and SVG paths stripped; long JSX files partly by outline). Savings and target sizes are rough estimates.

**Targets (decided by the owner, 2026-12-26):** SOLID code, maximum reuse, **no source file over 500 lines**. The rule is R20 in `CLAUDE.md`.

## Status (2026-12-26, fourth pass, not committed yet)

✅ done · 🟡 partly · ⬜ open. The findings below are the original snapshot; line numbers and sizes there are old.

| Section | State | What is left |
|---|---|---|
| 3 Unreachable files | ✅ | only the JARVIS sheet (owner decides) |
| 4.1 Dead mobile branches | ✅ | |
| 4.2 Unused code | 🟡 | about 40 half-used variables (one half of a state pair, API routes) |
| 5 Shared components | 🟡 | exact copies merged; AI busy screen, dictation sheet, detail pods and sheet rows are shared; other near-copies and tokens are open |
| 6 One item editor | ✅ | shared parts in `components/mobile/itemForm/`, `hooks/useProductSearch.js`, `lib/productLink.js`; each sheet keeps its own footer and saved fields |
| 7 Hooks and lib | 🟡 | most of 7.1, 7.3, 7.4 |
| 8 Split plan | 🟡 | whole components moved to own files; the large single components are open |
| 9 Rule violations | ⬜ | R2, R7, R8 |

**Still over 500 lines** (translations exempt): 27 files. Largest: `OfferDetailDesktop` 2,137 · `ProjectDetailMobile` 1,885 (diary and invoice sheets now in `projektek/mobile/detail/`; next: the add-invoice sheet and the pods) · `OfferDetailMobile` 1,878 · `ProjectDetailClient` 1,596 · `ElofizetesPageMobile` 1,510 · `ElofizetesDesktop` 1,347 · `SurveyDetailMobile` 1,307 · `TemplateFormSheet` 1,153 · `NewSurveyMobile` 1,046 · `ClientsDesktop` 1,010. Each is one large component, so the next step is breaking up components (state into hooks, sections and sheets into files), checked on a phone.

## 1. Summary

About 32,000 lines of mobile code. Realistic target: **25-30 % smaller** with no change in behaviour.

| # | Waste | Est. lines saved | Risk | Section |
|---|---|---|---|---|
| A | Files no route reaches | ~3,200 mobile + 570 shared | Low | 3 |
| B | Dead branches and unused code in live files | ~600-800 | Low | 4 |
| C | Same UI written again instead of a component | ~1,500-2,500 | Medium | 5 |
| D | Three item editors for one job | ~900-1,100 | Medium-high | 6 |
| E | Logic in screens instead of hooks/services | ~500-800 | Medium | 7 |

Exact copy-paste is only ~4 % (915 of 23,000 significant lines). The waste is mostly **same job, rewritten**.

```
screens (huge)                         what they should use
------------------------------------   -------------------------------------
ProjectDetail  3,321  90 useState  ┐
Sablonok       2,986  75           │   ui/       Button, Field, Pod, Chips...
OfferDetail    2,402  58           ├─> patterns/ DetailShell, ItemForm,
SurveyDetail   2,187  61           │             ProductPicker, AiWorkingSheet
Elofizetes     1,521  44           │   hooks/    useCheckout, useProductSearch...
Items (survey) 1,452  37           ┘   api/      fetchJson + per-domain calls
```

## 2. Decisions

**Decided and ✅ done (`8db45c9`):** the old mobile list screens and the parts only they used are deleted. `docs/design/mobile.md` now points to another screen. `useMobileListRedirect` stays.

**Still open:**
- ⬜ **JARVIS voice sheet** (`JarvisSheet`, 334 lines): its only button is inside `{false && ...}` in `DashboardMobile` (~819), so nobody can open it. Delete, or keep for a relaunch? A kept feature should live behind a feature gate, not `false &&`.

## 3. A: Unreachable files

No route imports them, directly or indirectly.

| State | File | Lines | Note |
|---|---|---|---|
| ✅ deleted | `felmeres/mobile/SurveyListMobile.jsx` | 571 | `docs/design/mobile.md` says to copy it: update the doc |
| ✅ deleted | `ajanlatok/mobile/OfferListMobile.jsx` | 503 | |
| ✅ deleted | `projektek/mobile/ProjectsListMobile.jsx` | 503 | only imported by `ProjectsListClient` |
| ✅ deleted | `projektek/ProjectsListClient.jsx` (shared) | 567 | nothing imports it |
| ✅ deleted | `components/mobile/DocumentListPage.jsx` | 366 | |
| ✅ deleted | `components/mobile/ItemCard.jsx` | 317 | via `ProjectsListClient` only |
| ✅ deleted | `components/mobile/FloatingNav.jsx` | 234 | via `Sidebar.jsx`, itself unreachable |
| ✅ deleted | `components/MobileFAB.jsx` | 117 | also orphans `InvoiceSnapModal` (332), `QuickSnapModal` (327) |
| ✅ deleted | `components/mobile/SheetFooterActions.jsx` | 112 | good component, never used: **adopt it** (5.1) or delete |
| ✅ deleted | `components/mobile/ConfirmDialog.jsx` | 68 | |
| ✅ deleted | `components/mobile/WorkspaceSectionHeader.jsx` | 80 | |
| ✅ deleted | `components/mobile/StatusBadge.jsx` | 38 | via `ItemCard` only |
| ✅ deleted | `components/mobile/ExpandButton.jsx` | 29 | |
| ⬜ | `components/mobile/JarvisSheet.jsx` | 334 | imported, but only openable from a `{false && ...}` button (section 2) |

After deleting, `PodList` has one user left (`KollektivakMobile`).

`PortalShareSection` is in use again. ✅ Also deleted (`8db45c9`): `Sidebar`, `ClientDetailModal`, `CalendarWidget`, `SectionCard` (quotes), `PropertyInfoSection`, `SurveyEntryCard`, `CollectiveCard`, `InvitationCard`, `DiaryDetailSheet`, `BannerEditor`, `OnboardingModal`, `UpcomingEvents`, `preview/*`, `Badge`, `EmptyState`, `EntitySelector`, `LocaleSwitcher`, `WorkspaceBadge`.

## 4. B: Dead code inside live files

### 4.1 Mobile branches that can never run (the page already returned the mobile component)

| State | File | What |
|---|---|---|
| ✅ file gone | `felmeres/uj/NewSurveyDesktop.jsx` | mobile step 2/3 markup after the `!isMobile` block (from ~511) |
| ✅ | `ajanlatok/uj/page.js` | "Mobile step 2" block (~587 to end) |
| ✅ | `projektek/uj/page.js` | mobile step 1, top bar, sticky submit (~152 on) |
| ⬜ | `ugyfelek/uj/page.js` | mobile step 1, top bar, sticky submit |
| ⬜ | `projektek/[id]/ProjectDetailClient.jsx` | mobile options button + sheet (~1735-1810) and `.show-mobile` FAB (~1811-1831), all after `return <ProjectDetailMobile>` |

`ProjectDetailClient` also runs all its hooks and effects on phones before returning the mobile screen. Split it so the choice happens first.

`QuickCostSheet` (453) and `QuickDiarySheet` (436) live in `components/mobile/` but **only desktop can show them now** (opened from `ProjectDetailClient`, after the mobile return). They are not dead. Move or replace them in the desktop pass.

### 4.2 ⬜ Unused variables, state and components (ESLint: 160 in mobile files, 153 today)

| File | Count | Biggest items |
|---|---|---|
| `ProjectDetailMobile` | 41 | `CloseBtn`, unused state (`contextMenuItem`, `expandedLabourId`, `shareLinks`, ...) |
| `DashboardMobile` | 18 | `ContinueCard`, `StatMini`, `ActivityRow`, `SectionHeader`, `LatestRow`, `EmptyCreateTile`, `CreateFirstRow`, 9 `Ico*` (~200 lines) |
| `ProfileMobile` | 17 | old subscription handlers; `/profil` is info-only now. The `cancelPrem` and `cancelCol` sheets (~898-975) are never opened (~170 lines total) |
| `OfferDetailMobile` | 15 | `EntryTile`, `attachTerms` |
| `SurveyDetailMobile` | 12 | |
| `NewSurveyMobile` | 11 | pre-check send state (`pcEmail`, `pcPhone`, `pcName`, `handlePcCopyLink`) |
| `ItemsMobile` | 7 | `TypeChip`, `TRADE_COLORS` |
| others | 39 | |

## 5. C: Missing or unused components

### 5.1 ⬜ Primitives (`components/mobile/ui/`)

| Component | Today | Replaces |
|---|---|---|
| `Icon` (use `lucide-react`, already installed) | 692 inline `<svg>` in 41 files; `ChevL/CheckSvg/SpinSvg` redefined in 4 files | icon constants and inline paths |
| `Button` / `SheetFooterActions` | ~770 raw `<button>`, footer buttons restyled each time | primary/secondary/danger pills |
| `CloseButton`, `SheetHeader` | X icon 39 times in 15 files, although `Sheet` has a `title` prop | hand-built sheet headers |
| `Field`, `TextInput`, `MoneyInput` | `FLD`, `FIELD_INPUT` + `EField` (x2), `Fld`/`FldInput`, `Field`/`INPUT_STYLE`; 182 raw `<input>` | 5 versions of one field |
| `Chips` (type, unit, filter) | written per screen | |
| `QtyStepper`, `TotalBox` | item sheets, labour sheet, invoice items | |
| `Pod` | `InfoPod` + `SectionPod` in 3 detail screens, `Pod` in 2 more | ~5 copies |
| `ActionSheet` / `SheetRow` | `SheetRow` defined 6 times; `BottomSheet` already exists | |
| `ConfirmSheet` | `DeleteSheet` x3, `ConfirmSheet`, per-screen delete sheets; `ConfirmModal` exists | |
| `Toast` | `ProfileMobile`, `WebsiteMobile` | |

### 5.2 ⬜ Patterns

| Component / hook | Copies |
|---|---|
| `CompactHeader` + `useCompactBar(scrollRef)` | identical in OfferDetail, SurveyDetail, ProjectDetail, Sablonok |
| `DetailShell` (header, scroll area, pods, bottom bar) | the three detail screens |
| `AiWorkingSheet` (pulsing sparkle, status, error) | OfferDetail, SurveyDetail/Items, NewSurvey (x2), OfferNew |
| `AiDisclaimerCard` | defined 3 times |
| `DictateSheet` (text + mic, then review) | OfferDetail, SurveyDetail |
| `MediaDrawer` + `Lightbox` | OfferDetail, SurveyDetail, ProjectDetail |
| Upgrade prompt sheet | OfferDetail, SurveyDetail, Sablonok and others, although `UpgradePrompt` exists |
| `MobilePage` (PageHeader + Menu/Notif sheets + Dock) | Dashboard, Calendar, Kollektivak |
| `StepHeader`, `ChoiceCard` (create wizards) | OfferNew, NewSurvey, ProjectNew, Sablonok |

### 5.3 ⬜ Design tokens (breaks rule R7 today)

Literals in mobile: `#0E1116` 436x (is `--m-ink`), `#5A5F68` 290x (`--m-ink-2`), `#B71C1C` 139x (`--m-danger`), Bricolage font string 229x, card shadow 51x. `CARD_SHADOW` is declared in 10 files; module colours (`SURVEY_BG`, `PROJ_BG`, `CLIENTS_*`) are redeclared in 3-4 files each, although `--m-*` tokens exist. `STATUS_STYLE`, `TRADE_ORDER`, `TRADE_COLOR`, `TYPE_META` are also declared more than once.

Fix: add `--m-shadow-card`, `--m-shadow-row`, `--m-font-head`; a few `.m-*` classes; one `lib/mobileStatus.js`.

## 6. D: One item editor instead of three ⬜

| Quote | Survey | Template |
|---|---|---|
| `OfferItemSheet` (408) in `OfferItemsMobile` | `ItemSheet` (388) in `ItemsMobile` | `EntrySheet` (381) in `SablonokMobile` |

Same layout: type grid, description, quantity stepper + unit chips, unit price + total, notes, product link, product search sheet, save / save-and-next / delete.

Proposed:

```
ItemForm (accent colour, units, field mapping)
 ├─ TypeGrid · QtyStepper · UnitChips · UnitPriceTotal
 ├─ LinkedProductCard
 └─ ProductPickerSheet ── useProductSearch(query)   (6 fetch sites today)
adapters: quote (work_description, amount_huf) | survey (description, suggested_*) | template (name, qty_rate)
```

Also shared: `ItemRow`/`EntryRow`/`PendingItemRow`, `ProductSubCard` (x2), `TypeIcon` + `TYPE_META` (x2, identical), `SwipeToDismiss` (x2, "copied from ItemsMobile").

The copies have already drifted. Settle these while merging:

- ⬜ **Bug:** the survey quantity field strips every non-digit (`ItemsMobile` ~522), so "2.5" becomes 25. The column is decimal and the quote sheet accepts decimals.
- Survey cards and sheet print "Ft" and ignore the user's currency.
- Supplier filter chips exist in quote and template pickers, not in the survey picker.

## 7. E: Services, hooks and lib

UI trees stay separate (R1). **Logic does not have to.** Tracing which screens reach which endpoint (through imports and `AppContext` actions; static, not run in the app): mobile screens use 113, desktop screens 122, **105 are used by both**, 8 only by mobile, 17 only by desktop. So nearly every change to a call or its error handling has two places to go. Put logic in `lib/` and `hooks/` and both trees use it. A change there affects both, so check both.

The one-sided endpoints are worth a look in the desktop pass, as possible feature gaps. Mobile only: invoice approve and send, pre-check question generation and e-mail. Desktop only: quote client comments, quote PDF, diary sharing, invoice splits and invoice media.

### 7.1 Pure functions (`lib/`), safest first

| State | Module | Takes over | Copies today |
|---|---|---|---|
| ✅ `8db45c9` (as `lib/calendarEvents.js`) | `lib/calendar.js` | `toDay`, `diffDays`, `buildEvents`, `assignLanes` are **identical** in `CalendarMobile` and `CalendarDesktop`; `buildMonthData` nearly | 2-3 |
| ⬜ | `normalizeHU` (exists in `lib/utils.js`) | local `norm = s => s.normalize('NFD')...` | 9 |
| ⬜ | `lib/person.js` | `getInitials` / `initials`, `avatarColor` | 6+ / 2 |
| ⬜ | `lib/statusStyles.js` | `STATUS_STYLE`, `STATUS_COLOR(S)`, `QUOTE_STATUS`, `QUOTE_BADGE`, project status styles | 6+ |
| ⬜ | `lib/calculations.js` | quote total `reduce(... amount_huf)` | 26 |
| ⬜ | `lib/passwordRules.js` | password checks in both profiles, invitation page, `AuthModal` (different wording each; R19 applies) | 4 |
| ⬜ | `trialDaysLeft()` next to the billing rules | profile and subscription screens, both trees | 4 |
| ⬜ | `scanInvoice()` in `lib/invoicePages.js` | OCR + AI + field mapping in `ProjectDetailMobile`, `QuickCostSheet`, desktop `NewExpenseModal`; `InvoiceCapture` already uses the lib. The copies differ slightly | 3 |

### 7.2 🟡 API layer

✅ `d328c62`: every `/api/` call in the signed-in app goes through `apiFetch` / `fetchJson` (`docs/design/feedback.md`), enforced by a test. ⬜ No per-domain `lib/api/*` modules.

`lib/api/{quotes,surveys,projects,payments,billing,website,...}.js` on the existing `fetchJson`. Today: 181 raw `fetch` calls in 28 mobile files; `fetchJson` is not used by any file.

Extend `fetchJson` first: it throws only the message. Screens also need `status` and `code` (`LIMIT_REACHED`, read-only handling in `useReadOnlyUpgrade`). One error path then covers R10.

### 7.3 ⬜ Hooks

| Hook | Takes over | Used by |
|---|---|---|
| `useCheckout` | checkout, polling, `storage`/`message` listeners, activate, close | `ElofizetesPageMobile` and `ElofizetesDesktop` (same handlers in both), leftovers in `ProfileMobile` |
| `useSubscriptions` | status, history, cancel, resume, portal, change plan, upgrade | same |
| `usePaymentPlan(projectId)` | add, upload, send, edit, paid, delete | `ProjectDetailMobile`, `ProjectDetailClient` |
| `useInvoiceDraft` | pages, analyse, edit, submit | `ProjectDetailMobile`, `QuickCostSheet` |
| `useDiaryEntry` / `useLabourEntry` | form, photos, save, delete | `ProjectDetailMobile`, `QuickDiarySheet` |
| `useProjectFinancials` | ~150 lines of memos | `ProjectDetailMobile` |
| `useProductSearch` | query, sources, filter (6 fetch sites + desktop `ProductPicker`) | item editors |
| `useDocPermissions(doc)` on `lib/permissions.js` | owner / role / frozen / read-only (21 membership lookups in 12 files). R3, R18: consult advisor, add refusal tests | detail screens |
| `useWebsiteBuilder` | autosave, publish, theme, slug check and save | `WebsiteMobile`, `SlugSetupMobile`, desktop website |
| `useWorkspaceOptions` | personal + collectives with colour and role | OfferNew, NewSurvey, ProjectNew, InvoiceCapture |
| `useNotifications`, `usePendingItems` | list, unread, mark read; invitations, transfers | Dashboard, Kollektivak, desktop bell |
| `useSendPortal` | send the client portal e-mail | `ClientDetailMobile`, desktop `SendPortalModal` |
| `useMediaUpload` | media and drawings (inline in OfferDetail JSX) | detail screens |
| `useNavPrefix` | `isDemoMode ? '/demo' : ''` in 16 files | all |

### 7.4 ⬜ More shared UI found on the second reading

| Component | Copies |
|---|---|
| `RoomMedia` (photo and sketch tiles), `ItemList`, `CostSummary` | survey `RoomCard` and `OfferRoomCard` (its own comment says it mirrors the other) |
| `WizardShell` + `WizardFooter` (step counter, card context, back + next) | OfferNew, NewSurvey, ProjectNew |
| `WorkspacePicker`, `ClientSelect` (select + quick create + owner-only note) | the three create screens |
| `DictateTextArea` (textarea, mic, append transcript), `LabourOnlyToggle` | NewSurvey, OfferNew, OfferDetail, SurveyDetail |
| `ListSheet`, `PendingBanner` | two near-identical sheets and banners in `DashboardMobile` |

### 7.5 Behaviour to check while refactoring (noticed in the code, not reproduced)

- ⬜ **Offer duplication in `OfferNewMobile`** copies sections and entries from the phone, one request each, so it can fail half-way. `/api/quotes/[id]/duplicate` exists (used by OfferDetail). Extend it for section selection.
- ⬜ **Collective colours:** OfferNew and ProjectNew call `podColor(collective_id)` and skip `color_slot`, so a collective may get a different colour there.
- ⬜ **`DashboardMobile` compact header** listens to `window.scrollY` (~372); if the page scrolls inside `.m-root`, it never fires.

## 8. Split plan: every mobile file over 500 lines

⬜ unless marked. 15 files at the time (the 3 dead lists are deleted). Do sections 3-7 first: they shrink these before any split.

**Layout**

```
app/[locale]/<module>/mobile/
  <Screen>Mobile.jsx        composition only: which section, which sheet is open
  <screen>/sections/*.jsx   what is on the page
  <screen>/sheets/*.jsx     one sheet per file
  <screen>/use*.js          state and handlers for this screen
components/mobile/ui/        primitives (5.1)
components/mobile/patterns/  CompactHeader, ItemForm, WizardShell...
hooks/ , lib/                logic shared with desktop (7)
```

Each sheet owns its own form state. The screen keeps only "which sheet, for which record". That is what removes most of the 37-90 `useState` per screen.

Numbers are estimated lines per new file. All must land at 500 or below; aim for under 350 so there is room to grow.

### 8.1 `ProjectDetailMobile` 3,321 (one component, 90 `useState`) ⬜

| New file | From (~lines) | Est. |
|---|---|---|
| `ProjectDetailMobile` (header, pods, open sheet) | 1289-1376 | 250 |
| `sections/OverviewPod` + `CostChart` | 1379-1506 | 220 |
| `sections/RoomsPod` + `RoomSheets` | 1507-1589, 1866-1977 | 220 |
| `sections/InvoicesPod` (search, filters, list) | 1590-1712 | 160 |
| `sections/DiaryPod`, `sections/PaymentsPod` | 1713-1834 | 90 + 80 |
| `sheets/AddInvoiceSheet` + `InvoiceItemEditor` (on `ItemForm` parts) | 1978-2223 | 180 + 180 |
| `sheets/InvoiceDetailSheet` | 2224-2388 | 200 |
| `sheets/DiaryDetailSheet`, `sheets/DiaryAddSheet` (one shared `DiaryForm`) | 2389-2533, 2946+ | 180 + 120 |
| `sheets/LabourSheet` | ~3100-end | 220 |
| `sheets/PaymentSheets` (add, edit), `sheets/SendInvoiceSheet` | 2702-2945 | 220 + 130 |
| `sheets/ProjectMenuSheets` (menu, edit, delete, target, status) | 2534-2701 | 220 |
| hooks: `useProjectFinancials`, `useInvoiceDraft`, `usePaymentPlan`, `useDiaryEntry`, `useLabourEntry` | logic ~330-1285 | 80-200 each |

### 8.2 `SablonokMobile` 2,986 ⬜

| New file | Est. |
|---|---|
| `SablonokMobile` (tabs, search, trade groups) | 350 |
| `TemplateRow` / `TemplateDetail` | 250 |
| `EntrySheet` → `ItemForm` adapter | 120 |
| `form/TemplateForm` (step switch only) | 120 |
| `form/StartStep`, `form/PickDefaultStep`, `form/NameStep` | 100 + 180 + 100 |
| `form/AiSteps` + `useTemplateAi` | 250 + 120 |
| `form/ManualEditor` (section pods, rename) | 250 |
| `gallery/QuoteGallerySheet`, `gallery/GenerateProgressSheet`, `gallery/AiGeneratorSection` | 200 + 120 + 80 |

### 8.3 `OfferDetailMobile` 2,402 ⬜

| New file | Est. |
|---|---|
| `OfferDetailMobile` | 250 |
| `sections/GeneralPod` (client, data, media), `SectionsPod`, `TermsPod` | 250 + 120 + 80 |
| `OfferRoomCard` (on `RoomMedia`, `ItemList`) | 180 |
| `sheets/SectionEditSheet`, `MetaSheet`, `SendSheet`, `ClientSheets`, `ActionSheets` | 100 + 120 + 180 + 150 + 200 |
| `sheets/DictateSheets`, `MediaDrawer` (shared with survey) | 150 + 150 |
| `useOfferDetail`, `useOfferDictation` | 250 + 150 |

### 8.4 `SurveyDetailMobile` 2,187 ⬜

`RoomCard` alone is ~550 lines, so it splits too.

| New file | Est. |
|---|---|
| `SurveyDetailMobile` | 300 |
| `room/RoomCard`, `room/RoomMedia`, `room/RoomItems`, `room/AreaSummary` | 200 + 130 + 150 + 60 |
| `room/DictateWorkSheet` | 100 |
| `sheets/MetaSheet`, `PropInfoSheet`, `SurveyMenuSheets`, `MediaDrawer` use | 80 + 180 + 200 + 100 |
| `useSurveyDetail`, `useRoomDictation` | 250 + 150 |

### 8.5 `ElofizetesPageMobile` 1,521 ⬜

| New file | Est. |
|---|---|
| `ElofizetesPageMobile` | 200 |
| `MySubscriptionPod`, `PlanCards`, `CollectiveCards` | 200 + 180 + 180 |
| `sheets/CollectiveSheets` (create, activate, change plan, cancel, resume), `sheets/SubscriptionSheets` | 300 + 150 |
| `useCheckout`, `useSubscriptions` (shared with desktop) | 250 + 250 |

Money area: R19, advisor before editing.

### 8.6 The rest

| State | File | Now | New files (est. lines) |
|---|---|---|---|
| ⬜ | `ItemsMobile` | 1,452 | screen 300 · `ItemRows` 180 · `ItemSheet` adapter 100 · `TemplateSheet` 200 · `useSurveyItems` 250 |
| ⬜ | `NewSurveyMobile` | 1,093 | step switch 150 · `BlankFlow` 180 · `AiFlow` 150 · `DuplicateFlow` 150 · `PreCheckFlow` 250 · `usePreCheckWizard` 150 · `useSurveyCreate` 100 |
| ⬜ | `ProfileMobile` | 1,025 | screen 250 (after ~170 dead lines) · one file per sheet 80-120 · `useProfileForm` 150 (one form object, not ~25 `useState`) |
| ⬜ | `OfferItemsMobile` | 1,022 | screen 350 · `EntryRow` 120 · `OfferItemSheet` adapter 100 · rest to `ItemForm` |
| ⬜ | `OfferNewMobile` | 1,002 | step switch 150 · one file per step (6 × 60-130) · `SectionPicker` 60 · `useOfferCreate` 200 |
| ⬜ | `DashboardMobile` | 944 | screen 250 (after ~200 dead lines) · `QuickTiles` 100 · `PendingBanners` 100 · `ListSheets` 120 · `useDashboardData` 180 |
| ✅ 429 `7952cbd` | `KollektivakMobile` | 863 | screen 200 · `CollectiveBody` 200 · `MemberCard` 100 (today defined inside another component, so it remounts) · `sheets/` 250 |
| ⬜ | `WebsiteMobile` | 743 | screen 250 · `SectionCard` 150 · `PublishSheet` / `DesignSheet` 180 · `useWebsiteBuilder` 200 |
| ✅ 417 `8db45c9` | `ClientDetailMobile` | 617 | screen 280 · `ClientEditSheet` 150 (same fields as `ClientFormMobile`: one `ClientFields`) · `SendPortalSheet` 80 · `DocumentTabs` 120 |
| ✅ 283 `8db45c9` | `CalendarMobile` | 601 | screen 200 · `MonthGrid` 150 · `lib/calendar.js` 150 |

### 8.7 Under 500 today, watch

`QuickCostSheet` 453, `QuickDiarySheet` 436, `AnalyzeLayoutSheet` 416, `SlugSetupMobile` 393, `ProjectNewMobile` 391. All shrink with 5 and 7.

### 8.8 Outside mobile (for the desktop pass)

✅ Split or removed: desktop calendar, client page, invitation page, `AudioRecorder`, AI usage page (`8db45c9`, `7952cbd`), website builder `page.js` (old editor deleted, `7952cbd`). The desktop document lists were removed by the dashboard rebuild (`7cb6050`).
⬜ Still large, among others: `globals.css`, `OfferDetailDesktop`, `ProjectDetailClient`, `SurveyDetailDesktop`, `ElofizetesDesktop`, `landingI18n.js`.

## 9. Rule violations seen on the way

- ⬜ **R2** hand-made fixed overlays: `SablonokMobile` (~127, ~1078, ~2246), `SurveyDetailMobile` (~2029-2067), `OfferDetailMobile` (~1785, ~1884), `ClientDetailMobile`, `ClientsListMobile`, `ProfileMobile`.
- ⬜ **R8** hard-coded Hungarian: "Elfogad" (`ItemsMobile`), "Mind" (`OfferItemsMobile`), `aria-label="Bezárás"` (`Sheet`), `"Törlés"` (`SheetFooterActions`, `OfferItemsMobile`), more in `NewSurveyMobile`, `JarvisSheet`, `UploadProgressBadge` (~19 aria-labels in total).
- ⬜ **R7** hex values in JSX: see 5.3.

## 10. Order of work

Small PRs, each checked on a phone. The safe unit tests do not cover this UI. Moving code and changing behaviour go in separate PRs.

1. [x] Delete unreachable files (section 3), including the old lists (section 2). `8db45c9`, `7952cbd`
2. [x] Remove dead code (section 4). Turn on the unused-variable lint rule, and add a `max-lines: 500` rule as a warning.
3. [x] Fix the survey quantity bug (section 6). Small and independent.
4. [ ] Pure functions into `lib/` (7.1), with unit tests. Low risk, both trees benefit. *Started: calendar.*
5. [x] One way to call the API (7.2). `d328c62` (domain modules not done)
6. [ ] Tokens and primitives (5.3, 5.1). Migrate one screen first as the model.
7. [ ] `ItemForm` + `ProductPicker` (6).
8. [ ] Shared patterns (5.2, 7.4) and hooks (7.3). Subscription and permission hooks need the advisor.
9. [ ] Split the big files (8), one per PR. *Done: `ClientDetailMobile`, `KollektivakMobile`, `CalendarMobile`. Suggested next: `WebsiteMobile`, then `ProjectDetailMobile`.*

Done when no source file is over 500 lines and the lint rule can become an error.
