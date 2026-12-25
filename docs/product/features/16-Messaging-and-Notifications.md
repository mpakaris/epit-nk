# Messaging and notifications

## Messaging

- Threads between contractor and client (desktop clients and project screens, and `/portal`), and collective chat.
- A `/uzenetek` page exists but its navigation link is disabled.
- API: `/api/threads`, `/api/messages`.

## Notifications

- In-app list with mark read (`/api/notifications`). Only the mobile UI opens it.
- Emails for invitations, document sending, trial reminders, password reset and account events (`lib/emailTemplates.js`).
