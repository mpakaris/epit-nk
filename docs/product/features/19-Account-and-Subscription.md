# Account, sign-in and subscription

- Sign up and sign in (`/login`, `/auth/callback`), password change and reset by email.
- First-use setup: app language and working currency. The currency cannot be changed later.
- Languages: Hungarian, German, English; the URL stays the same.
- `/profil`: personal and company data, quote defaults, terms PDF.
- `/elofizetes`: the one place to buy, cancel, resume and manage plans. Mobile offers Basic; desktop does not yet.
- Account deletion from the app removes the account immediately (soft delete); collective owners are emailed. The address can register again and starts on Free: only the address is kept, for 12 months (`trial_emails.expires_at`, migration 234, `lib/deletedEmail.js`), then `cron/purge-expired-data` removes it. A full erase (superadmin total recall) forgets it at once.

Plans and billing: [PRICING.md](../../../PRICING.md).
