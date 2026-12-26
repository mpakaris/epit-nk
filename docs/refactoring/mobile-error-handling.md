# Mobile error handling audit

Snapshot: 2026-12-26, commit `fa36f4d` plus uncommitted work. **Nothing was changed in the code.** Line numbers will drift.

## Status (checked against the code 2026-12-26, everything done is committed)

✅ done · 🟡 partly · ⬜ open. The tables below are the original snapshot.

- ✅ **The user is now told** when a save or delete fails or the connection drops: `apiFetch` shows a standard dialog unless the screen shows its own (`d328c62`, rules in `docs/design/feedback.md`).
- ✅ Crash pages, startup error screen, translated messages, HTML error answers, time limit on reads (`d328c62`). Missing texts and double dialogs (`d22b351`).
- 🟡 **Buttons stuck:** 36 handlers got `finally`. The rerun of the audit finds 2 left: `ElofizetesPageMobile` `setSubDetailLoading`, `ProjectDetailMobile` `setSendingInvoice`.
- ⬜ **Handlers still without `try/catch`** (list in section 5). A message appears, but the code after the call may not run, or runs as if it had worked.
- ⬜ Failed reads still look like "no data". No retry button except at startup.
- ⬜ No clicking through while logged in, no airplane-mode test on a phone, no error monitoring.

In section 5, `[x]` means the gap is closed in the code. `[ ]` with "message ✅" means the user now gets a message but the handler itself is unchanged.

**Goal (owner):** production-safe. Never break, always end gracefully.

**Method:** a parser checked every `fetch` reachable from the mobile screens for (1) `try/catch` or `.catch`, (2) a status check, (3) a message to the user, (4) a busy flag that can stay on. The worst cases were then read by hand. Not run in the app, no failures simulated. The checks are per function, so some entries may be handled by a caller and some "handled" ones may still be weak.

## 1. Answer

**No.** The app does not reliably catch errors or tell the user.

| Requests in mobile screen files | Count |
|---|---|
| Total | 189 |
| Pass all three checks | 62 |
| Writes (create, change, delete) | 132 |
| Writes without any catch | 56 |
| Writes that ignore the response status | 16 |
| Writes that can leave a button stuck | 20 |
| Reads that show nothing when they fail | 51 of 57 |

Not every silent request is a bug (marking a notification read may fail quietly). Another 91 requests sit in shared action and service files (section 4).

## 2. Fix first (read and confirmed in the code)

| State | # | What happens | Where |
|---|---|---|---|
| ✅ `d328c62` | 1 | **App stays on the loading screen.** If the profile or the main data request fails, `dataReady` is never set. `LoadingGate` has no timeout, message or retry | `AppContext` ~115, ~180-200, `LoadingGate` |
| ✅ `d328c62` | 2 | **No crash screen.** There is no `error.js`, `global-error.js` or `not-found.js` anywhere. A render error shows the framework's bare error page | `src/app` |
| ✅ `d328c62` | 3 | **Offer items can be lost.** "Replace" after dictation deletes all items of the section, then adds the new ones. Neither step checks the status, so a refused add leaves the section empty or partial with no message | `OfferDetailMobile` ~347-385 |
| ✅ message `d328c62` | 4 | **Cancelling a collective subscription can fail silently.** No branch for a refused request, and `catch {}`. The sheet just stays open | `ElofizetesPageMobile` ~1267 |
| ✅ `d22b351` | 5 | **Checkout can fail silently.** No checkout URL: the spinner stops, nothing is said | `ElofizetesPageMobile` ~190 |
| ✅ message `d328c62` | 6 | **Deleting a project can fail silently** (`if (!res.ok) return;`) | `ProjectDetailMobile` ~864 |
| 🟡 18 of 20 | 7 | **Buttons stuck forever** when the network drops: send offer, send invoice, approve invoice, save payment, save labour and others (20 places) | list in section 5 |
| ✅ `d328c62` | 8 | **Survey edit is sent twice**, the first time with no check | `SurveyDetailMobile` ~1302-1314 |

## 3. Per screen

Columns count writes, except the last.

