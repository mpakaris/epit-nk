# Notifications

There is no messaging (removed 2026-12-28). A client's question on an offer arrives as an email, a notification and a comment on the offer. The `threads` and `messages` tables are unused.

## Notifications

- In-app list with mark read (`/api/notifications`). Only the mobile UI opens it.
- Emails for invitations, document sending, trial reminders, password reset and account events (`lib/emailTemplates.js`).
