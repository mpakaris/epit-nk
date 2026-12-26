# Mobile design guide (Pods UI, below 768 px)

Read this before mobile UI work. Hard rules are in `CLAUDE.md`. Desktop: `docs/design/desktop.md`.

Users are contractors on site: one hand, gloves, sun glare, interrupted. Mobile is a separate UI tree with its own components and navigation, not a shrunk desktop.

## How the split works

Two separate checks exist:

| What it picks | Where | Method |
|---|---|---|
| Shell (`.m-root` or `DesktopShell`) | `src/app/[locale]/layout.jsx` -> `src/components/AppShell.jsx` | `detectMobile()` (`src/lib/detectMobile.js`): `viewport` cookie (`mobile`/`desktop` override), then client hint, then user agent |
| Page component | most `page.js` files | `useMobile()` (`src/hooks/useMobile.js`), viewport width |

They can disagree (an iPad or a narrow desktop window). `dashboard/page.js` uses `detectMobile()`.

- Mobile code: `src/components/mobile/`, `src/components/mobile/pods/`, `src/app/[locale]/<route>/mobile/`.
- Shared with desktop: `src/lib/*`, `AppContext`, API routes, `messages/*.json`.

## Viewport and PWA

- **The page (window) is the only scroller.** Screens grow with their content. Do not give a screen a fixed height or its own `overflow`; only sheets and dialogs scroll inside.
  - `.m-screen-1`: light page.
  - `.m-screen-2` with an inner `.m-scroll` (or both classes on one element): dark detail pages.
- Pinned bars use `position: fixed` or `sticky`. Use `overflow-x: clip`, never `hidden`, above a sticky element.
- React to scrolling with `useScrolledPast(px)`, and reset to the top between form steps with `useScrollTopOnChange(step)` (`@/hooks/useDocumentScroll`).
- For full-height minimums use `100dvh`, never `100vh`.
- `MobileDocument.jsx` puts `m-doc` on `<html>`; `globals.css` paints the background behind the app, so iOS overscroll shows no white bar.
- PWA meta tags and `viewport-fit=cover` are in `src/app/layout.js`. Keep them. The status bar overlays the app, so:
  - Page top padding: `calc(env(safe-area-inset-top) + 66px)`
  - Bottom padding under the dock: about `170px`
  - Anything fixed at the bottom: add `env(safe-area-inset-bottom)`

## Page shell (list pages)

```jsx
<div className="pod-screen m-screen-1">
  <PageHeader onNotifications={...} onMenu={...} notifCount={n} />
  <div style={{ padding: 'calc(env(safe-area-inset-top) + 66px) 16px 170px', display: 'flex', flexDirection: 'column', gap: 10 }}>
    ...
  </div>
  <Dock ... />
  {/* sheets go here, outside the content */}
</div>
```

Copy a current page such as `ugyfelek/mobile/ClientsListMobile.jsx`, including its loading and offline (`useOnline`) states.

## Components

**PageHeader** (`pods/PageHeader.jsx`): wire `onMenu` and `onNotifications` to `MenuSheet` and `NotifSheet` (`pods/Sheets.jsx`). An empty handler leaves a dead button. It switches to a compact fixed bar from the `compact` prop; without the prop it listens to `window.scrollY`, which does not move inside `.m-root`, so pass `compact` from your scroll container (see `DashboardMobile.jsx`).

**Dock** (`pods/Dock.jsx`): only the floating "+" button, bottom right, one per page. Props `onCreatePress`, `activePodColor`, `activePodName`. There is no bottom navigation bar: the header logo leads home, where the tiles are.

**PodStack** (dashboard) and **PodList** (list pages): one pod per workspace. `PodList` takes `workspaces`, `activeId`, `onActivate`, `moduleLabel`, `onBack`, `renderBody(ws, colors)`, `showHeader`. Switching calls `setActiveContext(id === 'personal' ? null : id)`. `PodStack` keeps a fixed order, Personal first; the open pod grows with its content up to one screen (`100dvh`), then scrolls inside. Closed pods are headers only and nothing sticks on page scroll.

## Sheets and overlays

Never create a new `position: fixed` overlay.

- `Sheet` (`components/mobile/Sheet.jsx`): the mobile primitive for forms, menus and pickers. Props `isOpen`, `onClose`, `title`, `footer`, `maxHeight` (`92svh`), `height`, `zIndex`, `gap`, `variant` (`'flex'` when children own the layout).
- `BottomSheet`: context menu (open, duplicate, rename, transfer, delete) built on `Sheet`.
- `AlertModal` / `ConfirmModal` (`components/Modal.jsx`): result messages and destructive confirms.

Sheet rules:
- Primary and cancel buttons go in `footer`, so they stay reachable above the keyboard, never in the scrolling content. A footer that appears later is passed as `false` until then, not `undefined`, so the sheet does not replay its slide-in. 60 px tall, radius 30; primary `var(--m-ink)` with white text, cancel `#EFEDE6`.
- Nested sheets stack automatically. The grab handle and, with `title`, the close button are built in.
- Keyboard shrink (`--vvh`) and scroll lock are built in.

## Colour: two channels, never mixed

| Channel | Source | Used on |
|---|---|---|
| Workspace identity | `podColor(colorSlot ?? id)`, `PERSONAL_COLOR` (`src/lib/podColor.js`; pass the collective's `color_slot` when you have it) | pod strip, dock `+`, workspace chip |
| Document type | `--m-survey`, `--m-offer`, `--m-project` (each with `-deep`, `-tint`, `-ink`) | document header, deep body, accents |

Category tiles on pods are white cards with a workspace-tinted icon chip, not solid document-type colour.

Tokens are defined on `.m-root` in `src/app/globals.css` (colours, `--m-r-card/btn/header/sheet`). `--m-canvas` is `#EDEBE5`, `--m-sheet` `#F5F5F5`, `--m-ink` `#0E1116`. Use the variables, not hex.

Card shadow on dark pod bodies:
`inset 0 1px 0 #fff, 0 16px 26px -14px rgba(0,0,0,.70), 0 3px 6px -2px rgba(0,0,0,.30)`
On the light canvas:
`0 1px 0 rgba(14,17,22,.05), 0 12px 22px -18px rgba(14,17,22,.35)`

## Type and touch

- Headings and big numbers: Bricolage Grotesque 700. Body: Plus Jakarta Sans. Both are loaded in `src/app/layout.js`; add no font links.
- Inputs are at least 16 px (enforced in `.m-root`) so iOS does not zoom on focus.
- Touch targets at least 44 x 44 px; rows 60-72 px; primary CTA 60 px or more.
- No gesture-only actions. Never signal state by colour alone. Text contrast at least 4.5:1.

## UX principles

- A quote or project derived from another document inherits its workspace and rooms; do not ask again.
- One primary action per screen.