| File | Requests | No catch | Status ignored | No message | Can stick | Reads that fail quietly |
|---|---|---|---|---|---|---|
| `ProjectDetailMobile` | 30 | 23 | 4 | 4 | 12 | 3 |
| `OfferDetailMobile` | 25 | 12 | 3 | 5 | 3 | 5 |
| `ElofizetesPageMobile` | 19 | 1 | 0 | 6 | 1 | 6 |
| `DashboardMobile` | 10 | 0 | 2 | 2 | 0 | 8 |
| `SablonokMobile` | 14 | 4 | 0 | 2 | 0 | 5 |
| `OfferItemsMobile` | 9 | 2 | 1 | 1 | 0 | 4 |
| `NewSurveyMobile` | 7 | 3 | 0 | 0 | 0 | 2 |
| `WebsiteMobile` | 9 | 2 | 0 | 0 | 0 | 2 |
| `AppointmentDetailModal` | 5 | 4 | 0 | 0 | 3 | 0 |
| `ItemsMobile` | 4 | 0 | 0 | 0 | 0 | 3 |
| `SurveyDetailMobile` | 7 | 2 | 2 | 2 | 0 | 1 |
| `OfferNewMobile` | 6 | 0 | 0 | 0 | 0 | 2 |
| `PreCheckDetailMobile` | 2 | 1 | 0 | 0 | 0 | 1 |
| `KollektivakMobile` | 2 | 0 | 2 | 2 | 0 | 0 |
| `ProfileMobile` | 13 | 1 | 0 | 0 | 0 | 1 |
| `ImagePickerModal` | 2 | 0 | 0 | 0 | 0 | 2 |
| `SlugSetupMobile` | 3 | 0 | 0 | 0 | 0 | 2 |
| `TemplatePicker` | 2 | 0 | 0 | 0 | 0 | 1 |
| `RoomEditorMobile` | 1 | 0 | 0 | 1 | 0 | 0 |
| `CalendarMobile` | 1 | 0 | 0 | 0 | 0 | 1 |
| `ProjectNewMobile` | 3 | 0 | 0 | 0 | 0 | 1 |
| `AboutEditor` | 2 | 0 | 1 | 1 | 0 | 0 |
| `GalleryEditor` | 2 | 0 | 1 | 1 | 0 | 0 |
| `NewAppointmentModal` | 1 | 1 | 0 | 0 | 1 | 0 |
| `InvoiceCapture` | 1 | 0 | 0 | 0 | 0 | 1 |
| `PodStack` | 1 | 0 | 0 | 0 | 0 | 1 |
| `AnalyzeLayoutSheet` | 2 | 0 | 0 | 0 | 0 | 0 |
| `ClientDetailMobile` | 1 | 0 | 0 | 0 | 0 | 0 |
| `AudioRecorder` | 1 | 0 | 0 | 0 | 0 | 0 |
| `TransferToCollectiveModal` | 1 | 0 | 0 | 0 | 0 | 0 |
| `JarvisSheet` | 2 | 0 | 0 | 0 | 0 | 0 |
| `PreCheckSendSheet` | 1 | 0 | 0 | 0 | 0 | 0 |

## 4. Problems shared by the whole app

- **Shared actions** (`context/actions/*`) do check the status and throw (`throwOnError` or their own check), but leave catching to the screen. **17 of 60** action calls in mobile screens have no `try/catch`: survey items, entries, media and drawings (`SurveyDetailMobile` 9, `ItemsMobile` 4), rooms (`ProjectDetailMobile` 3), client edit (`ClientDetailMobile` 1).
- **Non-JSON answers.** Most actions call `res.json()` before checking the status. A gateway error or an upload that is too large returns HTML, and the user gets a parser error instead of a message.
- **Raw and untranslated messages.** Action fallbacks are hard-coded Hungarian (R8). Screens that show `err.message` also show the browser's English "Failed to fetch" / "Load failed".
- **No timeouts.** No request uses `AbortController` or `AbortSignal`: a hanging request spins until the browser gives up.
- **Failed reads look like "no data"** (for example `loadCollectivesData` returns empty lists).
- **No error monitoring** (`openTask.md` L8), so nobody learns about these in production.

## 5. Writes with a gap, in screen files

**OfferDetailMobile**

