# Audit: design/desktop, design/mobile, docs/Features Explanation (2026-12-25)

Read-only audit against the working tree. Nothing was run, no repo file changed. Paths: `A/` = `src/app/[locale]/`.
Pricing judged against Part A of `design/desktop/PARITY_GAPS.md` (P-A below). Claims not listed here were either confirmed or not checked; visual fidelity of screens was not checked.

## References to these files
- `CLAUDE.md:4` includes `design/desktop/AGENT_BRIEF.md`; `CLAUDE.md:5` includes `design/mobile/DEVELOPER_GUIDE.md`. Both are loaded into every agent session, so their errors propagate. Archiving either requires editing CLAUDE.md.
- `src/app/globals.css:2210` comment points to `design/mobile/tokens.css`.
- `docs/Technical Documentation/kollektiva-subscription-tickets.md:14,26,29,305` points to the desktop AGENT_BRIEF.
- The design/mobile and design/desktop files reference each other.
- `docs/Features Explanation/` is referenced by nothing and is **untracked in git** (`??`). Do not delete it without committing or copying first.

## Code problems found along the way (not doc problems; report to owner)
1. **`/clients/[id]` does not exist.** No `src/app/clients`, no rewrite in `next.config.*`; `proxy.js:22` only excludes it. Yet `A/ajanlatok/mobile/OfferDetailMobile.jsx:474,761` and `A/projektek/mobile/ProjectDetailMobile.jsx:608,1368` copy/open `/clients/{id}`. The real portal is `/portal` (`app/api/clients/[id]/send-portal/route.js:42`). CLAUDE.md, clientportal docs, FUNCTION_MAP and 05-Clients all claim the route exists.
2. **The "20 AI calls / month" quota is only counted for invoice AI.** `checkAndIncrementAiUsage` is called only at `app/api/invoice-ai/route.js:20`. `checkGate(..'ai_prompts')` is only in invoice-ai, ocr, ai/usage. Survey/quote dictation and generation routes have rate limits but no tier gate and no quota. (P-A A10 lists only some of these.)
3. **"AI template generation once on Basic" is not enforced.** `ai_templates_generated` is set (`app/api/uploaded-quotes/generate-templates/route.js:235`) and returned (`app/api/sablonok/route.js:80`), but the generate route never checks it (lines 111-135).
4. **Mobile compact header and dock auto-hide probably never fire.** `.m-root` is height-locked with `overflow:hidden` (`components/AppShell.jsx`), pages scroll in `.m-scroll` (`globals.css:2307`), but `PageHeader.jsx:27` and `Dock.jsx:20-26` read `window.scrollY`. Only DashboardMobile passes `compact` (`:602`). Needs a runtime check.
5. **Two device-detection methods can disagree:** the shell uses user agent (`lib/detectMobile.js` in `A/layout.jsx`), pages use width (`hooks/useMobile.js`).

---

## design/desktop

