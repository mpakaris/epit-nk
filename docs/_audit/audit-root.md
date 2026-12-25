# Audit: root-level docs and .agents/ (2026-12-25)

Method: claims checked against src/, supabase/migrations/, config. Nothing run, no repo file changed. "Exists" means present in the working tree; whether a migration is applied to the live DB could not be checked. Pricing judged against design/desktop/PARITY_GAPS.md Part A.
`[L]` = src/app/[locale]. `:N` = line in the audited doc unless a path is given.

## Verdicts

| File | Verdict |
|---|---|
| CLAUDE.md | UPDATE (highest priority: loaded every session) |
| AGENTS.md | KEEP |
| PRICING.md | UPDATE |
| security.md | UPDATE (single security doc) |
| DB_Safety.md | ARCHIVE |
| MULTI_CONTEXT.md | ARCHIVE |
| code-improvements.md | ARCHIVE |
| SURVEY_TETELEK_PLAN.md | ARCHIVE |
| client-portal-plan.md | ARCHIVE |
| clientportal.md | ARCHIVE (open items to TODO) |
| translation.md | ARCHIVE |
| modal-fix.md | ARCHIVE |
| possible-features.md | MERGE into the new TODO / user-story backlog |
| mobileViewImprovements.md | ARCHIVE |
| okos-mobile-ui-brief.md | ARCHIVE |
| materialpricing.md | MERGE into docs/Technical Documentation/pricing-db-architecture.md |
| whatsapp-api.md | ARCHIVE (write a short current-state doc) |
| .agents/skills/apple-design/SKILL.md | KEEP (vendored) |

## Cross-cutting findings (code, found while auditing)
1. There are two proxy files. `.next/server/functions-config-manifest.json` (build of 12-14) shows the matcher from `src/proxy.js`, not root `proxy.js`. So the root file appears dead, including its uncommitted matcher change (git diff proxy.js). The latest two commits "fix(pwa): ... exclusion" edited the root file. Verify before acting; CLAUDE.md names only `proxy.js`.
2. `backup_before_refactor_2026-10-15T20-04-46-777Z.json` is tracked in git and holds table dumps incl. profiles and clients (checked key names and row counts only). Likely personal data; owner should decide on removal.
3. `src/app/api/admin/reset-password/route.js:19` has a hardcoded default password.
4. `[L]/projektek/[id]/components/PortalShareSection.jsx` is imported nowhere: there is no UI to share labour entries or media with the client portal.
5. `src/app/api/entity/data/route.js:19-37`: the ETag only detects newly created projects/quotes/surveys; updates and other tables can return stale 304.

---

## CLAUDE.md — UPDATE
Project instructions. Referenced by: auto-loaded; PARITY_GAPS.md:11,111; DB_Safety.md; design briefs. @includes AGENTS.md, design/desktop/AGENT_BRIEF.md, design/mobile/DEVELOPER_GUIDE.md (the two design files are outside this scope; desktop brief is stale too: says `/felmeres` etc. are pending although desktop files exist).

Wrong / outdated:
- Subscriptions table (Basic "free", 5/5/1 limits, Premium 7.990, no paid Basic): contradicts Part A. R9 likewise (use featureGates/checkGate, not isEffectivePremium).
- "`proxy.js` = middleware": see finding 1.
- Modules/Key routes: `/otletek`, `/katalogus` not present under [L]; `/szakemberek/[slug]` is now `/pro/[slug]` (src/app/pro); `/clients/[id]` portal does not exist (now `/portal`, OTP). Missing from the list: `/elozetesek` (pre-check), `/sablonok` (templates), `/uzenetek`, `/portal`.
- Route Guards: arrays are no longer in AppContext/LoadingGate; single source `src/lib/publicRoutes.js` (PUBLIC_PREFIXES, PUBLIC_EXACT; AppContext.jsx:17,102, LoadingGate.jsx:6). Proxy matcher must be updated too.
- Demo Mode: real pages are under `@/app/[locale]/...`; not all demo pages are re-exports (src/app/demo/projektek/page.jsx has own logic).
- Known Issues: migration list is far behind (latest is 211). 130 creates `survey_items`, so "survey_items does not exist" is stale (`project_media`: no code or migration references it, drop the note). "`/clients/[id]` still references entity_id": route gone. 129-139 exist as files; applied state unverified. "`admin` role UI" etc. unverified.
- R2 ("Two components only", BottomSheet for menus) conflicts with DEVELOPER_GUIDE section 5 (mobile: `Sheet` is the only overlay primitive; src/components/mobile/Sheet.jsx exists).
- RAG section: path `docs/knowledge-base-sources.md` is actually `docs/Technical Documentation/knowledge-base-sources.md`.
Verified still right: pathnames `{}` (src/i18n/routing.js), isAdmin/contextSwitching exports, migration 173 ef_search/VOLATILE, rate-limit numbers for password-reset, quote-send, ocr, invoice-ai, contact (contact route is `/api/pro/[slug]/contact`).

