# AI calls, tokens and cost

Every AI call goes through `src/lib/aiService.js` (`openaiChat`, `openaiEmbed`, `openaiEmbedBatch`,
`elevenLabsTranscribe`). It records one row in `wa_ai_usage` per call: model, tokens, cost, user.
A failed call is recorded too, with no cost. A test refuses any other file that calls a provider.

| What | Where |
|---|---|
| Model names | `src/lib/aiModels.js` |
| List prices (cached and cache-write tokens have their own) | `src/lib/aiRates.js`; `wa_ai_rates` overrides |
| Request format of the Responses API | `src/lib/openaiFormat.js` |

- A new model needs a price in `aiRates.js`. An unpriced model is recorded without a cost; it never borrows another model's price.
- Reasoning tokens count against `maxTokens`. Give a thinking model room, or the answer is cut off.
- The prompt screen runs on its own instructions only. With the general guard rules added it flags ordinary offers.
- The WhatsApp assistant (`src/lib/waAssistant/`, unused) still calls OpenAI itself with retired models; move it to the service before it is switched on again.
- Prices were checked on 2026-12-28. OpenAI announced the retirement of `gpt-4o`, `gpt-4o-mini`, `gpt-4.1` and `gpt-4.1-mini`; the app no longer calls them.
