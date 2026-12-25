# Audit: docs/Technical Documentation + docs/Tier-Redesign (2026-12-25)

Method: claims checked against src/, supabase/migrations/, scripts/. Pricing judged against Part A of design/desktop/PARITY_GAPS.md. No repo file changed.
Not verifiable from the repo: production DB contents (vector counts, applied migrations), Creem dashboard, external URLs, model quality and cost figures.
Paths: TD = docs/Technical Documentation, api = src/app/api.

## Summary
| File | Verdict |
|---|---|
| AppModules.md | UPDATE (base for the new module doc) |
| SuperadminFeatures.md | ARCHIVE (keep GM rules; CLAUDE.md already has them) |
| Innonest.md | KEEP (move to a product/strategy folder) |
| Jarvis.md | UPDATE |
| payment-architecture.md | UPDATE |
| kollektiva-subscription-tickets.md | ARCHIVE |
| kollektiv-invitation-flow.md | UPDATE (base for a collectives doc) |
| messageFeature.md | ARCHIVE after extracting facts |
| media-items-spec.md | ARCHIVE |
| QuoteCreationFlow.md | UPDATE |
| TemplateCreationForOffers.md | MERGE into one templates doc |
| TemplateAICreate.md | MERGE into one templates doc |
| createTemplatesFromQuotes.md | MERGE into one templates doc |
| PlatformTemplateGeneration.md | MERGE into one templates doc |
| session-survey-ai-summary.md | ARCHIVE after extracting facts |
| knowledge-base-sources.md | UPDATE |
| download-centers.md | MERGE into knowledge-base-sources.md |
| knowledge-base-coverage.md | ARCHIVE (rewrite from the DB if wanted) |
| pricing-db-architecture.md | UPDATE (rename: material-price DB) |
| pricing-agent-brief.md | ARCHIVE |
| Ü-L-1 ... I_.pdf | ARCHIVE/delete (duplicate source data) |
| Tier-Redesign/implementation-stories.md | ARCHIVE (false "COMPLETE" status) |

## Cross-cutting
- Portal: several docs cite `/clients/[id]`. That route no longer exists under src/app; the portal is `/portal` with email OTP (api/portal/otp/request|verify). CLAUDE.md has the same stale claim.
- "Survey items" table is `survey_entry_items`; no `survey_items` table is used (CLAUDE.md "Known Issues" and pending migration 130 are stale too).
- Outside scope: CLAUDE.md:355 points to docs/knowledge-base-sources.md (real path is under Technical Documentation); CLAUDE.md "source-balanced retrieval" is stale.
- "Pricing" means two things (subscriptions vs material prices). Name them apart in new docs.
- No credentials found in the scoped docs. createTemplatesFromQuotes.md and PlatformTemplateGeneration.md name real people (contractors and their clients): createTemplatesFromQuotes.md:247-276,343; PlatformTemplateGeneration.md:19-22,182-190. Anonymise before keeping. docs/Quotes/ (git-tracked, outside scope) has client names in PDF filenames.

## Code bugs noticed while auditing (not doc problems, not fixed)
1. api/webhooks/creem/route.js:208-211 and 489-492 set `collective_members.status='retracted'`. The CHECK (migration 066) allows only invited/active/blocked, so the update should fail; errors are not checked. Pending invitations live in `collective_invitations` (status 'pending'), so they are probably never retracted on freeze.
2. Monthly AI limit: `checkAndIncrementAiUsage` is called only by api/invoice-ai/route.js. No other AI route enforces it.
3. No survey-item soft delete: api/surveys/[id]/items/[itemId]/route.js:89 hard-deletes (allowed for sub-records, but the planned "don't re-add deleted items" is absent).

---

