# Errors, warnings, success and confirmation

One concept for mobile and desktop. A person must always learn that something failed, in their own language, and the app must stay usable.

## What to use

| Situation | Use | Behaviour |
|---|---|---|
| A form field or a form's submit failed | Inline text in the form, `apiFetch(url, { quiet: true, … })` | No dialog |
| Something failed, or needs attention | `useFeedback().error(err)` / `.warning(text)` | Stays until read |
| Something worked and the screen does not show it | `useFeedback().success(text)` | Closes by itself |
| Before anything destructive | `ConfirmModal` | Never `window.confirm` |
| Read-only document, frozen collective | Nothing: handled centrally | Upgrade / contact-owner sheet |
| The page itself cannot be shown | Nothing: `error.js`, `not-found.js`, `LoadingGate` | Full page with a way out |

On phones every dialog is a bottom sheet (`Modal.jsx` switches by itself). `AlertModal` directly is fine where a screen needs its own title or action.

## Calling our API

Always `apiFetch` (`src/lib/apiFetch.js`) or `fetchJson` (`src/lib/api.js`), never `fetch('/api/…')`. A test enforces it. `apiFetch` behaves like `fetch`, plus:

- A failed **write** shows the standard dialog. A failed **read** shows it only for connection, timeout and server failures; "not found" or "forbidden" is for the screen to present.
- If the screen opens its own error or warning dialog within 400 ms, the standard one stays away. So screens can keep their own messages and nothing appears twice.
- A dropped connection still throws, with a translated `message`. For writes it says the change may not be saved.
- An HTML error page arrives as `{ error }` in the reader's language.
- Reads give up after 30 s (`timeout:` to change). Writes are never aborted.
- `quiet: true` when the screen shows the failure inline. Background endpoints are listed in `QUIET`.

Every handler still resets its busy flag in `finally`, and a failed load is not an empty list.

## Where the pieces are

`lib/errors.js` (kinds) · `lib/feedbackBus.js` · `lib/apiFetch.js` · `components/feedback/` (provider, crash screen) · `lib/crashText.js` · `lib/scrollLock.js` · texts in `messages/*.json` under `feedback`.

The provider is mounted in `AppShell` and `DemoClientLayout`. A dialog that replaces the standard error (like `UpgradeModal`) registers with `dialogOpened()`.

## Not covered yet

- Portal, pro page, pre-check, invitations and rating pages sit outside `[locale]`: no provider, they still call `fetch` and keep their own messages.
- Success messages and warnings that screens draw by hand (`docs/refactoring/mobile-dialogs.md`, section 3).
- Checkout and subscription flows keep their own handling; "payment went through but we lost the connection" still reads as an error instead of "pending".
- Screens that turn a failed load into an empty list (`docs/refactoring/mobile-error-handling.md`).

## Uploads

Every file upload runs inside `trackUpload()` (`src/lib/uploadStatus.js`). `components/feedback/UploadStatus` (mounted by `FeedbackProvider`) shows the progress sheet and the success message. Do not build a second spinner or success message for an upload. When a record is saved together with its file, wrap both.