## AGENTS.md — KEEP
Next-generated version warning (generator file exists in node_modules). Referenced by CLAUDE.md @include, PARITY_GAPS.md:11, design briefs, docs/Technical Documentation/kollektiva-subscription-tickets.md:16. No issues.

## PRICING.md — UPDATE
Pricing/roles/gating reference. Referenced by PARITY_GAPS.md (A12, C3, C5), migration 202 comment (§9), docs/Tier-Redesign/implementation-stories.md, kollektiva-subscription-tickets.md.

Against Part A:
- :36 and :480 Pre-check for Basic: must be Premium only.
- :40-41, :56, :186 area, :359-361, :373-397, :448, :672, :685 template limits of 5 and downgrade lock-by-limit: removed for Basic/Premium (Free behaviour is open question C1).
- :42, :56, :361 AI template generation: Basic only once per user.
- :49 "Upload Quotes ❌ Basic" contradicts Part A14 (and :42).
- :34, :55, :343-345 "3 seed(s)": restate as 1 pre-filled doc per type (`is_seed`), 3 total; :597 ok.
- :240 "Basic within Basic limits / UpgradePrompt if limit hit": unlimited.
- :242 "Collective | any | active = allowed" contradicts :243; collective creation of documents is Premium.
Against code:
- :478-492 FEATURE_GATES listing is wrong: src/lib/featureGates.js has templates_duplicate(limit 5), templates_own(limit 5), templates_manual (no limit), templates_ai minTier 'basic'.
- :670-677 (§10 Phase 3) overstated: checkGate is called only in invoice-ai, ocr, apply-template, generate-templates, sablonok. Creation routes use checkPersonalLimit (7 route files); only 1 route file calls checkAndIncrementAiUsage, not "16 AI routes"; collective routes use isEffectivePremium.
- :519-525 "usage in every API route": same.
- :429-430 is correct per Part A, but code still locks Basic (Part A3).
Open, do not guess: prices (:32 3.999/7.999 vs src/lib/landingI18n.js:32 7 990, :334/:620 6 999; C5), inclusive collective size (:50,:85; C3). :346 Basic 10 sections per doc: not covered by Part A, ask owner.
Keep: §4a checkout bugs (re-verify "poll 1.5s": [L]/elofizetes/mobile/ElofizetesPageMobile.jsx:233; CLAUDE.md says 3s), §5 lifecycle, §6/6a two-gate model, §9 schema.