## 1. AppModules.md
Verdict: UPDATE. Spec of Pre-Check, Survey, Quote, Project. Referenced by Jarvis.md:212.
Wrong:
- L3 refers to docs/Jarvis.md; L271 docs/Innonest.md (both are in TD).
- Pre-Check status Draft/Sent/Submitted/Reviewed/Accepted/Declined (~L60): DB allows only pending/submitted/closed (migration 191:16-17).
- "Create Survey/Quote from Pre-Check with prefill ... Built": PreCheckDetailMobile.jsx:265-266 only pushes to /felmeres/uj and /ajanlatok/uj, no data passed. Same error in Cross-module Flows.
- Pre-check client page is `/precheck/[token]`; not stated. Question generation is api/pre-checks/generate-questions (gpt-4o), not an anonymous "AI call".
- Survey/quote "Share (read-only link) public token ... Built": no share token for surveys or quotes exists (only diary_share_tokens).
- Tables: `survey_items` does not exist (it is survey_entry_items); `project_media` not used anywhere.
- "Upload invoice (OCR) POST /api/projects/[id]/invoice-media, ElevenLabs": that route is GET only; OCR is api/invoice-ai (gpt-4o / gpt-4o-mini).
- "POST /api/projects/[id]/rooms/[roomId] entries": route has PATCH/DELETE only. "Assign members POST": route is PUT.
- "Payment reminder CRON checks payment_due_date": vercel.json crons are only expire-transfers and notify-trial-expiry; nothing in api/cron reads payment_due_date.
- "Digital signature: Sketchpad (mobile) / name typed": no signature capture in ajanlatok code; only PDF signature lines.
- "`is_read_only` locked for free tier after limit": obsolete; per pricing, Free edits only seed docs, everything else read-only.
- Pre-Check has no tier stated: must be Premium only.
- "AI via openaiChat": survey/quote generation goes through src/lib/generateWorkProgram.js.
- "soft delete ... Only Owner/Admin may change status": not re-verified.
Keep: four-module workflow, field tables, quote status flow, `generate-from-voice` prerequisite (voice_notes must be PATCHed first), PDF output fields, shared-concepts table. All PDF gaps (logo, contractor email/website) still true (OfferPdfTemplate.jsx has neither).

## 2. SuperadminFeatures.md
Verdict: ARCHIVE. God-mode bug backlog. Unreferenced.
Stale: all four items are done:
- BUG-1: `?real=1` at context/AppContext.jsx:115 and api/auth/profile/route.js:18-19.
- BUG-2: AppContext.jsx:376-378 dispatches to switchImpersonatingContext.
- FEAT-1: cookie-only toggle at components/Sidebar.jsx:99. But the old Sidebar is no longer used for authenticated [locale] pages (AGENT_BRIEF 8g), so whether SA has the toggle in the new shells is unverified/likely lost.
- BUG-3: `on_behalf_of` used in api/website and website/upload.
- GM-6 / "resolveEffectiveUserId only on /api/entity/data": false. Also used by api/auth/profile, workspace/combined, website (+leads, leads/unread, upload), collectives/my-invitations. api/entity/data did not show in the call grep. CLAUDE.md repeats this claim.
Keep: identity layers, cookies (god_mode_user, god_mode_entity), sessionStorage god_mode, GM-1..5, 7, 8.

## 3. Innonest.md
Verdict: KEEP. Competitor analysis. Referenced by AppModules.md:271, Jarvis.md:213.
- "docs/munkalap_2026-19.pdf": now docs/Quotes/Nandor/munkalap_2026-19 (1).pdf.
- Listed "cannot copy easily" items that are not built: offline resilience, collective-intelligence suggestions (no evidence in code).
- Logo/email/website/performance-date gaps still true.

## 4. Jarvis.md
Verdict: UPDATE. Voice assistant design. Referenced by AppModules.md:3 and itself.
- "branch: Jarvis": the feature is on main (DashboardMobile.jsx:22 imports JarvisSheet).
- No tier stated. PARITY B6.4 gates it with `ai_prompts`, but api/jarvis/classify has no checkGate (PARITY A10) and no rate limit seen.
- "Phase 4 Schwarmwissen / knowledge base": KB search is superadmin only.
- Paths docs/Jarvis.md etc. are wrong (TD).
- Iron Man button/scroll reveal details not re-verified.
Keep: principles (propose, never auto-execute; always personal workspace; transcript is the brief), intent table, edge-case decisions, mobile only, classify model gpt-4o-mini, scribe_v3.

