# Mobile dialogs: what still uses the old design

Snapshot: 2026-12-26.

## Status (checked against the code 2026-12-26, everything done is committed)

| Section | State | Commits |
|---|---|---|
| 1-2 Dialogs as sheets on phones | ✅ | `d328c62` |
| 3 Hand-made messages | ⬜ all seven rows open. Added since: two hand-made error sheets (subscription, profile) replaced by the shared dialog | `d22b351` |
| 4 Delete | 🟡 2 of 3 files deleted; the `cancelPrem` / `cancelCol` sheets in `ProfileMobile` remain | `8db45c9` |
| 5 Success shown as error | ✅ | `d328c62` |

Also new since this audit: one concept for errors, warnings and confirmations (`docs/design/feedback.md`).

Found by tracing imports from the mobile screens and reading the components. Looks are judged from code, not from a phone. Line numbers will drift.

**Reference design (keep):** white `Sheet` with grab handle, footer with a round grey ✕ (flex 2) and a 60 px pill button (flex 10). Example: the mobile branch of `components/UpgradePrompt.jsx`.

## 1. The main source: `components/Modal.jsx`

On phones, CSS (`globals.css` ~808) pins `.modal-dialog` to the bottom, so it looks like a sheet at first glance. It is the old design: no grab handle, a title with a small icon circle, small right-aligned desktop buttons (`dk-btn`, `btn btn-sm`).

**Done:** `AlertModal`, `ConfirmModal` and `Modal` render `Sheet` when `useMobile()` is true. Desktop keeps its dialog. How:

- **Stacking:** dialogs have an explicit z-index (forms 300, confirm 1100, alert 1200), so they cover open sheets.
- **Auto-close:** on phones only success closes by itself (5 s). Desktop as before.
- **Tap outside** closes alerts and confirmations, not forms.

## 2. Exchange: old design today

### 2.1 `AlertModal` (errors, warnings, success), 14 places

Fixed by section 1.

- [x] `ajanlatok/mobile/OfferDetailMobile.jsx` ~1913
- [x] `ajanlatok/mobile/OfferNewMobile.jsx` ~988
- [x] `projektek/mobile/ProjectDetailMobile.jsx` ~3301
- [x] `projektek/mobile/ProjectNewMobile.jsx` ~382
- [x] `kollektivak/mobile/KollektivakMobile.jsx` ~860
- [x] `ugyfelek/mobile/ClientDetailMobile.jsx` ~218, ~614
- [x] `ugyfelek/mobile/ClientFormMobile.jsx` ~239
- [x] `ugyfelek/mobile/ClientsListMobile.jsx` ~176
- [x] `components/AppointmentDetailModal.jsx` ~288
- [x] `components/NewAppointmentModal.jsx` ~258
- [x] `components/mobile/AftersalesSheet.jsx` ~83
- [x] `components/mobile/pods/PodProjects.jsx` ~209
- [x] `hooks/useDocumentTransfer.jsx` ~66

### 2.2 `ConfirmModal` (destructive actions), 2 places

Fixed by section 1.

- [x] `kollektivak/mobile/KollektivakMobile.jsx` ~859
- [x] `components/AppointmentDetailModal.jsx` ~280

### 2.3 `Modal` used directly

| Mark | Dialog | Where | Note |
|---|---|---|---|
| [x] done | Delete collective (type the name) | `KollektivakMobile` ~815 | new-style buttons inside the old container |
| [x] done | "Cannot delete: subscription active" | `KollektivakMobile` ~840 | same |
| [x] done | Upgrade / limit reached / read-only | `components/UpgradeModal.jsx` | shown by OfferNew, NewSurvey, ProjectNew, Sablonok, `ReadOnlyUpgradeContext`. Could merge with `UpgradePrompt` |
| [x] done | Edit appointment (a form) | `AppointmentDetailModal` ~148 | Dashboard, Calendar |

Already correct (they switch to `Sheet` on phones): `UpgradePrompt`, `TransferToCollectiveModal`, `CollectiveSubscriptionModal`, `SectionModal`, `AudioRecorder`, `NewAppointmentModal` main view, `WelcomeModal`.

## 3. Exchange: hand-made messages (break R2)

| Mark | What | Where | Looks like |
|---|---|---|---|
| [ ] exchange | Checkout result (success / pending / error) | `ProfileMobile` ~1014 | centred card with emoji |
| [ ] exchange | Toast | `ProfileMobile` ~97 | bar at the top |
| [ ] exchange | Toast | `WebsiteMobile` ~199 | bar at the top |
| [ ] exchange | "Discard drawing?" | `SurveyDetailMobile` ~2099 | white overlay over the pad |
| [ ] exchange | Template generation progress and error | `SablonokMobile` ~2246 | own panel on a dark backdrop |
| [ ] decide | Offline banner (red, fixed) | `ClientDetailMobile` ~348, `ClientFormMobile` ~127, `ClientsListMobile` ~298 | a banner, not a dialog: one `OfflineBanner` |
| [ ] exchange | QR code (info) | `weboldalam/components/QrModal.jsx` | centred desktop card |

Hand-made sheets that are not warnings (same clean-up, lower priority): `ImagePickerModal`, template detail in `SablonokMobile` ~127, `SendPortalSheet` and `EditSheet` in `ClientDetailMobile`, menu sheets in `ClientsListMobile` and `ElofizetesPageMobile`.

## 4. Delete

| Mark | File | Why |
|---|---|---|
| [x] done | `components/mobile/ConfirmDialog.jsx` | no screen uses it |
| [x] done | `components/mobile/DocumentListPage.jsx` (has its own dialogs) | no screen uses it |
| [ ] delete | `cancelPrem` / `cancelCol` sheets in `ProfileMobile` ~898-975 | never opened |

## 5. Bug found on the way: success shown as error

`AlertModal` takes `variant` and defaults to `error`. It ignores `type`.

| Where | Effect |
|---|---|
| `ProjectDetailMobile` ~982 | "Invoice sent" appears with a red icon under the title "Error" (the screen's `AlertModal` passes `type="error"`, which does nothing, and no `variant`) |
| `components/mobile/AftersalesSheet.jsx` ~83 | the "sent" confirmation appears as an error (`useAftersales` sets `type: 'success'`) |
| `components/mobile/pods/PodProjects.jsx` ~209 | passes `type`: any success through it appears as an error |

- [x] Fixed: `AlertModal` now accepts `type` as the variant (this also fixes the same bug in `desktop/AftersalesModal` and `desktop/ProjectBoard`), and the invoice message passes `variant: 'success'`.

## 6. Not covered

- No `window.alert` / `confirm` / `prompt` calls were found.
- Pages with no mobile version that a phone may still open (`ugyfelek/[id]`, `uzenetek`, the diary entry page, the quote print page) also use `Modal`. Section 1 fixes them too.
- Many failures show **no** dialog at all: see [mobile-error-handling.md](mobile-error-handling.md).
