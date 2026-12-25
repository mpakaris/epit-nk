# Documentation cleanup plan (awaiting owner approval, 2026-12-25)

Evidence per file: `audit-root.md`, `audit-technical.md`, `audit-design-features.md` in this folder.
Nothing is deleted: "archive" means move to `docs/archive/`.

## Keep
- AGENTS.md
- .agents/skills/apple-design/SKILL.md (third party)
- docs/Technical Documentation/Innonest.md

## Archive (after moving still-valid facts, listed in the audits, into the new docs)
- Root: DB_Safety.md, MULTI_CONTEXT.md, code-improvements.md, SURVEY_TETELEK_PLAN.md, client-portal-plan.md, clientportal.md, translation.md, modal-fix.md, mobileViewImprovements.md, okos-mobile-ui-brief.md, whatsapp-api.md (only sampled by the auditor)
- design/desktop: README.md, screens/
- design/mobile: DESIGN_SPEC.md, AGENT_BRIEF.md, AGENT_PROMPT_IMPLEMENT.md, AGENT_PROMPT_NEXT.md, FUNCTION_MAP.md, README.md, tokens.css, screens/ (hold H1/H2)
- docs/Technical Documentation: SuperadminFeatures, kollektiva-subscription-tickets, messageFeature, media-items-spec, session-survey-ai-summary, knowledge-base-coverage, pricing-agent-brief, implementation-stories, the duplicate Knauf PDF

## Merge
- possible-features.md -> TODO backlog
- materialpricing.md -> pricing-db-architecture
- the four template docs -> one
- download-centers -> knowledge-base-sources

## Rewrite / update
CLAUDE.md, PRICING.md, security.md, design/desktop/AGENT_BRIEF.md, design/mobile/DEVELOPER_GUIDE.md, docs/Features Explanation (all 14), and technical docs: AppModules, Jarvis, payment-architecture, kollektiv-invitation-flow, QuoteCreationFlow, knowledge-base-sources, pricing-db-architecture

## Proposed new structure
    CLAUDE.md                 short: rules and pointers only
    docs/README.md            index
    docs/product/pricing.md   the only place pricing is stated
    docs/product/features/    one file per feature (from Features Explanation)
    docs/architecture/        data model, auth and permissions, payments, AI, knowledge/pricing DB
    docs/design/              mobile.md, desktop.md
    docs/TODO.md              user stories
    docs/archive/

## Order
1. Commit untracked docs so nothing can be lost (needs owner OK)
2. Archive and move
3. Write new docs, one agent per area, after the code fixes land
4. TODO.md with user stories (Part A leftovers, Part B, code issues found by the audits)

## Code issues found by the audits (for TODO.md; unverified unless marked)
- [verified] A database backup with client and profile records is tracked in git
- [verified] Default password in app/api/admin/reset-password/route.js
- /clients/[id] does not exist but offer and project screens copy and open it; the portal is /portal
- Monthly AI quota counted only for invoice AI
- collective_members.status 'retracted' is rejected by the DB CHECK (webhooks/creem ~208, ~489; also used in downgradeLock)
- POST /api/collectives/[id]/members adds members as active without consent
- PortalShareSection.jsx is imported nowhere
- entity/data ETag only detects new records (stale 304)
- Root proxy.js appears unused (src/proxy.js is the one in the build)
- Mobile dock auto-hide and compact header listen to window scroll (needs runtime check)