### AGENT_BRIEF.md: UPDATE (heavy rewrite; auto-included)
Agent brief for the desktop Pods redesign. The work it plans is done; what should remain is a short desktop developer guide.
Wrong / outdated:
- §0a, §2, §2a, §8c, §9f: workspace pod buttons in the sidebar. **The sidebar has no workspace pods.** `components/desktop/DesktopSidebar.jsx` only reads `currentUser, isDemoMode` (:59); its one `dk-pod` is the user card (:144). Switching is done by `components/desktop/WorkspacePodStack.jsx` inside the main panel (used by dashboard, survey, offer, project lists, website). So "Sidebar never controls content / main panel never controls workspace" is inverted. CLAUDE.md "Sidebar nav" repeats the same error.
- §2a nav: lists Ötletek and Katalógus (no such routes). Actual Work group (`DesktopSidebar.jsx:79-85`): Naptár, Sablonok, Weboldalam, Kollektívák, Előfizetés. No Üzenetek and no Pre-check link.
- §3 module table: page body colours differ. `styles/desktop.css:158-168` uses deep `#0D0F13` for surveys, quotes, projects (brief: `#06302C`, `#1C1038`, `#0B0F17`). Missing modules: calendar, collectives, subscription `#B45309`, weboldalam `#1A3A5C`, templates `#7C5C2D`.
- §2 `.dk-body` padding "14px 28px 24px"; actual 20px 28px 24px (`desktop.css:204-212`).
- §2 "layout.jsx renders DesktopShell": it is `components/AppShell.jsx`, called from `A/layout.jsx`.
- §4 status table: only DD1 "done". Desktop components exist for all (`SurveyListDesktop`, `SurveyDetailDesktop` 1525 lines, `OfferListDesktop`, `OfferDetailDesktop` 2061 lines, `ProjectsListDesktop`, `ClientsDesktop`, `ProfileDesktop`, `ElofizetesDesktop`, `CalendarDesktop`, `SablonokDesktop`, `KollektivakDesktop`, `WebsiteDesktop`). Project detail desktop is `A/projektek/[id]/ProjectDetailClient.jsx`, not a `desktop/` folder. DS3 is missing from the table. §7 build order is obsolete.
- §4/§8f "Naptár, Weboldalam, Kollektívák: shell only, no new component": they have dedicated desktop components.
- §5 DU2: Kollektívák, password, delete account under Előfizetés: `/elofizetes` is its own route.
- §8a step 2 says `detectMobile` in page.js; most pages use `useMobile()` (dashboard is the exception).
- §9f "open bug" (personal dot) is fixed: `WorkspacePodStack.jsx` uses `dot: '#2A2F3A'`.
- References "CLAUDE.md rule 13 / rule 2"; current rules are R8 / R2.
Keep: header/glow CSS rule order (`desktop.css:194-201`), `contextSwitching` not `dataReady`, check a `dk-*` class exists before use, `overflow:hidden` on table cards, list+side-panel rules (§9c, §9d), wsStyle pattern, 100px header limit, SidebarKiller note (§8e, confirmed in `A/naplo/layout.js`).

### README.md: MERGE into the desktop guide, then ARCHIVE
Screen-to-route index for the desktop mock-ups.
Wrong: sidebar workspace pods and "Ötletek, Katalógus" nav (as above); DU2 route is `/elofizetes`, not `/profil#elofizetes`; "offer editor (DO2) not redrawn" is outdated: `OfferDetailDesktop.jsx:793` renders section pods.
Keep: detail-page pattern (one surface, sections as pods, items primary, actions in header, soft delete with confirm), row-action colours, "not drawn" list.

### screens/*.dc.html (11): ARCHIVE (all screens implemented; keep as visual reference only)

---

## design/mobile

### DEVELOPER_GUIDE.md: UPDATE (auto-included; the best base for a mobile guide)
Wrong / outdated:
- §1, §2a: `.m-root` is in `components/AppShell.jsx`, not `A/layout.jsx`; it uses `height: var(--100vh)` with `overflow:hidden`, not `minHeight`. The page-shell advice (§2a, §3) is outdated: pages scroll inside `.m-scroll`.
- §4 "Stack height": `PodStack.jsx:13-16` uses `window.innerHeight * 0.85`, not `max(400, min(720, h-180))`. §10 row about `STACK_H` follows.
- §4: used-on list and PodStack's home/category/list description not fully verified.
- §5 "only overlay primitive is Sheet": `components/mobile/BottomSheet.jsx` is still imported (survey detail, SurveyEntryCard, SectionCard), and CLAUDE.md R2 names BottomSheet. Owner should pick one rule; `Sheet` is far more used (about 39 files against 7).
- §6 compact header on scroll and §7 dock auto-hide: see code problem 4. PageHeader also has an `onMessages/msgCount` prop and `compact` override not documented.
- §3/§6 `--m-sheet` is `#F5F5F5` (correct here; tokens.css differs).
Keep: safe-area formulas, `--100vh` rationale, body background, PWA meta (confirmed `app/layout.js:18-26`), two colour channels, Sheet props and stacking, `--vvh`, typography, touch targets.

### DESIGN_SPEC.md: ARCHIVE after merging principles into the mobile guide
Design rationale per screen.
Wrong: §3 Offer "violet (proposed)" and §9.6: shipped. Workspace palette has 5 collective colours from `lib/podColor.js` (cobalt, orange, sky, rose, amber), not cobalt/orange; `--m-project` is `#1F2A3C` (`globals.css:2247`), not `#263248`. §4 sheet cream `#FBFAF7`: code `#F5F5F5`. §5.1 invitation/transfer banners "not yet drawn": built. §5.9 status list: DB allows active/paused/closed only (`migrations/124`).
Keep: on-site use principles (§1), status colours, states checklist (§6), accessibility (§8), entry-type tile colours, contributor behaviour, soft-delete copy rule.