## security.md — UPDATE
Security audit dated 10-24. No references.
Fixed/outdated: #2 rate limit exists (diary/share/resolve/route.js:9, in-process only); #4 partly (SameSite=Lax; no CSRF token); #5 RLS policy migrations 134-138 exist (app still uses service role, so risk stands, wording wrong); #7 currency validated against a set (invoice-ai:103), no zod; #8 fixed (invitations/[token]/register returns 409 ALREADY_EXISTS); #9 response is now `{success:true}` (but see finding 3); #13 per-route globalRateLimit exists, no middleware-wide limit; #14 done (src/lib/audit.js:62-75); #15 only security headers, X-Frame-Options and a frame-ancestors rule, no script CSP; #16 partly (Secure added on https, src/context/cookieHelpers.js).
Still valid: #1 god cookies readable by JS; #3 `POST /api/collectives/[id]/members` still inserts `status:'active'` (route.js:55; UI appears to use /invite, so also a removal candidate); #6 (not re-checked); #10 (not re-checked; "Puppeteer" is wrong, no puppeteer dependency, @react-pdf); #11 personal quotes skip shared_with validation (quotes/[id]/route.js:114); #12 loose regex (src/lib/godMode.js:13, entity/data:59-60). #17, #18 partly: per-file limits and generated keys exist. Ratings section should go.

## DB_Safety.md — ARCHIVE
12-task plan with agent prompts. References: comments in tests/db-rules.test.js:492 and tests/db-schema.test.js:163 (fix or leave).
Wrong: :3 "Planning only, no implementation" vs its own status table :623-682; :14-22, :98 RLS "stale/broken" now addressed by 134-138; :146-162, :420-426 cron and Creem fail-open: fixed (cron/expire-transfers:10, webhooks/creem:257-266); :461 in-process limiter note; :506 survey_items missing (migration 130); :527 hard delete on diary (now soft, api/diary/[id]:220); :550 "Migration 054: drop entities" is actually 139; :547 index SQL with subquery is invalid, real fix in 132 adds collectives.owner_id; :680 etc. "behind" (migrations now 211); "~140 routes", "128 migrations".
Must survive: Upstash env vars optional with in-process fallback (src/lib/rateLimitGlobal.js:1-16); "do not switch GETs to client+RLS" decision and reason (:386-398: active workspace not in JWT); Task 8 lazy-loading of entity/data still open (route still bulk-loads quote_entries, invoices, labour); migrations are applied by hand, verify 129-139 live.

## MULTI_CONTEXT.md — ARCHIVE
Entity/membership multi-context design. No references.
Entirely superseded: `memberships`, `entities`, `current_entity_id` (:19-52, :62-88) replaced by collectives/collective_members and profiles.active_collective_id (migration 052; 139 drops tables; no `from('entities'|'memberships')` in src). "Not built" list (:110-169) is mostly built (create collective, invitations, billing, roles by membership, leave/remove). Sidebar.jsx `<select>` switcher replaced by pods (desktop shell / PodStack). Nothing to preserve; current model is in CLAUDE.md.

## code-improvements.md — ARCHIVE
Refactor backlog dated 10-29. No references.
Outdated: :58-60, :67-68, :96-101 sizes and targets: kollektivak, profil, elofizetes, ajanlatok/[id], felmeres/[id] page.js are now 11-13 line mobile/desktop switchers; feltoltes/page.js at that path gone; ProjectDetailClient.jsx is 1858 lines (not 1541); AppContext 518 (not 474).
Phase 1 items verified present. Facts worth keeping (one line each in a code map): shared helpers src/lib/{permissions,utils,api}.js, hooks useTransferRequests/useScrollLock, Lightbox/ErrorBanner/StatusBadge/Badge, context action factories src/context/actions/. EmptyState.jsx has no users. Open TODO: split ProjectDetailClient, szakemberek->pro/[slug] page (not measured).

## SURVEY_TETELEK_PLAN.md — ARCHIVE
Plan for survey line items and price library. No references.
Mostly built, differently in places: tables survey_entry_items (105), catalogue_items (106), plus a second table survey_items (130, 195-197) which `/api/surveys/[id]/items` uses: the doc's :47-50 routes therefore do not match :18 table; new doc must explain which table does what. generate-items route exists; WA tools generate_entry_items / upsert_catalogue_item exist (waAssistant/agentTools.js:297,313); import-survey imports items (quotes/[id]/import-survey:76-124).
Wrong: :153-157 `/katalogus` page does not exist (catalogue_items is only used by the WA tool); "OpenAI structured output" prompt is illustrative only.
Survives: idea backlog: recalculate open quotes on catalogue price change (:193), CSV import.

