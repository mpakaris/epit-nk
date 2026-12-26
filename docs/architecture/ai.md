# AI features

Template generation is in [templates](templates.md); the WhatsApp agent in [messaging and WhatsApp](messaging-and-whatsapp.md); retrieval in [knowledge and pricing DB](knowledge-and-pricing-db.md).

## Access, quota, logging

- `aiPromptBlock(userId)` (`src/lib/aiGate.js`): tier gate `ai_prompts`, then the monthly quota in `ai_usage` (limit `pricing_config.ai_monthly_prompts`). Call it after input validation, right before the model call. Preparation steps pass `count: false` (transcription, template clarifying questions). Superadmin is not counted.
- Rate limits per user with `globalRateLimit` (mostly 20-30 per hour). Without Upstash env vars the limit is per server instance.
- `src/lib/aiService.js` (`openaiChat`, `openaiEmbed`, `elevenLabsTranscribe`) logs tokens and cost to `wa_ai_usage` using `wa_ai_rates`. Some routes call OpenAI directly and log less.
- Env: `OPEN_AI_OCR_KEY` (all OpenAI calls), `ELEVEN_LABS_SPEECH_TO_TEXT_API_KEY`.

`openaiChat` sends `gpt-4*` and `o*` models to Chat Completions and all others to the Responses API (system → `instructions`, `max_output_tokens`, `reasoning.effort` instead of temperature). For JSON output the word "json" must appear in the input messages.

## Routes and models

Model names change often; the code is authoritative.

| Feature | Route under `src/app/api` | Model |
|---|---|---|
| Transcription | `transcribe` | ElevenLabs Scribe |
| Survey from voice note | `surveys/[id]/generate-from-voice` | `gpt-6.2-sol` (`lib/generateWorkProgram.js`) |
| Items for a room | `surveys/[id]/entries/[entryId]/generate-items` | `gpt-6.2-sol` |
| Fill a room | `surveys/[id]/entries/[entryId]/fill-entry` | `gpt-5.2` |
| Property data, floor plan | `surveys/[id]/fill-property`, `analyze-layout` | `gpt-4o` |
| Quote from description | `quotes/ai-generate` | shared work program |
| Section entries, parse entry | `quotes/[id]/sections/[sectionId]/generate-entries`, `quotes/[id]/parse-entry` | `gpt-6.2-sol`, `gpt-4o` |
| Invoice reading | `invoice-ai` | `gpt-4o` / `gpt-4o-mini` |
| Note formatting | `format-notes` | `gpt-4o-mini` |
| Pre-check questions | `pre-checks/generate-questions`, `pre-checks/[id]/generate-questions` | `gpt-4o`, gated by `pre_check` |

`ocr` is gated by `ai_prompts` but does not use `aiPromptBlock`.

## Survey and quote generation

1. The transcript is saved first (`voice_notes`), then the generator reads it from the database.
2. `lib/generateWorkProgram.js` builds rooms/sections and lines; surveys and quotes share it.
3. Labour only, few lines. The rules are in `lib/labourPrompt.js` and are shared with the room and section generators; material lines are dropped on the server. The template generator follows the same rule.
4. Context (`lib/aiContext.js`), in priority order: the user's own templates, the default templates, the user's uploaded quotes. Without own uploads, only extracted work lines and units of other users' quotes are used, never their text.
5. Price per line (`lib/priceList.js`): the user's own template price for the same name and unit, else the `labour_rates` row the model picked by code (same unit), else empty. The model never supplies a price. The knowledge base and the material price database are not used here.
6. A quote created by AI may hold a placeholder section; importing a survey is a separate step.