### AGENT_BRIEF.md: ARCHIVE
Original build brief for Dashboard + Survey. Done. `design/mobile-pods` has no commits ahead of main.
Wrong: "decision required" items are decided (server detection in `lib/detectMobile.js`; `color_slot`, migration 192). §3 reuse `BottomSheet`. §6 "FloatingNav/WorkspacePicker superseded": FloatingNav is only imported by the unused `components/Sidebar.jsx`; `WorkspacePicker` is still used by desktop new/list pages.
Keep: the `viewport` cookie override (documented nowhere else except detectMobile).

### AGENT_PROMPT_IMPLEMENT.md: ARCHIVE
One-off prompt. Its PRs 1-4 (offers, projects, clients, profile) are built (`A/*/mobile/`).
Wrong: page.js sample imports `OffersDesktop`/`OffersMobile` that do not exist (real: `OfferListDesktop`, `mobile/OfferListMobile`); limits "surveys 5, projects 1" (P-A: Free = 1 seed each, Basic and Premium unlimited); "branch is design/mobile-pods".
Still true: PR 0 dashboard parity was **not** built. `A/dashboard/mobile/DashboardMobile.jsx` has no stat cards, latest activity, Folytasd cards or empty state (its only `dashboard` strings are grace, invitation, transfer). Carry to the ToDo list.
Keep: per-screen checklist (skeleton, offline `useOnline`, `pod-screen`, `pod-sheet`). External user-story link (claude.ai artifact) was not opened.

### AGENT_PROMPT_NEXT.md: ARCHIVE
One-off prompt, superseded. Wrong: same as above; "Offer detail NOT yet redrawn" is outdated; "/sablonok" not mentioned. Nothing unique beyond the decisions list (one profile form / one PATCH; rose and stone colours never confirmed in writing).

### FUNCTION_MAP.md: ARCHIVE (or rebuild from scratch as a feature map)
Screen-to-code map written before implementation.
Wrong: paths point to pre-split files. `DashboardClient.jsx`, `components/mobile/DocumentListPage.jsx`, `components/MobileFAB.jsx`, `UpcomingEvents.jsx`, `ClientDetailModal.jsx` have no importers (dead code). Routes `projektek/[id]/feltoltes` and `projektek/[id]/naplo/uj` do not exist. `RoomModal` does not exist (`SectionModal`). "Offer page 1.7k lines" (now split mobile/desktop). Basic limits "5 surveys / 1 project" (P-A). "Survey items: AI items only", no templates, voice notes or product search. Portal link `/clients/[id]` is broken (code problem 1).
Keep: per-module behaviour and permission rules, API lists and i18n key names; useful raw material for user stories: owner-only actions on offers, contributor own-rows-only, project status change requires a reason, shared clients read-only, currency write-once, TÖRLÉS confirmation.

### README.md: ARCHIVE
Index of the handoff. Wrong: "scope of first drop: Dashboard + Survey", offer/project "not in first implementation scope", "not designed yet", "known gaps" 1-2 are all outdated.

### tokens.css: ARCHIVE (fix the comment at globals.css:2210)
Superseded by `.m-root` in `globals.css:2221+`. Differs: `--m-sheet` `#FBFAF7` vs `#F5F5F5`; `--m-project` `#263248` vs `#1F2A3C`; code adds `--deep`, ws teal/rose/violet.

### screens/*.dc.html + _shared.css: ARCHIVE, except keep H1 and H2 until dashboard parity is decided
Note: `A-Pods`, `Project.dc.html` are early mock-ups; `Project.dc.html` is listed in no README.

---

## docs/Features Explanation
Common error: availability tables say "Free = 3 seed documents, read-only on downgrade". P-A: 1 seed document per type, seeds stay editable and cannot be deleted; other documents are read-only but deletable. "Free ❌" rows elsewhere are not covered by P-A: confirm with owner.
`lib/featureGates.js` is the code gate table; several features in it are not enforced (calendar, client_portal, pricing_db, knowledge_db have no caller).
Recommendation for the whole folder: KEEP as the base of the new feature docs, after the fixes below.

