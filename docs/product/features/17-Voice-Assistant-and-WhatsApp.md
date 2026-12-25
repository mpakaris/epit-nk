# Voice assistant (Jarvis) and WhatsApp assistant

## Voice assistant

Speak a command on the mobile dashboard; it is transcribed and classified (`/api/jarvis/classify`) into opening or creating a survey, quote or project, or going to a page. Mobile only. Premium.

## WhatsApp assistant

A tool-using agent (`lib/waAssistant/`) behind `/api/webhooks/whatsapp` and `/api/wa/*`; phone numbers are linked per account. Creating documents through it follows the same plan rules. It is planned as a paid add-on; no add-on billing exists. Whether it is deployed is not known from the repo.

Plan rules: [PRICING.md](../../../PRICING.md). More: [messaging and WhatsApp](../../architecture/messaging-and-whatsapp.md).