- [x] `:209` POST `/api/quotes/:id/import-survey`: no message
- [ ] `:335` DELETE `/api/quotes/:id/entries/:id`: message ✅, still no catch
- [ ] `:354` DELETE `/api/quotes/:id/entries/:id`: message ✅, still no catch
- [ ] `:361` POST `/api/quotes/:id/entries`: message ✅, still no catch
- [ ] `:438` PATCH `/api/quotes/:id`: message ✅, still no catch
- [ ] `:463` PATCH `/api/quotes/:id`: message ✅, still no catch
- [ ] `:476` POST `/api/quotes/:id/duplicate`: message ✅, still no catch
- [ ] `:510` POST `/api/quotes/:id/terms-pdf`: message ✅, still no catch
- [ ] `:551` POST `/api/quotes/:id/send`: message ✅, still no catch
- [ ] `:569` PATCH `/api/quotes/:id`: message ✅, still no catch
- [ ] `:599` PATCH `/api/quotes/:id`: message ✅, still no catch
- [ ] `:1807` POST `/api/quotes/:id/drawings`: message ✅, still no catch
- [ ] `:1813` DELETE `/api/quotes/:id/drawings/:id`: message ✅, still no catch

**OfferItemsMobile**

- [ ] `:661` POST `/api/quotes/:id/entries`: message ✅, still no catch
- [ ] `:723` DELETE `/api/quotes/:id/entries/:id`: message ✅, still no catch

**DashboardMobile**

- [x] `:396` PATCH `/api/notifications`: status not checked, no message
- [x] `:402` PATCH `/api/notifications`: status not checked, no message

**ElofizetesPageMobile**

- [x] `:190` POST `/api/checkout`: no message
- [ ] `:349` POST `/api/subscriptions/status`: message ✅, still no catch, button can stick
- [x] `:419` POST `/api/checkout/activate`: no message
- [x] `:608` POST `/api/checkout/activate`: no message
- [x] `:660` POST `/api/checkout/activate`: no message
- [x] `:1267` POST `/api/subscriptions/cancel`: no message

**PreCheckDetailMobile**

- [ ] `:86` PATCH `/api/pre-checks/:id`: message ✅, still no catch

**NewSurveyMobile**

- [ ] `:295` POST `/api/pre-checks/generate-questions`: message ✅, still no catch
- [ ] `:334` POST `/api/pre-checks`: message ✅, still no catch
- [ ] `:365` POST `/api/pre-checks/send-email`: message ✅, still no catch

**RoomEditorMobile**

- [x] `:176` PATCH `/api/surveys/:id/entries/:id`: no message

**SurveyDetailMobile**

- [x] `:1305` PATCH `/api/surveys/:id`: no catch, status not checked, no message
- [x] `:1311` PATCH `/api/surveys/:id`: no catch, status not checked, no message

**KollektivakMobile**

- [x] `:669` PATCH `/api/notifications`: status not checked, no message
- [x] `:674` PATCH `/api/notifications`: status not checked, no message

**ProfileMobile**

- [ ] `:343` PATCH `/api/auth/profile`: message ✅, still no catch

**ProjectDetailMobile**

