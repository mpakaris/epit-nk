# Mobile error handling audit

Snapshot: 2026-12-26, commit `fa36f4d` plus uncommitted work. **Nothing was changed in the code.** Line numbers will drift.

**Status:** the app-wide layer in `docs/design/feedback.md` was built after this audit and changes much of what is listed below; the line-by-line findings were not re-audited.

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

| # | What happens | Where |
|---|---|---|
| 1 | **App stays on the loading screen.** If the profile or the main data request fails, `dataReady` is never set. `LoadingGate` has no timeout, message or retry | `AppContext` ~115, ~180-200, `LoadingGate` |
| 2 | **No crash screen.** There is no `error.js`, `global-error.js` or `not-found.js` anywhere. A render error shows the framework's bare error page | `src/app` |
| 3 | **Offer items can be lost.** "Replace" after dictation deletes all items of the section, then adds the new ones. Neither step checks the status, so a refused add leaves the section empty or partial with no message | `OfferDetailMobile` ~347-385 |
| 4 | **Cancelling a collective subscription can fail silently.** No branch for a refused request, and `catch {}`. The sheet just stays open | `ElofizetesPageMobile` ~1267 |
| 5 | **Checkout can fail silently.** No checkout URL: the spinner stops, nothing is said | `ElofizetesPageMobile` ~190 |
| 6 | **Deleting a project can fail silently** (`if (!res.ok) return;`) | `ProjectDetailMobile` ~864 |
| 7 | **Buttons stuck forever** when the network drops: send offer, send invoice, approve invoice, save payment, save labour and others (20 places) | list in section 5 |
| 8 | **Survey edit is sent twice**, the first time with no check | `SurveyDetailMobile` ~1302-1314 |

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

- [ ] `:209` POST `/api/quotes/:id/import-survey`: no message
- [ ] `:335` DELETE `/api/quotes/:id/entries/:id`: no catch
- [ ] `:354` DELETE `/api/quotes/:id/entries/:id`: no catch, status not checked, no message
- [ ] `:361` POST `/api/quotes/:id/entries`: no catch, status not checked, no message
- [ ] `:438` PATCH `/api/quotes/:id`: no catch, button can stick
- [ ] `:463` PATCH `/api/quotes/:id`: no catch
- [ ] `:476` POST `/api/quotes/:id/duplicate`: no catch
- [ ] `:510` POST `/api/quotes/:id/terms-pdf`: no catch, button can stick
- [ ] `:551` POST `/api/quotes/:id/send`: no catch, button can stick
- [ ] `:569` PATCH `/api/quotes/:id`: no catch
- [ ] `:599` PATCH `/api/quotes/:id`: no catch
- [ ] `:1807` POST `/api/quotes/:id/drawings`: no catch, no message
- [ ] `:1813` DELETE `/api/quotes/:id/drawings/:id`: no catch, status not checked, no message

**OfferItemsMobile**

- [ ] `:661` POST `/api/quotes/:id/entries`: no catch, status not checked, no message
- [ ] `:723` DELETE `/api/quotes/:id/entries/:id`: no catch

**DashboardMobile**

- [ ] `:396` PATCH `/api/notifications`: status not checked, no message
- [ ] `:402` PATCH `/api/notifications`: status not checked, no message

**ElofizetesPageMobile**

- [ ] `:190` POST `/api/checkout`: no message
- [ ] `:349` POST `/api/subscriptions/status`: no catch, no message, button can stick
- [ ] `:419` POST `/api/checkout/activate`: no message
- [ ] `:608` POST `/api/checkout/activate`: no message
- [ ] `:660` POST `/api/checkout/activate`: no message
- [ ] `:1267` POST `/api/subscriptions/cancel`: no message

**PreCheckDetailMobile**

- [ ] `:86` PATCH `/api/pre-checks/:id`: no catch

**NewSurveyMobile**

- [ ] `:295` POST `/api/pre-checks/generate-questions`: no catch
- [ ] `:334` POST `/api/pre-checks`: no catch
- [ ] `:365` POST `/api/pre-checks/send-email`: no catch

**RoomEditorMobile**

- [ ] `:176` PATCH `/api/surveys/:id/entries/:id`: no message

**SurveyDetailMobile**

- [ ] `:1305` PATCH `/api/surveys/:id`: no catch, status not checked, no message
- [ ] `:1311` PATCH `/api/surveys/:id`: no catch, status not checked, no message