## 5. payment-architecture.md
Verdict: UPDATE. Creem subscription flow. Unreferenced (declares itself authoritative).
- Covers only Premium: no Basic tier (NEXT_PUBLIC_CREEM_BASIC_PRODUCT_ID, ElofizetesPageMobile.jsx:440), no Free, no trial.
- Env table lacks the Basic product id.
- Webhook table omits subscription.paused, .updated, .payment_failed (creem/route.js ~518-575) and payment grace (`payment_grace_days`).
- "subscription.canceled: revoke ... user retains access until period_end": row is self-contradictory; code calls revokePremium inside the canceled case (route.js ~498) under a condition. Re-verify before restating.
- "period_end cleared" on resume, and "frontend detection order": not re-verified. PRICING.md 4a covers the same ground; keep one.
- "Inclusive collective" fix: migration 189 / 132; state once.
Keep: cancel-at-period-end semantics, sub_ vs ch_ ID rule, two activation paths, 90s timeout (ElofizetesPageMobile.jsx:235-240), fail-closed webhook signature, failure-mode table.

## 6. kollektiva-subscription-tickets.md
Verdict: ARCHIVE. Finished ticket list for collective lifecycle. Self-reference L17; cited by migrations/159 header comment.
- Bootstrap prompt says commit to branch design/mobile-pods (L~23): work is on main. Dangerous if reused.
- Path L17 docs/kollektiva-... is wrong. "CLAUDE.md §10" no longer numbered so.
- BK-03 "DONE (helper only)": helper now wired into many routes (checkCollectiveStatus).
- BK-04/05 retract of invitations is broken (code bug 1).
- DK-08/09, MK-08/09 banners: dashboard banners were later removed (implementation-stories "Post-ship").
- Size tiers xs-xl / paid add-on collectives: confirm against PRICING.md §3; Part A only says Premium may add collectives, size open (C3).
Keep: states not_activated -> active -> frozen -> deleted; only one not_activated per owner (409, api/collectives/route.js ~289-309); inclusive collective is always active xs, frozen/unfrozen only by Premium changes, never deletable; lifecycle helper src/lib/collectiveGuard.js; migration 159 columns.

## 7. kollektiv-invitation-flow.md (Hungarian)
Verdict: UPDATE. Invitation flow end to end. Unreferenced.
- "TecTon" account and https://app.tecteon.com links (L~14, ~42): old brand; code builds `${APP_URL}/invitations/[token]` (invite/route.js:128-129).
- Missing: Premium only; blocked when collective not active (checkCollectiveStatus, invite/route.js:32); seat limit 403 `seat_limit_reached` (:92-101).
- Table says status CHECK includes retracted: added by migration 065, fine. Migration list stops at 066; lifecycle migrations 087, 132, 159, 160, 165, 192 missing.
- Sidebar tooltip reset and "/profil delete -> 876000h ban" details not re-verified (account route uses softDeleteUser).
- "no sidebar" page, sub-states: page.js ~216-223 confirms decline link.
Keep: endpoints (invite, accept 410/409, register, decline without auth, retract DELETE), roles (accept -> contributor/active), email template ids, block/remove/leave effects.

## 8. messageFeature.md
Verdict: ARCHIVE (user stories, built). Cited by migrations/143 and 144 comments.
- Actor/US-011: client is unauthenticated at /clients/[id]: now /portal with OTP.
- US-004: bell "in the sidebar": desktop dashboard bell has no click handler (PARITY B6.1).
- Schema threads type 'client'|'collective': code also uses type 'direct' with owner_id/recipient_user_id (lib/messageService.js:30, 53).
- Notification types member_joined, collective_activity, client_message: only collective_message and the three portal types found.
- US-013 Messages page exists (/uzenetek); its sidebar entry is not in the desktop nav list in AGENT_BRIEF (unverified).
- US-006 20 emails/hour limit and US-002 300-char cap: not found in portal respond route.
Keep: scoping rules (only own clients; only members of shared collective), respond actions accepted/rejected/question, no email for team chat.

