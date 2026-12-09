# JARVIS — AI Assistant for OkosSzaki

## What is JARVIS?

JARVIS is the voice-first AI input layer of OkosSzaki. Instead of navigating screens and filling forms, the contractor speaks naturally — in Hungarian, while standing on-site, with dirty hands — and JARVIS understands, acts, and brings them exactly where they need to be.

The name reflects the product philosophy: an assistant that knows your context, anticipates your needs, and removes friction from every interaction.

---

## The Problem it Solves

Contractors work across 3 dimensions simultaneously:
- **Horizontal:** project lifecycle (Pre-Check → Survey → Quote → Project → Invoice)
- **Vertical:** jumping between multiple active sites and projects every day
- **Cognitive chaos:** client calls arriving while on-site — details forgotten by the time paperwork happens

The two most common contractor complaints:
1. *"We hate paperwork. We don't want to do it."*
2. *"I can't get ChatGPT to remember my previous offers. I have to re-teach it every time."*

JARVIS addresses both. It eliminates paperwork friction AND provides persistent context — unlike ChatGPT, it knows your projects, your clients, your history.

---

## Goal

**One voice command → you are in the right place, with the right document, ready to act.**

Not full autonomy. Not replacing human judgment. The contractor stays in control. JARVIS is a smart shortcut, not an autonomous agent.

---

## Core Principles

1. **Pre-fill and propose, never auto-execute** — the user always confirms before anything mutates
2. **The Bottom Sheet IS the confirmation** — JARVIS navigates + pre-fills; existing UI handles validation and save
3. **Always create in personal workspace** — no workspace selection during JARVIS flow; user transfers later
4. **The transcript IS the brief** — spoken description feeds directly into AI generation; never ask the user to repeat themselves
5. **Narrow and reliable beats broad and brittle** — better to do 5 things at 95% confidence than 20 at 60%

---

## How it Fits in the Overall Product

The existing app (Pods UI, Bottom Sheets, document screens) is the **output layer**.
JARVIS is the **input layer**.

```
INPUT LAYER          →    JARVIS (routing + classify)   →    OUTPUT LAYER
Voice command             2-call LLM                         Pods UI
Uploaded photo            Intent → Action                    Bottom Sheets pre-filled
Quick text note           Create / Navigate / Edit           Document screens
                                                             User confirms → save
```

Nothing in the existing app changes. JARVIS is a smarter `+` button.

---

## Technical Architecture

### Entry Point (Mobile only — dashboard)
- **File:** `src/app/[locale]/dashboard/mobile/DashboardMobile.jsx`
- A fixed Iron Man mask button sits permanently behind the Dock at z-index 19
- Dock is z-index 20 and slides away on scroll (progress-based, not boolean)
- When Dock slides away → Iron Man mask is revealed beneath it (always was there)
- Tapping mask → `sheet = 'jarvis'` → opens `JarvisSheet`

### JarvisSheet Component
- **File:** `src/components/mobile/JarvisSheet.jsx`
- Uses `Sheet` from `src/components/mobile/Sheet.jsx`
- **Phases:** `idle → recording → processing → confirm → creating → error`
- Recording: MediaRecorder API, picks best supported mimeType
- Sends audio to `/api/transcribe` (ElevenLabs Scribe v3)
- Sends transcript + user's doc lists to `/api/jarvis/classify`
- Shows confirm card → user taps → creates doc or navigates

### Classification API
- **File:** `src/app/api/jarvis/classify/route.js`
- POST: `{ transcript, surveys[], quotes[], projects[] }`
- Uses `openaiChat` from `src/lib/aiService.js` (gpt-4o-mini, temp 0.1)
- Returns: `{ intent, matched_id, matched_name, extracted_title, confidence, display_text }`
- Logged to `wa_ai_usage` table automatically via aiService

### Transcription API (existing, shared)
- **File:** `src/app/api/transcribe/route.js`
- POST: FormData with `audio` file
- Uses `elevenLabsTranscribe` from `src/lib/aiService.js`
- Returns: `{ transcript }`

### AI Survey Generation (existing, shared)
- **File:** `src/app/api/surveys/[id]/generate-from-voice/route.js`
- POST: no body — reads `survey.voice_notes` from DB
- JARVIS saves the transcript as a voice note before calling this
- Fire-and-forget: survey opens immediately, entries appear as AI generates

---

## Current Implementation State

### ✅ Built (branch: Jarvis)

| Feature | File | Status |
|---|---|---|
| Iron Man floating button | `DashboardMobile.jsx` | Done — scroll-progress reveal |
| Dock scroll-progress hide | `src/components/mobile/pods/Dock.jsx` | Done — no more boolean snap |
| JarvisSheet component | `src/components/mobile/JarvisSheet.jsx` | Done — full phase flow |
| /api/jarvis/classify | `src/app/api/jarvis/classify/route.js` | Done — gpt-4o-mini |
| Survey creation from JARVIS | JarvisSheet.jsx | Done — creates personal, fires AI |
| Quote creation from JARVIS | JarvisSheet.jsx | Done — creates blank personal |
| Project creation from JARVIS | JarvisSheet.jsx | Done — creates blank personal |
| Navigation intents | JarvisSheet.jsx | Done — all main routes |
| Specific doc open | JarvisSheet.jsx | Done — fuzzy match via LLM |

