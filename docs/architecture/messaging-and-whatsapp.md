# Messaging, notifications and WhatsApp

## In-app messages

Tables `threads`, `messages`, `notifications`. Services: `src/lib/messageService.js`, `src/lib/notificationService.js`. Routes: `api/threads`, `api/messages`, `api/notifications`, `api/portal/threads`.

| Thread type | Between |
|---|---|
| `client` | contractor and own client (optionally per quote) |
| `direct` | two users |
| `collective` | members of a collective, general or per project/quote |

A contractor reaches only own clients; collective chat only its members. Team chat sends no email.

## Client portal

`/portal`: email → 6-digit code (15 min, rate limited per IP) → `portal_session` cookie. The client sees what is shared (`portal_visible` on quotes, invoices, labour and media; public diary entries). On a quote the client can accept, reject or ask a question (`api/portal/quotes/[id]/respond`); the contractor gets a notification and email. A quote is shared automatically when sent.

There is no UI to share labour entries or project media (`PortalShareSection.jsx` is not imported anywhere). The old `/clients/[id]` link no longer exists.

Project diaries can also be shared by token (`/p/[token]`).

## Email

Resend (`src/lib/email.js`, `RESEND_API_KEY`), templates in `src/lib/emailTemplates.js`, log in `email_logs`. Every mail is BCC'd to an operator mailbox. Crons (`vercel.json`): expire transfer requests, trial expiry reminders.

## WhatsApp assistant

Gateway: Whinself. The backend is built; **there is no in-app UI to link a number and no subscription gate**, although it is meant as a paid add-on.

```
Whinself → POST /api/webhooks/whatsapp   (alias /api/webhook/whatsapp)
  verify HMAC (x-hub-signature-256 or x-whinself-signature), fail-closed
  skip own and group messages, de-duplicate, 100 per phone per hour
  → wa_processing_queue → POST /api/wa/process (Bearer INTERNAL_CRON_SECRET)
  → voice transcription (Scribe) → agent loop with tools (gpt-4o) → POST /api/wa/send
```

- Accounts (`wa_accounts`, opt-in): `owner_member` linked via `POST /api/wa/link`; `subbie` registered by a collective owner or admin via `POST /api/wa/accounts`, with project assignments. The number is verified by replying `VERIFY <code>` (15 min).
- Tools (`src/lib/waAssistant/agentTools.js`): create and update surveys and rooms, notes, set client, attach and show media, log labour and expenses, query costs, set context, generate items, catalogue upsert.
- The conversation keeps the last 12 messages; the last action can be reverted within 120 minutes.
- Creating a survey checks `document_create`. Other tools do not check tier or `is_read_only`.
- Env: `WHINSELF_BASE_URL`, `WHINSELF_WEBHOOK_SECRET`, `INTERNAL_CRON_SECRET`, `NEXT_PUBLIC_APP_URL`.