## 9. media-items-spec.md
Verdict: ARCHIVE. Implementation spec, implemented (lib/mediaUsage.js, api/media-items/[id], api/quotes/[id]/copy-survey-media, SectionMediaGrid mediaItems prop, quotes GET returns media_items).
- "What still needs doing" framing is stale; path src/app/ajanlatok/uj is now src/app/[locale]/ajanlatok/uj; that page uses import-survey, and no client caller of copy-survey-media was found (only import-survey mentions it).
- Step 6 says POST .../delete; it is a DELETE on [id].
Keep: shared R2 key reference-counting rule across survey_media (drive_file_id) and media_items (r2_key); column mapping; Step 8 quote->project media copy noted as not done (not re-verified).

## 10. QuoteCreationFlow.md
Verdict: UPDATE. Mobile quote creation stepper. Unreferenced.
- AI path "coming soon / Hamarosan alert": live, OfferNewMobile.jsx:267-272 calls api/quotes/ai-generate. (A "Hamarosan" string remains at :551, purpose not checked.) Step structure changed (session summary: workspace -> mode -> title/client -> AI describe).
- "AI quote generation pipeline: Future"; "Template apply per section: Next": both built (api/quotes/[id]/sections/[sectionId]/apply-template, generate-entries, TemplatePicker.jsx).
- "free-tier limit LIMIT_REACHED": pricing: Free creates nothing; Basic unlimited.
Keep: four origins, section picker, import-survey optional entry_ids (route.js:48), always use AppContext createQuote, desktop still old form (PARITY B2.5/B2.6).

## 11. TemplateCreationForOffers.md
Verdict: MERGE into a single templates doc. Referenced by QuoteCreationFlow.md:143.
- AI generate and product search "Next": built (api/sablonok/ai-generate, api/sablonok/product-search, used in SablonokMobile.jsx:641,1318).
- `POST /api/sablonok/[id]/ai-check`: does not exist.
- ai-generate is not "KB -> GPT-4o": model gpt-5.2, 3 levels.
- "Users cannot delete sections / every template has 6": AI-from-quotes templates are flat.
- No tier/limits; say Basic and Premium unlimited (Free open, C1).
Keep: six section keys and names, src/lib/templateSections.js as single source, section_names JSONB, product reference stored as id+name snapshot, suggest-only principle.

## 12. TemplateAICreate.md
Verdict: MERGE into templates doc. Unreferenced.
- All levels "gpt-4o-mini": api/sablonok/ai-generate/route.js:19 uses gpt-5.2; cost figures therefore wrong.
- "10 generations/month per Premium planned", tier framing: obsolete/unbuilt. Only 20/h rate limit (route.js:320). No checkGate in that route (PARITY A10).
Keep: 3-level pipeline (structure, KB enrich, product match), material+labour pairing, section routing rules, hourly_rate default 10000, labor->labour normalisation, L2 add-only constraint.

## 13. createTemplatesFromQuotes.md
Verdict: MERGE into templates doc (best current of the four). Unreferenced.
- Tier: "Premium user" framing; uploads require Premium in code (api/uploaded-quotes/route.js:121,142) but target is Basic may generate ONCE (Part A14). ai_templates_generated flag (migration 211) not mentioned.
- "4-entry minimum" (code :213) vs prompt "minimum 5 entries": both stated; fine but confusing.
- Phase 1 UI "mobile only": still true.
- "gpt-5.2 ... work program, fill-entry" table: work program uses gpt-6.2-sol (lib/generateWorkProgram.js:10), fill-entry gpt-5.2; OK apart from label.
- Test results section is a session log: drop.
Keep: upload limits (10 MB, 40 files, 40/h; generate 10/h), formats, documentExtract.js, pdfjs note, migrations 194/208/209/210, GCD price rules, AAM labour-only assumption, cleanup script scripts/cleanup-user-templates.mjs, Responses API notes (json word requirement).