### 01-Surveys.md: UPDATE
- :25 Free "3 seed" -> 1, editable.
- :26-27 "no AI dictation on Basic; 20 calls/mo": not enforced in code (code problem 2). Owner to confirm intent.
- :14 templates also need Basic+; desktop requires Premium (P-A A7).
- Missing: voice notes, new-survey voice generation (`surveys/[id]/generate-from-voice`), property info fill, product search on items, status active/done/reopened + archive, duplicate, lock.
- :19 sharing is transfer personal -> collective (`/api/transfer-requests`), not "between accounts".

### 02-Quotes.md: UPDATE
- :15 "Only owners may change status": owner or collective admin.
- :34 Free "3 seed" -> 1. :35 "templates with 5-copy limit" -> no limit (P-A A5).
- :41 item editor route exists; :42 "PDF preview + send": send also from detail (`OfferDetailDesktop.jsx:451`).
- Missing: accept creates a project, client comments, history, drawings, custom terms PDF (mentioned), product linking/pricing on entries, transfer. Templates can only be applied from mobile (`apply-template` called only by `mobile/TemplatePicker.jsx`).

### 03-Projects.md: UPDATE
- :19 Status is Active / Paused / Closed, change needs a reason (`ProjectDetailClient.jsx:324-346`).
- :25 Free "3 seed" -> 1.
- :29-32 missing diary entry route, `/p/[token]` public diary feed, share tokens with expiry.
- Missing: invoice OCR/AI upload, invoice approval (`invoices/[id]/approve`), sending invoices and payment requests to the client (`invoices/[id]/send`, `payment-plan/[id]/send`), section cost splits, rooms sync from quote, per-item portal sharing.

### 04-Pre-Check.md: UPDATE
- :20-24 Basic ✅ -> **Premium only** (P-A; API already `app/api/pre-checks/route.js:50`; gate table still says basic).
- :15 statuses are `pending / submitted / closed` (`migrations/191`), not New/Reviewed/Accepted/Declined.
- :12 manual reordering of questions: no reorder code found in `PreCheckDetailMobile.jsx` (check).
- :27-28 routes fine; there is no desktop view and no desktop nav entry (reached from mobile Dock and new-survey screen).
- Missing: voice notes, client media upload (`pre_check_media`), email send (`pre-checks/send-email`), client note.

### 05-Clients.md: UPDATE
- :18, :36 portal: there is no `/clients/[id]`; portal is `/portal` with email OTP.
- :22 "or a direct token link": sent link is `/portal?email=...`, no token.
- :12 also company name, tax number, GDPR consent record.
- :20 "comments on quote sections": not confirmed; respond route stores a quote comment with accept/reject (`portal/quotes/[id]/respond/route.js:65`).
- Missing: message threads with clients (`/api/threads`, used by desktop clients and `/portal`), portal shows shared invoices, labour, media, payment items.

### 06-Calendar.md: UPDATE
- :11-12 no default week view. Mobile: collapsible month blocks (`CalendarMobile.jsx:5-6`); desktop: grid and timeline toggle (`CalendarDesktop.jsx:339-354`). A week strip exists on the dashboard only.
- :14 payment plan milestones are **not** on the calendar (no payment code in `A/naptar` or `api/appointments`). Events are projects, quotes, project rooms, appointments (`CalendarMobile.jsx:58-98`).
- Missing: creating an appointment can create a linked survey/quote/project (`api/appointments/route.js:74-125`), which counts as document creation.

### 07-Website-Builder.md: UPDATE (mostly correct; `/pro/[slug]` is right, CLAUDE.md's `/szakemberek` is wrong)
- :12 sections also include hero, certifications, testimonials, FAQ, service area (`app/pro/[slug]/page.js:230-663`); premium limits some (services 3 free / 8).
- :14 contact form only stores a lead (`api/pro/[slug]/contact/route.js:33`); **no email is sent**.
- :24 "Basic ✅": gate agrees; API does not use the gate (P-A A7).

### 08-Templates.md: UPDATE
- :22-23, :35, :38 the 5-template limits are obsolete (P-A: Basic and Premium unlimited). :16 Basic downgrade locking is obsolete; Free behaviour is an open question (P-A C1).
- :24 AI generation on Basic is once only.
- :13 apply to quotes is mobile only; platform template count/trades not verified.
- Keep the `source` values (duplicated / manual / ai_generated).