### 🔧 Pending (prioritised)

| Feature | Priority | Notes |
|---|---|---|
| Client fuzzy match in classify | High | Pass client list to classify; return `matched_client_id` or `extracted_client_name` |
| Client not found → 1-tap create | High | Confirm card: "Horváth nincs az ügyfelekben — létrehozzam?" toggle |
| Multiple doc matches → pick list | High | If confidence < 0.7 or 2+ matches: show 3 tappable rows in sheet |
| JARVIS on other pages (not just dashboard) | Medium | Global access via Dock `+` long-press or dedicated tab |
| Edit existing entry via JARVIS | Medium | "Change tile price in Kovács quote" → opens entry sheet pre-filled |
| WhatsApp as JARVIS input | Low | Audio message → same classify pipeline → pushes result to app |
| Offline queue | Low | Record voice, process when signal returns |
| Proactive reminders | Low | "Quote unsent for 5 days" notifications |

---

## Classification Intent Reference

| Intent | Action | Route |
|---|---|---|
| `new_survey` | Create survey (personal) + AI fill if transcript detailed | `/felmeres/[id]` |
| `specific_survey` | Navigate to matched survey | `/felmeres/[matched_id]` |
| `new_quote` | Create quote (personal) blank | `/ajanlatok/[id]` |
| `specific_quote` | Navigate to matched quote | `/ajanlatok/[matched_id]` |
| `new_project` | Create project (personal) blank | `/projektek/[id]` |
| `specific_project` | Navigate to matched project | `/projektek/[matched_id]` |
| `nav_surveys` | Navigate to list | `/felmeres` |
| `nav_quotes` | Navigate to list | `/ajanlatok` |
| `nav_projects` | Navigate to list | `/projektek` |
| `nav_clients` | Navigate to list | `/ugyfelek` |
| `nav_calendar` | Navigate | `/naptar` |
| `nav_dashboard` | Navigate | `/dashboard` |
| `unknown` | Show error, offer retry | — |

---

## Edge Cases — Decisions Made

| Case | Decision | Rationale |
|---|---|---|
| Client mentioned but not in DB | Create doc without client; show warning chip in confirm card; offer 1-tap create | Never block creation — contractor just wants to move |
| Multiple docs match (e.g. 2 "Kovács" surveys) | Show pick list (max 3 rows) in the sheet | User resolves in 1 tap; don't guess |
| Vague command ("new survey", no detail) | Create blank, skip AI generation (`hasDetail = transcript.length > 15`) | No detail = no AI; don't generate generic garbage |
| Detailed command | Save transcript as voice_note → fire `generate-from-voice` (background) | Transcript IS the brief — don't ask user to repeat |
| Wrong workspace | Always personal; user transfers later | Removes the most common friction point in creation flow |
| Transcript too short (<1000 bytes audio) | Show error: "Túl rövid felvétel" | MediaRecorder minimum for meaningful speech |

---

## Roadmap

### Phase 1 — Navigation + Creation *(current — branch: Jarvis)*
Voice → classify → navigate or create blank doc.
Survey: transcript → voice note → AI fills sections in background.

### Phase 2 — Document-aware editing
"Change the tile price in the Kovács quote" → open correct entry sheet pre-filled.
"Add labour entry to bathroom section" → open entry sheet on correct section.
Client matching and 1-tap client creation in confirm flow.

### Phase 3 — Proactive intelligence
"Quote for Horváth hasn't been sent in 5 days" → reminder.
"Payment overdue for Kovács project" → prompt.

### Phase 4 — Schwarmwissen
Anonymised collective intelligence: "Others doing bathroom renovation also include waterproofing."
MAPEI / manufacturer knowledge base for technically correct work procedures.

### Phase 5 — WhatsApp as primary interface
Send WhatsApp audio → JARVIS processes → updates app.
"What did Kovács say on Monday?" → answer from your document RAG.

---

## Key Files Reference

```
src/
  app/
    api/
      jarvis/classify/route.js          ← intent classification (gpt-4o-mini)
      transcribe/route.js               ← ElevenLabs audio → text
      surveys/[id]/generate-from-voice/ ← AI survey section + entry generation
      surveys/route.js                  ← POST: create survey
      quotes/route.js                   ← POST: create quote
      projects/route.js                 ← POST: create project
    [locale]/dashboard/mobile/
      DashboardMobile.jsx               ← Iron Man button + sheet='jarvis' trigger
  components/mobile/
    JarvisSheet.jsx                     ← full JARVIS UI (phases, mic, confirm, create)
    Sheet.jsx                           ← base bottom sheet component
    pods/Dock.jsx                       ← scroll-progress hide (zIndex 20, above JARVIS)
  lib/
    aiService.js                        ← openaiChat, elevenLabsTranscribe (shared)

docs/
  Jarvis.md                             ← this file
  AppModules.md                         ← Pre-Check, Survey, Quote, Project full spec
  Innonest.md                           ← competitive analysis vs innonest.hu
```

---

## What JARVIS is NOT

- Not a fully autonomous agent — user always confirms before any action
- Not a replacement for the app UI — the app handles detail editing
- Not trying to handle every edge case in v1 — start narrow, expand with confidence
- Not on desktop — mobile only for now (contractors are phone-only)
