# Release check

Run after every deployment, before the rest of the battery. A fail here stops the release.

| ID | Case | Expected | On | How |
|---|---|---|---|---|
| REL-01 | Open the live site | Answers 200; Vercel shows a ready deployment of the pushed commit | - | A |
| REL-02 | New files in `supabase/migrations/` | Applied to the database before the code went live | - | A |
| REL-03 | Environment settings in Vercel | Every name the code needs is set, incl. `NEXT_PUBLIC_APP_URL` | - | A |
| REL-04 | Unit tests | `npx vitest run --config vitest.unit.config.mjs` passes | - | A |
| REL-05 | Links in mails sent by the live site | Point to the live address and open | M D | H |

## AI calls and cost

| ID | Case | Expected |
|---|---|---|
| AI-01 | Run every AI action once, then read `wa_ai_usage` | One row per call with model, tokens, cost and user; a failed call without cost |
| AI-02 | Model names and prices against the official price lists | Every model called has a current price in `src/lib/aiRates.js`; none is announced for retirement |
| AI-03 | Upload an ordinary offer and invoice (picture and scan) | Content is read and not refused as an attack |