### 09-Media.md: UPDATE (limits match `lib/subscriptionLimits.js:80-109`)
- :13 sketches are drawings on a blank canvas, not on top of a photo (`DrawingPad` background is the previous SVG only, `components/DrawingsSection.jsx:165`).
- :12 images are resized to 1920px, about 400 KB (`lib/mediaGate.js`); "without quality loss" is wrong.
- Free "❌ uploads" (also in code) conflicts with P-A "seed documents remain editable": owner question.
- Mobile survey rooms cap non-Premium at 3 photos (P-A A7).

### 10-AI-Dictation.md: UPDATE (most wrong of the set)
- :16, :22-25 monthly limit and tier blocking only apply to invoice OCR/AI (code problem 2).
- :27 upgrade prompt on Basic: true only where `useFeatureGate('ai_prompts')` is used in the UI.
- :30 transcription is ElevenLabs (`api/transcribe/route.js:19`); generation uses per-route OpenAI models. Usage table name not verified.
- :15 also used in diary, property info, pre-check, note formatting.

### 11-Pricing-DB.md: UPDATE
- :11, :13 users search via `/api/sablonok/product-search` from mobile item editors only. `/api/pricing/products` and `probe` are superadmin only (`products/route.js`), not user routes.
- :12 price history: no code found.
- :15 no scheduled scraping: `vercel.json` has only transfer-expiry and trial crons; scraping is started from `/superadmin/pricing-db`.
- :16 BOM is a superadmin proof of concept (`api/pricing/bom-poc`).

### 12-Knowledge-DB.md: UPDATE (rewrite "what it is")
- :4-13 **there is no user-facing knowledge search.** `api/knowledge-base/search` is superadmin only (`route.js:12`). The knowledge base is used internally as context for AI generation (`quotes/.../generate-entries/route.js:79`, `lib/surveyPricing.js`, `sablonok/ai-generate`).
- :19-23 availability table therefore meaningless.
- :28 path is correct (CLAUDE.md's `docs/knowledge-base-sources.md` is wrong).

### 13-Upload-Quotes.md: UPDATE
- :14, :23-24 "approved count toward 5-own limit" -> no limit; AI generation on Basic **once** (not enforced, code problem 3). Upload itself may be gated differently (`upload_quotes` is premium in the gate table but unused): owner to confirm.
- :11 also `.doc`, HEIC/HEIF (`api/uploaded-quotes/route.js:17-27`).
- :15 "style learning" across uploads: generation reads the latest 40 uploads; no separate learning found.

### 14-Collectives.md: UPDATE
- :15 extra seats: price 1,500 Ft is in config (`migrations/202:97`) but plans in code are packages 3/6/9 seats at 4,500/9,000/13,500 Ft (`lib/collectivesService.js:85-97`, `invite/route.js:75`).
- :22-25 missing the `admin` role (may invite: `invite/route.js:28`).
- :33 "Trial / Premium 1 inclusive": matches code.
- :13 mobile pods / desktop: switching is by pod stack on desktop too, not sidebar.
- :17 frozen: also applied on trial expiry (`api/collectives/route.js:222-236`).
- Missing: document transfer requests (accept/reject/retract/expire), collective chat section, document locking.

---

## Features in code that no doc in this scope describes
(Some are covered partially in `docs/Technical Documentation` or root .md files, outside this scope.)
No description found in any .md except PARITY_GAPS:
- Sending invoices / payment requests to clients; invoice approval.
- Send portal invitation email (`clients/[id]/send-portal`).
- Superadmin email logs, "total recall" user wipe.
- Password reset flow; Clarity analytics; hero image / image library admin.
Only outside the scoped folders, or only as a passing mention:
- Document transfer to a collective with approval and expiry cron.
- Messages / threads (`/uzenetek` route exists; navigation disabled, `components/Sidebar.jsx:447`).
- Jarvis assistant sheet (mobile dashboard) and WhatsApp bot (`api/wa/*`, webhooks).
- Onboarding and welcome modals; demo mode `/demo/*`; landing page; legal pages; cookie banner.
- Subscription management (`/elofizetes`, Creem checkout, cancel/resume), trial reminder emails, account deletion with scheduled purge.
- Superadmin area (god mode, pricing, AI usage/pricing, labour rates, subscriptions, websites, portals, demo log) and `/admin/*`.
- Combined workspace view `/osszes`; in-app notifications; drawings; voice notes; labour rates; offer PDF print page options.
