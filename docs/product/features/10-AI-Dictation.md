# AI dictation and generation

Speak or type, get structured data.

## Where it is used

- Survey creation, room items, item fill and property info.
- Quote section items and whole quotes.
- Pre-Check questions, note formatting, invoice reading.
- [Voice assistant](17-Voice-Assistant-and-WhatsApp.md).

## How it works

- Transcription: ElevenLabs (`/api/transcribe`). Generation: OpenAI models, chosen per route (`lib/aiService.js`).
- Every AI route goes through the tier and quota check in `lib/aiGate.js` (invoice OCR: tier only) and is rate limited.
- Generated items are reviewed before they are kept.

## Mobile and desktop

Item and quote generation from dictation is on mobile only.

## Access

Premium and Trial, with a monthly quota. See [PRICING.md](../../../PRICING.md).