## client-portal-plan.md — ARCHIVE
Early token-link portal plan. No references.
Wrong: :15 `/clients/[id]` exists (gone); :23-35 URL-token/no login (real: email OTP, `portal_otps` migration 145, src/lib/portalSession.js 48h); :30 `/p/[token]` is the diary share, not the portal; :41-75 `payment_requests`, `clients.portal_token`, `surveys.is_published` never created; :47 `entity_id`/`entities` dropped. Payment requests were realised as `payment_plan_items` / client invoices (portal/data:148; api/payment-plan).
Survives: "publish survey to client" is still not built (portal/data has no surveys) -> backlog.

## clientportal.md — ARCHIVE (move open items to TODO)
Portal concept and 21 stories. No references.
Wrong: :19-25 "Missing/Not verified" for invoices, labour, media, 48h session: done in portal/data:112-139 and portalSession.js:5; :455-458 migration 142 "Pending": file exists; :131-132 retirement done (no src/app/clients); :132 public prefixes now in publicRoutes.js; :306 Supabase OTP session (real: custom cookie session, codes expire 15 min, otp/request:29 and :32); :308 redirect etc.
Open: CP-03..06 sharing UI is orphaned (finding 4); quote auto-share on send done (quotes/[id]/route.js:111, send/route.js:143); invoices become visible via invoices/[id]/send; CP-02 301 redirect not present (route simply removed); CP-14/15 current/past and per-contractor grouping not confirmed (tab UI exists, dashboard/page.jsx:654-791); CP-22..25 future ideas.
Survives: design decisions table :29-37 (per-item opt-in sharing, client identity = email across contractors); superadmin portal view ([L]/superadmin/portals).

## translation.md — ARCHIVE
i18n plan/status dated 11-02. No references.
Wrong: :9 `middleware.js` (it is proxy); :60-85, :101-128, :159, :223-244 localized slugs and pathnames map: opposite of reality and CLAUDE.md says doing so breaks prod (routing.js pathnames `{}`); :8 410-line message files (3764 lines each); :31-55 per-file string counts meaningless after mobile/desktop split.
Note: src/proxy.js still contains slug-map code that is inert with empty pathnames.
Survives: locale via NEXT_LOCALE cookie; routes outside [locale]; possible open items: static legal pages and Hungarian API error strings not translated (T-24, T-25; not re-verified) -> TODO.

## modal-fix.md — ARCHIVE
Cancel-button cleanup checklist. No references.
Wrong: :8-9 remove Mégse/OK from ConfirmModal/AlertModal: both still have them and this is now the design (src/components/Modal.jsx:94-200, dk-btn cancel); all file line numbers (:11-25) point at files that are now thin switchers or moved. Only surviving rule: `Modal` renders its own X (Modal.jsx:84), so do not add a second close button.