## 14. PlatformTemplateGeneration.md
Verdict: MERGE into templates doc (ops appendix). Unreferenced.
- Verified: script uses gpt-4o-mini, writes migrations/176_platform_templates_v2.sql, 50 specs, 41 PDFs now in docs/Quotes (4 David Vanyo + 37 Nandor), so "37 PDFs, 36+1" is outdated.
- Re-running overwrites an already applied migration file and deletes all platform templates: warn; use a new migration number.
- Customer copies: templates may carry user duplicates; check before delete (not verified).
Keep: trade-pattern knowledge (two-phase plumbing, always-paired items, heating sequence), grounded-vs-AI-only trade table, SPECS format.

## 15. session-survey-ai-summary.md
Verdict: ARCHIVE after moving facts into a survey/quote AI doc. Unreferenced in repo (user memory index links it).
- Branch Jarvis; on main now.
- generate-from-voice and generate-items model "o3": both gpt-6.2-sol (generateWorkProgram.js:10, generate-items/route.js:8); fill-entry "gpt-4.1": gpt-5.2.
- "Priority 1" soft delete on survey_entry_items: not done; "Priority 2 quote from survey": done later in the same file.
- "cost summary" etc. are UI history.
Keep: lib/surveyPricing.js pipeline (embeddings + keyword + gpt-4.1-mini picks product), lib/generateWorkProgram.js shared by survey and quote, labour_rates table and fallback tiers, pricing_products all priced per 'db' and migration 200 package sizes, KATA labour-only rationale, product-pricing toggle, quote placeholder-section/import-survey gotcha.

## 16. knowledge-base-sources.md
Verdict: UPDATE. KB source inventory and ops. Referenced by CLAUDE.md:355 (wrong path) and docs/Features Explanation/12-Knowledge-DB.md:28.
- Sources missing: festes (7_Festes), vakolat (8_Vakolat), parketta (9_Parketta), quotes_seed (10_Quotes); see scripts/dc-embed.mjs:45.
- "Add to SOURCES in search route" and "Source balance: ceil(match_count / SOURCES.length)": no SOURCES array; route does one global search (POOL = max(50, match_count*5)) with max 4 chunks per source, 2 per document (api/knowledge-base/search/route.js ~24-65).
- HNSW note still right and migration 174 also keeps VOLATILE + ef_search=400; mention 174 (document weights, dc-set-weights.mjs).
Keep: source URLs, download quirks, pipeline scripts, VOLATILE rule.

## 17. download-centers.md
Verdict: MERGE into knowledge-base-sources.md. Referenced by scripts/dc-discover.mjs:15,166 (update that path).
- Status table: rigips "Not started" (176 md, 176 pdf on disk), baumit "not researched" (1 file), mapei "In progress" vs "Phase 1 complete" in the same doc; weber "future" (190 md) under mislabelled heading "mapei-weber".
- "Add to scripts/sources.json": it only lists knauf, baumit, mapei.
- /tmp/mapei-tds-download.mjs reference is dead.
- Env var name stated OPEN_AI_OCR_KEY: not re-verified.
Keep: per-site scraping strategies (Knauf CF/Firecrawl, Mapei TDS URL pattern `1_` = TDS, Rigips pagination, skip LEJÁRT), null-byte stripping, pdfplumber preference, 512 dims.

## 18. knowledge-base-coverage.md
Verdict: ARCHIVE. Topic coverage matrix, Knauf-era snapshot. Unreferenced.
- "Mapei completely missing", "Baumit/Weber missing", "Painting/Tiling/Plumbing/Electrical 0%": folders now hold Mapei 239 md, Weber 190, Festes 7, Gep 9, Parketta 5, Vakolat 3 (DB ingest itself unverified).
Keep: nothing essential beyond the gap idea; regenerate with scripts/dc-status.mjs.