- [ ] `:640` PATCH `/api/projects/:id`: message ✅, still no catch
- [x] `:696` POST `/api/ocr`: status not checked
- [x] `:698` POST `/api/invoice-ai`: status not checked
- [ ] `:822` PATCH `/api/projects/:id`: message ✅, still no catch
- [ ] `:847` PATCH `/api/projects/:id`: message ✅, still no catch
- [ ] `:864` DELETE `/api/projects/:id`: message ✅, still no catch
- [ ] `:877` DELETE `/api/invoices/:id`: message ✅, still no catch
- [ ] `:898` PATCH `/api/invoices/:id`: message ✅, still no catch
- [ ] `:917` PATCH `/api/invoices/:id`: message ✅, still no catch
- [ ] `:935` POST `/api/invoices/:id/approve`: message ✅, still no catch
- [ ] `:949` PATCH `/api/invoices/:id`: message ✅, still no catch
- [ ] `:962` POST `/api/invoices/:id/send`: message ✅, still no catch, button can stick
- [ ] `:1003` PATCH `/api/diary/:id`: message ✅, still no catch
- [ ] `:1026` DELETE `/api/diary/:id`: message ✅, still no catch
- [ ] `:1038` DELETE `/api/labour-entries/:id`: message ✅, still no catch
- [ ] `:1060` POST `/api/payment-plan`: message ✅, still no catch
- [ ] `:1084` POST `/api/payment-plan/:id/files`: message ✅, still no catch
- [ ] `:1093` POST `/api/payment-plan/:id/send`: message ✅, still no catch
- [ ] `:1118` POST `/api/payment-plan/:id/send`: message ✅, still no catch
- [ ] `:1138` PATCH `/api/payment-plan/:id`: message ✅, still no catch
- [ ] `:1155` DELETE `/api/payment-plan/:id`: message ✅, still no catch
- [ ] `:1174` PATCH `/api/payment-plan/:id`: message ✅, still no catch
- [ ] `:1227` POST `/api/labour-entries`: message ✅, still no catch
- [ ] `:1255` PATCH `/api/payment-plan/:id`: message ✅, still no catch
- [ ] `:2420` DELETE `/api/diary/photos/:id`: message ✅, still no catch
- [ ] `:2441` PATCH `/api/diary/:id`: message ✅, still no catch
- [ ] `:2451` PATCH `/api/diary/:id`: message ✅, still no catch

**SablonokMobile**

- [x] `:2012` DELETE `/api/uploaded-quotes/:id`: no message
- [ ] `:2504` PATCH `/api/sablonok/:id`: message ✅, still no catch
- [ ] `:2512` POST `/api/sablonok`: message ✅, still no catch
- [ ] `:2523` DELETE `/api/sablonok/:id`: message ✅, still no catch
- [ ] `:2539` POST `/api/sablonok`: message ✅, still no catch

**AboutEditor**

- [x] `:36` DELETE `/api/website/upload`: status not checked, no message

**GalleryEditor**

- [x] `:62` DELETE `/api/website/upload`: status not checked, no message

**WebsiteMobile**

- [ ] `:297` POST `/api/website`: message ✅, still no catch
- [ ] `:299` POST `/api/website`: message ✅, still no catch

**AppointmentDetailModal**

- [ ] `:77` PATCH `/api/appointments/:id`: message ✅, still no catch
- [ ] `:93` DELETE `/api/appointments/:id`: message ✅, still no catch
- [ ] `:112` POST `docEndpoint`: message ✅, still no catch
- [ ] `:130` PATCH `/api/appointments/:id`: message ✅, still no catch

**NewAppointmentModal**

- [ ] `:73` POST `/api/appointments`: message ✅, still no catch

## 6. How to fix

Fix it in one place, not 132 times.

1. **`fetchJson`** (`src/lib/api.js`) becomes the only way to call the API: handles network errors, non-JSON answers and timeouts; returns one error shape with `status`, `code` and a **translation key**. Keep server messages only where they are meant for users.
2. **`useRequest()` / `useAction()`** hook: `run(fn)` sets busy, catches, resets in `finally`, handles read-only and frozen (`useReadOnlyUpgrade`) and shows the `AlertModal`. It also blocks double taps.
3. **Reads:** loading, error with "Try again", and empty are three different states. One `LoadError` component.
4. **App level:** `error.js` and `global-error.js` with "Reload"; error and retry state in `LoadingGate`.
5. **Multi-step writes** (replace items, duplicate offer, add payment with file and send) move to one server route each, so they succeed or fail as a whole.
6. **Guard:** a lint rule or unit test that forbids raw `fetch` in components.

**Definition of done** for every request: catches network errors, checks status, shows a translated message, never leaves a spinner, and can be retried.

## 7. Order

1. [x] Section 2, items 1-6 and 8 (small, separate fixes; 4 and 5 are money: R19, advisor, tests).
2. [x] `error.js`, `global-error.js`. `d328c62`
3. [x] `apiFetch` + provider (instead of a hook per screen) + translation keys, with unit tests for offline, 500, HTML answer, timeout.
4. [ ] Move screens over one at a time, with the splits in [mobile-code-map.md](mobile-code-map.md).
5. [ ] Error monitoring (L8).
6. [ ] Try on a phone: airplane mode mid-save, forced 500, very slow network.
