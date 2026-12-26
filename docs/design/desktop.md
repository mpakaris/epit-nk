# Desktop design guide (Pods UI, 768 px and up)

Read this before desktop UI work. Hard rules are in `CLAUDE.md`. Mobile: `docs/design/mobile.md`.
Features missing on desktop: listed in `openTask.md`.

Desktop is a separate tree from mobile. A desktop change must leave the 390 px view identical.

## Shell

`src/components/AppShell.jsx` renders `DesktopShell` (or `.m-root` on mobile devices); the landing page gets neither.

```
div.dk-root            bg #EDEBE5, padding 12, gap 12, height 100vh, max-width 1850
  main.dk-mn           flex 1, radius 32, overflow hidden
    div.dk-page.dk-mod-<module>
      header.dk-mh     span.dk-gl (glow), span.dk-kick, h1.dk-h1, right actions
      div.dk-body      scrolls, padding 20 28 24, gap 16
  button.dk-home       back arrow, top left in the title bar, on every page except the dashboard
```

Styles live in `src/styles/desktop.css` (imported by `DesktopShell`), scoped under `.dk-root`.

A page without a `.dk-page` wrapper renders as a white scrolling area.

## Navigation: no sidebar

The dashboard leads everywhere (tiles and the "New document" dialog). Every other page has a back arrow (`BackButton`): one step back, or the dashboard when the page was opened directly. Do not add a second arrow in a page header. The dashboard header shows the logo and name, no greeting.
There are no survey, quote or project lists in the navigation: project cards replace them.

## Dashboard

`dashboard/desktop/DashboardDesktop.jsx` + `components/desktop/dashboard/`, styles in `src/styles/dashboard-desktop.css`.
Three columns, each scrolling on its own: `WorkspacePodColumn` (one pod per workspace, fixed order, the open
one joined to its content), the project cards (`ProjectBoard`, `ProjectCard`), then `DashboardWeek` and `DashboardTiles`.

## Workspace pods on other pages

`src/components/desktop/WorkspacePodStack.jsx` renders one pod per workspace inside `.dk-body`, with the open one holding the content. Used by the website builder.

```jsx
<WorkspacePodStack>
  {openWs => <Content />}
</WorkspacePodStack>
```

- Opening a pod calls `setActiveContext(id)` (`null` = personal). It never navigates.
- `localOnly` keeps the open pod in local state (website builder). `headerExtra` adds content to the open pod's header.
- The stack shows its own dimming and spinner during a switch.

Detail, profile and template pages have no pod stack; their header takes the workspace colour:

```js
const wsStyle = activeCollectiveId
  ? { '--dk-c': podColor(activeCollectiveId).deep, '--dk-deep': podColor(activeCollectiveId).deep }
  : {};
// <div className="dk-page dk-mod-surveys" style={wsStyle}>
```

Note: the pod stack passes `color_slot` to `podColor`, several `wsStyle` blocks pass the UUID, so header and pod colours can differ. In new code pass the collective's `color_slot`.

## Module colours (`.dk-mod-*`)

| Class suffix | Header `--dk-c` |
|---|---|
| dashboard | `#15181E` |
| surveys | `#0A7F72` |
| quotes | `#6D3FD1` |
| projects | `#263248` |
| clients | `#B8456B` (body `#2A0F1A`) |
| profile | `#44413B` (body `#121110`) |
| calendar | `#1E3059` (body `#0A1225`) |
| collectives | `#1E1A4E` |
| subscription | `#B45309` |
| weboldalam | `#1A3A5C` |
| templates | `#7C5C2D` (body `#0A0804`) |

Other bodies (`--dk-deep`) are `#0D0F13`.

## Classes

Check that a `dk-*` class exists in `desktop.css` before using it; a missing one falls back to raw browser styling.

- Buttons: `.dk-btn` with `.dk-btn-w` (white), `.dk-btn-g` (ghost on dark), `.dk-btn-l` (linen), `.dk-btn-dark`
- `.dk-chip`, `.dk-badge`, `.dk-input`, `.dk-card`, `.dk-ic`
- Tables: `.dk-th`, `.dk-tr`, `.dk-sr` (clickable row)
- Text: `.dk-h1`, `.dk-n`, `.dk-kick`, `.dk-m`
- Spinners: `.dk-ws-spinner` (on dark), `.dk-ws-spinner-dark` (on light)
- Inside `.dk-root`, legacy `.form-control`, `.btn` and `.modal-dialog` are restyled, so shared editors need no changes.

Fonts: Bricolage Grotesque (headings), Plus Jakarta Sans (body), loaded globally.

## Adding a screen

1. Create `src/app/[locale]/<route>/desktop/<Name>Desktop.jsx`.
2. In `page.js`, branch with `useMobile()` like the sibling routes.
3. Use the shell structure above with the right `.dk-mod-*` class (add one to `desktop.css` for a new module).
4. Handle `contextSwitching`: use `WorkspacePodStack`, or show a spinner in the body.
5. Add strings to all three message files.

## Gotchas

- **Glow circle.** `.dk-mh > * { position: relative }` must be followed by `.dk-mh > .dk-gl { position: absolute }`. Without it the 340 px circle becomes a flex item and the header grows to about 380 px.
- **Workspace switch.** Use `contextSwitching`, never `dataReady`: `LoadingGate` covers the whole app when `dataReady` is false.
- **Header height** stays under 100 px: kicker, title, actions. No subtitle row.
- **Table cards** need `overflow: hidden` inline on the `.dk-card`, or row highlights bleed past the radius. `.dk-card` does not set it, because dropdowns need overflow.
- **Full-screen diary.** `naplo/layout.js` hides the sidebar with its `SidebarKiller`.

## List and detail conventions

- Show the side panel only when a row is selected; give it a close button. Fixed width (about 400 px), `alignSelf: flex-start`.
- Table columns show only what the panel does not (a good default: name, client, date). No `⋯` menu if clicking the row already opens the panel.
- Lazy-load panel data with a cancellable fetch; derive loading as `selectedId !== loadedForId` (avoids `set-state-in-effect` lint).
- Detail pages: one surface, sections as pods, items first, actions in the header, delete only with a confirm.
- Clients are always personal; the header kicker should say so.

## New pre-check, survey, offer, project

One dialog for all four (`components/desktop/create/`), over the blurred dashboard. From the dashboard it opens in place (`OpenCreate` context, no page change). Links from elsewhere use the `.../uj` routes, which render the dashboard with the dialog open. No open animation on desktop popups. A new field belongs in the type's form file; the shell, workspace chips and tabs stay shared.