## possible-features.md — MERGE into backlog
Idea list. No references.
Already built: demo mode (#2), invoice OCR+AI (#3), mobile version (#5), public website (#6, now /pro/[slug]), client quote accept/reject/question (#8, quotes part), survey->quote generation (#1, largely: quotes/ai-generate).
Still open: AI feedback on finished project (#4), longer/remember-device login (#7, not found), client issue reports after completion, client invoice comments, pay-link (none found), realtime notifications (no realtime channel found). :6 tecton.eu domain obsolete; :32 empty item.

## mobileViewImprovements.md — ARCHIVE
Mobile UX audit, 8 improvements. Referenced only by assistant memory (project_mobile_improvements).
Wrong: :3 "ready for implementation" (memory says all done; useUploadQueue, QuickCostSheet, UploadProgressBadge, last_tax_percent exist); :5 Next 15; :26-37 file paths (pages now under [locale] with mobile/ folders); :40-48, :510-523, :536-545 old component set and tokens: replaced by Pods UI (FloatingNav is only imported by Sidebar.jsx); :653 "No test runner" (vitest, tests/).
Note: useUploadQueue is used by the feltoltes page, desktop survey detail and SurveyMediaModal; mobile pods screens should be checked separately.
Survives: rules already in DEVELOPER_GUIDE (icon vs label, one primary CTA). Nothing unique.

## okos-mobile-ui-brief.md — ARCHIVE
Pre-Pods mobile brief. Referenced by design/mobile/AGENT_BRIEF.md:45 (which declares it superseded) and mobileViewImprovements.md:574.
Wrong: tokens :29-66, 5-item floating nav :83-89, desktop out of scope :26, screens §6: replaced by Pods (design/mobile/DEVELOPER_GUIDE.md).
Survives (check DEVELOPER_GUIDE has them, else add): derived quote/project inherit workspace and rooms, no picker (:170-171); user context "gloves, sunlight"; no gesture-only actions; 4.5:1 contrast and never colour alone (:70-79).

## materialpricing.md — MERGE into pricing-db-architecture.md
Scraping research log. Referenced by docs/Technical Documentation/pricing-agent-brief.md:8,114 (update those links).
Wrong: :5 "PoC build pending" (built: src/lib/pricing/, migration 169, /api/pricing, superadmin pricing-db, scripts/scrape-pricing.mjs); :507-535 schema: embedding is vector(512) not 1536 (169:92-94, embed.js), and there are more tables (pricing_sources, scrape_runs, bom_cache, basket_index); :624-628 nightly cron not in vercel.json; :644-656 PoC scope obsolete; :668-679 checklist done/obsolete; duplicated section number 5; :609-640 Firecrawl+Bauhaus only flow outdated.
Built adapters (8): avers, bauhaus, epitoanyag, gepesz, kezertuzep, marteam, praktiker, ujhaz. All other "confirmed" stores are research only.
Survives: §2 per-site quirks (Bauhaus hash pagination and ~40/category cap; Praktiker REST API, 1 req/s, 422 backoff; villanyonline 3rd-level only), rejected sources and why, ToS/robots question still open (:664), regional-coverage decision (:390-397).

## whatsapp-api.md — ARCHIVE
2144 lines of WA assistant user stories with agent prompts. No references found. Sampled (header, WA-001/002, footer, all story statuses), not read line by line.
All 31 stories marked ✅ (task checkboxes left unticked).
Wrong: :12 and intent-classifier design: current path is a tool-calling agent loop (wa/process -> waAssistant/agentLoop.js, model gpt-4o, 18 tools in agentTools.js); Whisper (:40) replaced by ElevenLabs scribe_v2 (transcribe.js); context window is 12 entries (conversation.js:100) vs "6 turns" (:52); whinself-api-notes.md (:~100) does not exist; WA-002 "verify if secret set" is now fail-closed (webhooks/whatsapp:88-93, header x-hub-signature-256 or x-whinself-signature); migrations list stops at 093, real 089-104 incl. usage/rate tables; env list lacks ELEVEN_LABS_SPEECH_TO_TEXT_API_KEY, OPEN_AI_OCR_KEY.
Gaps to TODO: no in-app UI calls /api/wa/link or /api/wa/accounts (so WA-050/060 have API only); no subscription gate on them (paid add-on per product intent).
Survives: env var names WHINSELF_BASE_URL, WHINSELF_WEBHOOK_SECRET, INTERNAL_CRON_SECRET; phone->account model (owner_member | subbie with permissions); confirm-before-financial-write rule; Hungarian number-word normalisation.

## .agents/skills/apple-design/SKILL.md — KEEP
Third-party design skill (emilkowalski/skills, pinned in skills-lock.json), symlinked from .claude/skills/apple-design. Not git-tracked (`git ls-files .agents` empty). No project claims. Note its generic advice may conflict with project design tokens; CLAUDE.md wins.

## Secrets / personal data in audited docs
Pattern scan for keys, tokens, DB URLs, phone numbers, personal emails: no hits in the .md files (whatsapp-api.md not manually read in full). PRICING.md:106-107 lists Creem product IDs (identifiers, not secrets).
