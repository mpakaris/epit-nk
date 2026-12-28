# Release check

Run after every deployment, before the rest of the battery. A fail here stops the release.

| ID | Case | Expected | On | How |
|---|---|---|---|---|
| REL-01 | Open the live site | Answers 200; Vercel shows a ready deployment of the pushed commit | - | A |
| REL-02 | New files in `supabase/migrations/` | Applied to the database before the code went live | - | A |
| REL-03 | Environment settings in Vercel | Every name the code needs is set, incl. `NEXT_PUBLIC_APP_URL` | - | A |
| REL-04 | Unit tests | `npx vitest run --config vitest.unit.config.mjs` passes | - | A |
| REL-05 | Links in mails sent by the live site | Point to the live address and open | M D | H |