**KollektivakMobile**

- [ ] `:669` PATCH `/api/notifications`: status not checked, no message
- [ ] `:674` PATCH `/api/notifications`: status not checked, no message

**ProfileMobile**

- [ ] `:343` PATCH `/api/auth/profile`: no catch

**ProjectDetailMobile**

- [ ] `:640` PATCH `/api/projects/:id`: no catch, button can stick
- [ ] `:696` POST `/api/ocr`: status not checked
- [ ] `:698` POST `/api/invoice-ai`: status not checked
- [ ] `:822` PATCH `/api/projects/:id`: no catch, button can stick
- [ ] `:847` PATCH `/api/projects/:id`: no catch
- [ ] `:864` DELETE `/api/projects/:id`: no catch
- [ ] `:877` DELETE `/api/invoices/:id`: no catch
- [ ] `:898` PATCH `/api/invoices/:id`: no catch, button can stick
- [ ] `:917` PATCH `/api/invoices/:id`: no catch, button can stick
- [ ] `:935` POST `/api/invoices/:id/approve`: no catch, button can stick
- [ ] `:949` PATCH `/api/invoices/:id`: no catch, no message, button can stick
- [ ] `:962` POST `/api/invoices/:id/send`: no catch, button can stick
- [ ] `:1003` PATCH `/api/diary/:id`: no catch, button can stick
- [ ] `:1026` DELETE `/api/diary/:id`: no catch
- [ ] `:1038` DELETE `/api/labour-entries/:id`: no catch
- [ ] `:1060` POST `/api/payment-plan`: no catch
- [ ] `:1084` POST `/api/payment-plan/:id/files`: no catch
- [ ] `:1093` POST `/api/payment-plan/:id/send`: no catch
- [ ] `:1118` POST `/api/payment-plan/:id/send`: no catch, button can stick
- [ ] `:1138` PATCH `/api/payment-plan/:id`: no catch, button can stick
- [ ] `:1155` DELETE `/api/payment-plan/:id`: no catch
- [ ] `:1174` PATCH `/api/payment-plan/:id`: no catch, button can stick
- [ ] `:1227` POST `/api/labour-entries`: no catch, button can stick
- [ ] `:1255` PATCH `/api/payment-plan/:id`: no catch
- [ ] `:2420` DELETE `/api/diary/photos/:id`: no catch, no message
- [ ] `:2441` PATCH `/api/diary/:id`: status not checked, no message
- [ ] `:2451` PATCH `/api/diary/:id`: status not checked, no message

**SablonokMobile**

- [ ] `:2012` DELETE `/api/uploaded-quotes/:id`: no message
- [ ] `:2504` PATCH `/api/sablonok/:id`: no catch
- [ ] `:2512` POST `/api/sablonok`: no catch
- [ ] `:2523` DELETE `/api/sablonok/:id`: no catch, no message
- [ ] `:2539` POST `/api/sablonok`: no catch

**AboutEditor**

- [ ] `:36` DELETE `/api/website/upload`: status not checked, no message

**GalleryEditor**

- [ ] `:62` DELETE `/api/website/upload`: status not checked, no message

**WebsiteMobile**

- [ ] `:297` POST `/api/website`: no catch
- [ ] `:299` POST `/api/website`: no catch

**AppointmentDetailModal**

- [ ] `:77` PATCH `/api/appointments/:id`: no catch, button can stick
- [ ] `:93` DELETE `/api/appointments/:id`: no catch
- [ ] `:112` POST `docEndpoint`: no catch, button can stick
- [ ] `:130` PATCH `/api/appointments/:id`: no catch, button can stick

**NewAppointmentModal**

- [ ] `:73` POST `/api/appointments`: no catch, button can stick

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

1. [ ] Section 2, items 1-6 and 8 (small, separate fixes; 4 and 5 are money: R19, advisor, tests).
2. [ ] `error.js`, `global-error.js`.
3. [ ] `fetchJson` + hook + translation keys, with unit tests for offline, 500, HTML answer, timeout.
4. [ ] Move screens over one at a time, with the splits in [mobile-code-map.md](mobile-code-map.md).
5. [ ] Error monitoring (L8).
6. [ ] Try on a phone: airplane mode mid-save, forced 500, very slow network.
