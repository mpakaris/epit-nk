# Security

Open findings, checked against the code on 2026-12-25. Production configuration (Supabase settings, applied migrations, env vars) was not checked. The permission model is described in [docs/architecture/auth-and-permissions.md](docs/architecture/auth-and-permissions.md).

## Critical

1. **Sign-up metadata sets the role** (migration 204). Fixed by `214_lock_down_roles.sql`, applied to production 2026-12-25. Role audit the same day found no unknown privileged account.
2. **Platform `admin` could take over or delete accounts.** Fixed in code: `reset-password` and `delete-user` are superadmin only; only a superadmin can create an `admin`. Open until deployed.
3. **Old default password.** Removed from the code 2026-12-26; it is still in git history. Accounts created or reset with it may still use it: reset them, starting with `must_change_password = true`. The forced change is only a client redirect.
4. **Database backup in git history, repository public** (found 2026-12-26). `backup_before_refactor_*.json` (19 client records with contact details, user emails) could be downloaded without a login. Removed from the history of all branches 2026-12-26; GitHub may still serve it by old commit id until Support purges it. The repository is still public. Treat the data as exposed (GDPR: consider the notification duty).

## High

- Platform `admin` can still delete files across tenants in `api/payment-plan/[id]/files/[fileId]`, `api/diary/photos/[id]` and `api/surveys/[id]/drawings/[drawingId]`.
- The `invoices` storage bucket is public (confirmed live 2026-12-26) and any signed-in user can list, read and upload. `222` limits this to own folders (applied 2026-12-26, reported by the owner, not verified). The app now serves the files through an access check; the public URLs remain until `223` is applied. Invoices sent by WhatsApp are in R2 and stay public by link.
- Server downloads of stored URLs (email attachments) are limited to our own storage (fixed 2026-12-26, `lib/storedFile.js`).

5. **Stored XSS through drawings** (fixed 2026-12-26). The API still stores any string, so drawings must only be shown through `<SvgImage>`.
6. **God mode cookies were readable by JavaScript** (fixed 2026-12-26, not deployed). God mode is replaced by a view-only session of the user (`lib/impersonation.js`). View-only is accident protection, not a boundary: the superadmin's session is stashed in an `HttpOnly` cookie, and the user's session can still call Supabase directly. `/adatkezeles` should mention support access.
7. **Service role everywhere.** Every API route bypasses RLS, so one missing check exposes all data. RLS and revoked grants only cover direct REST access.
8. **No CSRF token.** Protection relies on `SameSite=Lax`.

## Medium

9. Sharing is limited to active collective members (fixed 2026-12-26). Personal documents may still hold old `shared_with` entries: check once.
10. No script Content Security Policy (`next.config.mjs` sets basic headers and framing rules only).
11. Rate limits are per server instance unless Upstash is configured; there is no global API limit. The portal login caps are stored in the database and do not depend on it.
12. User text is stored unsanitised. Emails escape it (fixed 2026-12-26: `fillHtml`, `escapeHtml`); new HTML built as a string must too.
13. The portal mails a login code to any address, client or not; logout does not revoke a copied session token (48 hours).
14. WhatsApp tools skip tier and read-only checks; linking has no subscription gate.
15. Invoice AI output is only partly validated.

## Low

16. Audit log IP is recorded only when the caller passes `request`, which almost none do.
17. Upload limits are per file; total request size relies on the platform. Text length limits exist once `224` is applied.
19. Prompt injection: `lib/promptGuard.js` (2026-12-26) lowers the risk but cannot remove it. Images are not screened, and screening fails open.

## Fixed since the 2026-10-24 audit

- 2026-12-28, open until deployed: the old pages `/naplo/[id]` and `/naplo/[id]/ajanlat` showed a project's client name, address, phone, email and quote to anyone with the project ID, without sign-in, deleted projects included. Share links handed out that ID. Both pages are removed; `securityRules.test.js` now refuses a page that reads with the admin client before checking the session.
- 2026-12-28, open until deployed: `/p/[token]` share links showed private diary entries (`is_public = false`). The share links are removed altogether.
- 2026-12-28, open until deployed: rate limits keyed on `cf-connecting-ip`, which any visitor can set behind Vercel, so portal login codes could be guessed without limit (client portal takeover). Codes were BCC'd to the operator mailbox and stored in `email_logs`, could be used twice in parallel, and a hidden quote could be answered by ID. Now `getClientIp` trusts only Vercel's headers, attempts and codes are capped per address (`lib/portalOtp.js`), and codes come from `crypto`.
- 2026-12-28, open until deployed: password reset mailed the link to the typed address after an unescaped `ilike`, so a look-alike address could receive another account's link (live only where the old Brevo settings let the route send). The link was also copied to the operator mailbox. Portal and invitation lookups by email had the same wildcard flaw.
- 2026-12-26, open until deployed: superadmin delete, erase and sign-in repair looked accounts up by email (delete and repair with `ilike`, so `_` matched any character); a delete without an email ran every pending deletion; account deletion and erase left Creem subscriptions running; a plan change reported "canceled" without checking Creem; erase reported success when table deletes failed.
- 2026-12-26, open until deployed: `POST /api/billing` opened a billing portal for any customer ID sent by any signed-in user (route deleted; nothing called it). `api/billing/portal` now matches only the confirmed sign-in address and refuses a customer tied to another account (`lib/billingCustomer.js`). Depends on "Confirm email" being on in Supabase.
- 2026-12-26, open until deployed: any signed-in user could edit or delete any offer line by id and take over diary photos; collective contributors could change approved expenses, client visibility and other people's entries. `docs/_audit/collective-permissions-2026-12-26.md`; remaining items in `openTask.md`.

- 2026-12-28, open until deployed: any signed-in user could message any user by id, and a crafted recipient id could write into another pair's conversation. Direct messages now need a shared active collective; client messages (which send mail) are rate limited.

- 2026-12-28, open until deployed: the public pre-check form accepted SVG, diary uploads any file type (incl. HTML) and invoice files all but a few types, on the public file address. All three now use one type list; nothing harmful was stored.

Website route accepted any profile column, including owner and premium flag (2026-12-26, not deployed); photo limits were never applied (2026-12-26); plan gates for client portal and calendar (2026-12-26). Diary share token rate limit; invitation registration refuses existing emails; password reset no longer returns the password; god mode UUID is validated on the server; `Secure` flag on god cookies over HTTPS; RLS deny policies and revoked grants (134-138, 141).

## Rules

Secrets and webhook signatures fail closed. `user_id` always from the session. Rate-limit public and paid-API endpoints with `globalRateLimit`. Audit every mutation.
