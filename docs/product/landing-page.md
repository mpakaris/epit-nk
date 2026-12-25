# Landing page: concept

> **Status 2026-12-25: prototype only, nothing built in the app.** Current page: `src/app/page.js`, copy in `src/lib/landingI18n.js`. Prototype: `design/landing/index.html` (open in a browser; private copy: https://claude.ai/artifact/L4rx3zzJ2bsPSoQzpeBWmR). Tasks: `openTask.md`, epic E7.

## Decided by the owner

- Audience: solo contractors in Hungary, mostly on a phone, mostly arriving from Facebook. Mobile first.
- Main offer: 14 days of Premium free, no bank card.
- The Pod is the main design element: each workspace has its colour, one is open at a time.
- X axis: one job through its stages. Y axis: switching between jobs.
- Ajánlat is purple (`#6D3FD1`).
- Idea to use: a good contractor uses the right tool for each job; OkosSzaki is the tool for paperwork.
- The current testimonials are real.
- AfterSales, digital signature and invoicing are planned, not built: do not advertise them. Users can save an invoice PDF with the project.

## Problems with the current page

- Four messages compete, and the strongest benefit (faster quotes) appears late.
- The product and the Pods are never shown; three of four visuals are an icon on a gradient.
- Plans and limits are wrong (P2). Basic is missing.
- The cookie banner says no third-party tracking, while `src/app/layout.js` loads Google Tag Manager in production when `NEXT_PUBLIC_GTM_ID` is set.
- The page title and description still say "Közösségi Koordináció".
- `T.steps.headline` and `T.steps.subtitle` do not exist in any language, which leaves an empty heading.

## Page structure (prototype)

1. Hero with trial button and an interactive Pod demo
2. Dictate, get the items, check and send
3. Learns from old quotes
4. One Pod per stage, Ajánlat open first
5. Slogan with the van photo
6. Pricing, FAQ, final button. Sticky trial button on mobile

## Owner feedback on the prototype

- The demo does not feel natural: it does not look like a phone, so it does not explain itself. Next version: a real phone frame with the app's bottom bar and a visible swipe hint.
- The headline "Az ajánlat ne az estédet vigye el." is rejected: evening paperwork is not everyone's problem.
- Headline discussion is parked. Latest suggestion, not agreed: "Nem irodai program. A szaki telefonjára készült."

## Known errors in the prototype

- It lists Előszűrés under Alap; it is Premium only.
- It lists learning from old quotes under Prémium only; Basic can upload quotes and generate templates once.
- It says Alap has 5 templates; they are unlimited.
- It quotes 1 500 Ft per extra seat; the app sells S/M/L packages.
- AI limits will change with AI1. Always take plans from `PRICING.md`.
- It shows jobs moving through stages, which the app now does on project cards (`../archive/project-pipeline.md`), not yet deployed.

## Positioning

Innonest serves any business; OkosSzaki serves one person: the contractor on site, with a phone. Do not name Innonest on the page. Details: `docs/architecture/Innonest.md`.

Filter for new features: does it help one person, on a phone, move a job forward?