## 19. pricing-db-architecture.md
Verdict: UPDATE. Material-price scraping DB design. Referenced by pricing-agent-brief.md:7.
- "Ready to build": built (migration 169, src/lib/pricing/, api/pricing/*, superadmin/pricing-db).
- vector(1536) in diagram vs 512 elsewhere (migration 169:94 is 512).
- tsvector 'hungarian': migration 169:126 uses 'simple'.
- Weekly Sunday cron: not in vercel.json.
- API list (search, bom, categories, sources, history, scrape/trigger, products/:id): actual routes are bom-poc, enrich, probe, products, runs, scrape.
- BOM engine "Claude": bom-poc uses gpt-4o. pricing_bom_cache and pricing_basket_index unused in code.
- /superadmin/pricing-poc: page is superadmin/pricing-db.
- Three quote modes, history views: not built.
- "AI quote engine powers /ajanlatok": real path is lib/surveyPricing.js (see #15).
- Missing package_size_kg/l (migration 200).
Keep: table purposes, taxonomy and trade mapping, brand tiers, free-tier storage reasoning; unbuilt ideas as backlog. External source list also in /materialpricing.md.

## 20. pricing-agent-brief.md
Verdict: ARCHIVE. Build brief for agents. Unreferenced.
- References /docs/pricing-db-architecture.md (wrong path).
- Plans .ts files; code is .js. Adapters present: avers, bauhaus, epitoanyag, gepesz, kezertuzep, marteam, praktiker, ujhaz (status table says only 3 done and lists others as to-do). merkapt/anda not built. firecrawl.js, enrich.js unmentioned.
- API routes search/bom/history do not exist.
- Praktiker "needs Firecrawl": status table itself says direct REST API.
Keep: per-adapter quirks in §5 and status notes (Praktiker REST perPage=100, retry on 422; Bauhaus sitemap 403); normalise maps are in code (normalize.js).

## 21. Ü-L-1 Alápincézett lábazat kialakítás I_.pdf
Verdict: ARCHIVE/delete. Knauf construction detail drawing, not documentation. Byte-identical (md5) to knowledgebasis/1_Knauf/PDF/ copy. Git-tracked. Named only as an example in knowledge-base-coverage.md (the KB copy).

## 22. Tier-Redesign/implementation-stories.md
Verdict: ARCHIVE. Three-tier implementation stories. Unreferenced.
Status "COMPLETE, all phases shipped" is false:
- US-A-01..03 not done: api/surveys/route.js:64, quotes/route.js:53, projects/route.js:30 still call checkPersonalLimit; no checkGate('document_create').
- US-A-06 monthly AI limit only in api/invoice-ai.
Conflicts with Part A:
- featureGates snippet and actual file: pre_check 'basic' (must be premium); template limits 5 (must be none); upload_quotes premium (must be basic, generation once).
- US-A-05 and US-UI-06 five-template limit: obsolete.
- Basic defined as "no AI": Part A allows one quote-based generation.
Other drift: US-F-01 snippet lacks collectiveMinTier and templates_duplicate/own; US-B-01 env name CREEM_BASIC_PRODUCT_ID (real: NEXT_PUBLIC_CREEM_BASIC_PRODUCT_ID; checkout route takes productId, per its own deviations table); points to PRICING.md as source of truth (itself needs Part A12 fixes).
Keep: tier values free/basic/trial/premium; migrations 202-204; getEffectiveTier lives in lib/featureGates.js; trial = 14 days; checkGate/useFeatureGate pattern with inCollective; deviations table bug fixes (revokePremium writes 'free'); media limits (Basic 10/section, 20/doc; Premium 25/100, 5 videos; open question C4); pricing_config keys.

## Suggested target set for new docs
modules (from 1), collectives (7 + states from 6), billing (5 + PRICING.md), templates (11-14), ai-survey-quote (15), voice-assistant (4), knowledge-base (16+17), material-prices (19), competitors (3).
