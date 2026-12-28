# End-to-end regression test

Rerun after app updates. Expected plan behaviour comes from [PRICING.md](../../PRICING.md); this folder does not restate prices.

Results of the current run are kept in the test tracker: <https://claude.ai/artifact/Q8ydzxWDVidVg614EXye2D>. A new or changed feature gets its case here and in the tracker in the same change.

## Cases

| File | Areas |
|---|---|
| [01-account-billing.md](01-account-billing.md) | Signup, login, settings, plan gates, Creem |
| [02-documents.md](02-documents.md) | Pre-Check, surveys, quotes, projects, clients |
| [03-features-public.md](03-features-public.md) | Portal, calendar, templates, AI, media, website, notifications, errors, security |
| [04-collectives.md](04-collectives.md) | Level 2: owner and two co-workers |
| [05-release.md](05-release.md) | Release check after every deployment |
| [results/TEMPLATE.md](results/TEMPLATE.md) | Report for one run |

Columns: **Plan** F Free, B Basic, P Premium, T trial. **On** M phone, D desktop. A case runs once per plan and device listed.
**How**: `A` scripted, `S` simulated event, `H` by hand on a real phone.

## Accounts

All mail goes to `info@mppm-consulting.com` through aliases. Accounts are used for testing only.

| Alias | Role |
|---|---|
| `info+free@` | Free |
| `info+basic@` | Basic |
| `info+premium@` | Premium, collective owner |
| `info+worker1@`, `info+worker2@` | Co-workers (Level 2) |
| `info+client@` | The client |
| `info+new<date>@` | Fresh signup each run (trial) |

Passwords live in `.env.local`, never in this folder.

## Environment

- App on this Mac (`npm run dev`), scripts use `http://localhost:3000` (`E2E_BASE` overrides). ngrok is only needed for Creem webhooks; it has a traffic limit.
- Creem test mode (`creem_test_` key). Test webhook points to `<ngrok>/api/webhooks/creem`.
- **The database and storage are the live ones.** Scripts touch only the accounts above.
- Live site: smoke test only (cases marked *live*). No purchases.
- Never run `npm test` or plain `npx vitest`: it deletes records.

## Safety rules

1. Cron jobs are left out for now (owner, 2026-12-27). Never call `notify-trial-expiry` or `expire-transfers`: they act on all users. `PAY-24` and `TEAM-06` are skipped.
2. Simulated webhooks name test accounts only.
3. A script stops if the signed-in email is not one of the aliases.
4. AI, OCR and email are billed. One full run uses them; retries are limited to one.

## Order of a run

1. Unit tests: `npx vitest run --config vitest.unit.config.mjs`
2. Reset test accounts (documents only, accounts stay)
3. Account and billing (sets each account's plan)
4. Documents, then features and public pages, per plan
5. Level 2
6. Manual phone list, live smoke test
7. Report

## Rules for results

- Result per case: **pass**, **fail**, **blocked** (could not run), **skipped** (with reason). A case not run is never a pass.
- Email passes only if it **arrives** in the mailbox, in the right language, with working links.
- A gate passes only if the screen shows the upgrade prompt **and** a direct API call is refused.
- Bugs are recorded during the run and fixed afterwards. New bugs go into `openTask.md`.
- Compare with the previous report: newly failing cases are regressions.

## Build order

| Step | Content |
|---|---|
| 1 | Owner reviews the cases and answers the questions below |
| 2 | Accounts, mailbox access, reset script |
| 3 | Playwright: account, gates, documents |
| 4 | First run of Level 1, then report |
| 5 | Remaining scripts, Level 2 |

## Open questions

Until answered, these cases record what happens and are not marked pass or fail.

1. May Free and Basic users join another user's collective? (`COL-08`)
2. No photo upload on Free, even on starter documents? (`MED-01`)
3. After Premium to Basic, do paid collectives stay active? (`PAY-18`)

## Recorded runs (`/superadmin/tests`)

Run both **before every release and once a month**. The history is kept for six months.

- Unit tests: `npm run test:record`
- End to end: run the battery, export the tracker results to a file, then `npm run test:record -- e2e <file>`. A case without a result is saved as "not run". Start each new round with an empty tracker.
- `--live` for a run against the live site, `--note "text"` for a remark.
- `docs/testing/cases.json` is the case list that gets recorded. A new case goes there, into the tables here and into the tracker.
