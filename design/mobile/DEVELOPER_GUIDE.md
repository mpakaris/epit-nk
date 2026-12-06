# Mobile Developer Guide — OkosSzaki Pods UI

Companion to `DESIGN_SPEC.md` (what/why) and `README.md` (design files). This document covers **how to implement correctly**: the rules, the patterns, and the bugs we already fixed so you don't reintroduce them.

---

## 1. Mobile-First

The app is used by contractors on-site — one hand, gloves, sun glare, interrupted. Mobile is not a "responsive shrink" of the desktop; it is a **separate UI tree** with its own components, layouts and navigation model.

### How the split works

```
src/app/[locale]/layout.jsx
  → isMobile (from detectMobile() on the server)
      true  → <div class="m-root"> … {children} … </div>   ← mobile tree
      false → <DesktopShell> … {children} … </DesktopShell> ← desktop tree
```

Each page's `page.js` mirrors this split at the route level:

```js
// src/app/[locale]/felmeres/page.js
const isMobile = useMobile();
if (isMobile) return <SurveyListMobile />;
return <SurveyListDesktop />;
```

**Rules:**
- Never edit a component that belongs to the other tree.
- Never add or remove a `useMobile()` branch — wrap at the page level instead.
- `useMobile()` from `@/hooks/useMobile` — never `window.innerWidth`, never hardcode `768`.
- Mobile components live in `src/components/mobile/` and `src/app/[locale]/<route>/mobile/`.
- Desktop components live in `src/components/desktop/` and `src/app/[locale]/<route>/desktop/`.
- Only shared: `src/lib/*`, `AppContext`, API routes, `messages/*.json`.

---

## 2. Viewport & PWA Setup

This is the most common source of broken layouts. Three things must all be in place.

### 2a. The `--100vh` CSS variable

**Problem:** `100vh` on iOS Safari equals the viewport height with the address bar *hidden*. When the bar is visible, content is clipped. `dvh`/`svh` behave differently between browser and PWA. The solution is a JS-derived `--100vh` that always equals `window.innerHeight`.

**What we have:** `src/components/mobile/ViewportHeight.jsx` — mounted once inside `.m-root` by `layout.jsx`. It sets `--100vh` on `:root` and updates it on both `window.resize` and `window.visualViewport.resize` (iOS Safari fires the latter when the address bar shows/hides; `window.resize` alone is not enough).

```jsx
// layout.jsx (mobile branch)
<div className="m-root" style={{ minHeight: 'var(--100vh, 100dvh)', background: 'var(--m-canvas)' }}>
  <ViewportHeight />
  {children}
</div>
```

**Every mobile page root div must use:**
```jsx
style={{ minHeight: 'var(--100vh, 100dvh)', background: 'var(--m-canvas)' }}
```

The fallback `100dvh` is used during SSR and before hydration; `--100vh` takes over immediately after.

### 2b. Body background on mobile

**Problem:** iOS shows the `body` background during rubber-band overscroll and in the safe-area inset zones (behind the home indicator). The global body has `background: #f8fafc` (near-white), which looks like a white bar bleeding through at the bottom.

**Fix in `globals.css`:**
```css
@media (max-width: 767px) {
  html, body { background: #EDEBE5; } /* matches --m-canvas */
}
```

This means even if a page's fixed scrim doesn't cover an edge case, the body background is always the correct canvas colour.

### 2c. PWA meta tags

These must be in `src/app/layout.js`. Without `apple-mobile-web-app-capable`, iOS doesn't launch in proper standalone mode and the status bar behaves inconsistently.

```html
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="mobile-web-app-capable" content="yes" />
<meta name="apple-mobile-web-app-capable" content="yes" />
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
<meta name="apple-mobile-web-app-title" content="okosszaki." />
<meta name="theme-color" content="#EDEBE5" />
```

`viewport-fit=cover` + `black-translucent` = the app renders edge-to-edge, behind the status bar. All content placement must use `env(safe-area-inset-top/bottom)` accordingly (see §3).

### 2d. Safe area insets

The safe area insets define the zones that iOS UI chrome occupies. Never use hardcoded px offsets for the top or bottom of the screen.

| Zone | CSS |
|---|---|
| Top (status bar) | `env(safe-area-inset-top)` ≈ 44–59 px |
| Bottom (home indicator) | `env(safe-area-inset-bottom)` ≈ 21–34 px |

**Page content top padding (all mobile list/module pages):**
```jsx
padding: 'calc(env(safe-area-inset-top) + 66px) 16px 170px'
//                 ↑ safe area          ↑ header  ↑ dock clearance
```

**Wrong:**
```jsx
padding: '108px 16px 170px' // hardcoded — wrong on all devices except one
```

**Dock bottom position:**
```jsx
bottom: `calc(8px + env(safe-area-inset-bottom))`
```

---

## 3. Layout Structure

### Canvas

The mobile canvas colour is `#EDEBE5` — a warm linen. It is the page background, the gap between cards, and the background that shows through rounded corners. It is defined as a CSS variable on `.m-root`:

```css
.m-root { --m-canvas: #EDEBE5; }
```

Always reference it as `var(--m-canvas)`, never hardcode the hex.

### Standard page shell

```jsx
// Every mobile page follows this pattern:
<div className="pod-screen" style={{
  position: 'relative',
  minHeight: 'var(--100vh, 100dvh)',
  background: 'var(--m-canvas)',
  overflowX: 'hidden',
}}>
  <PageHeader onNotifications={...} onMenu={...} notifCount={...} />

  {/* Scrollable body — top padding clears the fixed header + safe area */}
  <div style={{ padding: 'calc(env(safe-area-inset-top) + 66px) 16px 170px', display: 'flex', flexDirection: 'column', gap: 10 }}>
    {/* ... page content ... */}
  </div>

  {/* Bottom scrim — softens the scroll edge above the dock */}
  <div aria-hidden="true" style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 10, height: 130, background: 'linear-gradient(to top, var(--m-canvas) 55%, rgba(237,235,229,0))', pointerEvents: 'none' }} />

  <Dock ... />

  {/* Sheets rendered here, outside the scroll container */}
  {sheet === 'menu' && <MenuSheet ... />}
  {sheet === 'notifications' && <NotifSheet ... />}
</div>
```

### Cards

White cards on the dark pod body use this shadow — it creates physical depth and lifts the card off the surface:

```js
const CARD_SH = 'inset 0 1px 0 #fff, 0 16px 26px -14px rgba(0,0,0,.70), 0 3px 6px -2px rgba(0,0,0,.30)';
```

Cards on the canvas background (light surface) use a lighter shadow:
```js
'0 1px 0 rgba(14,17,22,.05), 0 12px 22px -18px rgba(14,17,22,.35)'
```

---

## 4. Pods

The core concept of the mobile UI. A **pod** is a workspace (Személyes + each collective) rendered as a stacked, colour-coded block. Opening a pod makes it the active context.

### Two components

| Component | Used on | What it does |
|---|---|---|
| `PodStack` (`src/components/mobile/pods/PodStack.jsx`) | Dashboard only | Full stacked accordion with home/category/list navigation inside each pod body |
| `PodList` (`src/components/mobile/pods/PodList.jsx`) | Module list pages (Surveys, Offers, Projects, Collectives) | Simpler accordion — one pod per workspace, caller supplies the body content via `renderBody` |

### PodStack — dashboard

The dashboard pod stack has three navigation levels inside each pod body:

- **Home** — category tiles (Felmérések / Ajánlatok / Projektek) + recent 3 docs
- **Category** — recent 3 docs of that type + "Show all" button
- **List** — all docs of that type

**Colour rule for category tiles:** tiles use **white card** backgrounds with a **workspace-tinted icon chip** — not the document type colour. The document type is communicated only by the icon shape.

```jsx
// CORRECT — white card, workspace chip
<button style={{ background: '#FFFFFF', boxShadow: CARD_SH, ... }}>
  <span style={{ background: `${bg}22`, color: bg }}>   {/* workspace tint */}
    {docIcon(type)}
  </span>
  <span style={{ color: 'var(--m-ink-2)' }}>{label}</span>
  <span style={{ fontFamily: 'Bricolage Grotesque', fontSize: 22 }}>{count}</span>
</button>

// WRONG — solid document-type colour background
<button style={{ background: '#0A7F72' /* teal */, color: '#fff' }}>
```

**Stack height:** `PodStack` calculates a viewport-relative height with `useStackHeight()`:

```js
Math.max(400, Math.min(720, window.innerHeight - 180))
// iPhone SE: 487px   iPhone 12: 617px   iPhone 15 PM: 720px (capped)
```

Never use a hardcoded pixel height for the stack. The reference design was drawn at 390×844 (iPhone 12); other devices need a proportionate value.

### PodList — module pages

Pass a `renderBody` function; `PodList` handles the accordion, pod strip, member avatars and loading state:

```jsx
<PodList
  workspaces={collectivePods}
  activeId={activeId}
  onActivate={id => setActiveId(prev => prev === id ? null : id)}
  moduleLabel={t('pageTitle')}
  onBack={() => router.back()}
  renderBody={(ws, colors) => (
    <MyModuleContent workspace={ws} colors={colors} />
  )}
/>
```

**Auto-open the first pod** on page load (standard pattern for all module pages):

```jsx
const autoOpenedRef = useRef(false);
useEffect(() => {
  if (!autoOpenedRef.current && workspaces.length > 0) {
    autoOpenedRef.current = true;
    setActiveId(workspaces[0].id);
  }
}, [workspaces]);
```

### Colour channels — never mix

| Channel | Tokens | Used on |
|---|---|---|
| **Workspace identity** | `--m-ws-*`, `podColor(id)`, `PERSONAL_COLOR` | Pod strip bg, dock `+` button, workspace chip on a document |
| **Document type** | `--m-survey`, `--m-offer`, `--m-project` | Document screen header, deep body, accents |

The workspace colour **never** appears on a document header; the document type colour **never** appears on the pod strip.

---

## 5. Bottom Sheets

The only overlay primitive for mobile. Never create a new `position:fixed` element for forms, menus, or confirmations — use `Sheet`.

**Component:** `src/components/mobile/Sheet.jsx`

### Usage

```jsx
import Sheet from '@/components/mobile/Sheet';

// Controlled (parent owns open/close state)
<Sheet isOpen={sheetOpen} onClose={() => setSheetOpen(false)}>
  {/* content */}
</Sheet>

// With title + sticky footer (most common for forms)
<Sheet
  isOpen={open}
  onClose={onClose}
  title="Meghívó küldése"
  footer={
    <>
      <button onClick={handleSubmit} style={{ height: 60, borderRadius: 30, ... }}>Küldés</button>
      <button onClick={onClose} style={{ height: 60, borderRadius: 30, background: '#EFEDE6', ... }}>Mégse</button>
    </>
  }
>
  {/* scrollable content between title and footer */}
</Sheet>
```

### Props

| Prop | Default | Purpose |
|---|---|---|
| `isOpen` | `true` | Control visibility from parent. Omit for always-mounted sheets. |
| `onClose` | — | Called on backdrop tap and the × button (when `title` is set) |
| `title` | — | Renders a sticky Bricolage Grotesque heading + × button at the top |
| `footer` | — | Renders a sticky action area at the bottom — primary/cancel buttons go here, never inline |
| `maxHeight` | `'92svh'` | CSS max-height for the panel |
| `height` | — | Fixed height (overrides content-driven sizing) |
| `gap` | `12` | Gap between children in the scroll area |
| `variant` | `'default'` | `'flex'` for children that own their own layout (no padding, no handle) |

### Stacking

Sheets that open other Sheets get a higher z-index automatically via `SheetDepthContext`. When you need a Sheet to always be on top (e.g., upgrade prompt), pass `zIndex={300}`.

### Visual keyboard shrink

`Sheet` listens to `window.visualViewport.resize` and writes `--vvh` on `:root`. All `maxHeight` values use `min(${maxHeight}, var(--vvh, ${maxHeight}))` so the sheet shrinks when the keyboard appears. This is automatic — no extra code needed.

### Rules

- **Footer buttons are always 60 px tall, border-radius 30 px.** Primary button: `background: 'var(--m-ink)'`, white text. Secondary/cancel: `background: '#EFEDE6'`, ink text.
- Never put primary action buttons inside the scroll area. They must be in `footer` so they're always reachable above the keyboard.
- Grab handle pill is rendered automatically; don't add one manually.
- Sheet background is `#F5F5F5` (`var(--m-sheet)`). Do not override.

---

## 6. PageHeader

The floating header present on every mobile screen. It has two states that transition on scroll:

| State | Position | Behaviour |
|---|---|---|
| **Full** | `position: absolute` | Scrolls away with content; shows wordmark + action buttons on canvas bg |
| **Compact** | `position: fixed` | Slides in from top after 48 px of scroll; dark frosted glass (`rgba(14,17,22,0.88)`) |

**Always wire all three handlers:**
```jsx
<PageHeader
  onNotifications={() => setSheet('notifications')}
  onMenu={() => setSheet('menu')}
  notifCount={notifUnread}
/>
```

Leaving `onMenu={() => {}}` or `onNotifications={() => {}}` means those buttons silently ignore taps — a known bug pattern. If a page doesn't have a notification concept, still open the MenuSheet on `onMenu`.

**Required sheets to render alongside:**
```jsx
{sheet === 'menu' && (
  <MenuSheet
    profile={currentUser}
    subscriptionLabel={...}
    onLogout={() => { setSheet(null); router.push('/auth/logout'); }}
    onClose={() => setSheet(null)}
  />
)}
{sheet === 'notifications' && (
  <NotifSheet
    notifications={notifList}
    onMarkRead={...}
    onMarkAllRead={...}
    onClose={() => setSheet(null)}
  />
)}
```

---

## 7. Dock

The floating bottom navigation bar. **One instance per page, always at the same z-index (20).**

```jsx
<Dock
  onCreatePress={() => setSheet('create')}
  activePodColor={activeColors}   // podColor(activeId) or PERSONAL_COLOR
  activePodName={activePod?.name}
  activeTab="surveys"             // 'home' | 'surveys' | 'quotes' | 'projects' | 'none'
/>
```

The `+` button colour tracks the active workspace: `plusBg / plusFg` from the workspace's colour object. Its border (`6px solid var(--m-canvas)`) creates the "floating above the dock" effect — this only looks correct because the body background matches the canvas colour (§2b).

The dock auto-hides on scroll down (> 10 px) and reappears on scroll up. This is handled internally.

---

## 8. Typography

| Role | Font | Size | Weight |
|---|---|---|---|
| Headings, h1, big numbers | Bricolage Grotesque | 26–32 px | 700 |
| Section h2 / pod name | Bricolage Grotesque | 20–22 px | 700 |
| Body, labels | Plus Jakarta Sans | 13–16 px | 500–700 |
| Kicker / uppercase label | Plus Jakarta Sans | 11–13 px | 700–800, `letter-spacing: 0.06–0.08em` |
| Muted meta / secondary | Plus Jakarta Sans | 12–13 px | 600, `color: var(--m-ink-2)` |

Both fonts are loaded globally in `src/app/layout.js`. Do not add `@import` or additional `<link>` tags.

---

## 9. Touch targets

| Element | Minimum size |
|---|---|
| Any tappable element | 44 × 44 px |
| Row buttons, card buttons | 60–72 px tall |
| Primary CTA (dock `+`, form submit) | 60–72 px tall, full width or 72 px circle |
| Icon-only buttons in toolbars | 44 × 44 px |

Use `var(--m-tap)` (48 px) and `var(--m-cta)` (60 px) where possible.

---

## 10. Common mistakes — check before every PR

| Mistake | Correct pattern |
|---|---|
| `padding: '108px ...'` for page top | `calc(env(safe-area-inset-top) + 66px)` |
| `position: fixed` overlay outside `Sheet` | Use `Sheet` from `src/components/mobile/Sheet.jsx` |
| `onMenu={() => {}}` in PageHeader | Wire to a `MenuSheet` |
| Hardcoded `STACK_H = 720` | Use `useStackHeight()` hook in PodStack |
| Category tiles with solid doc-type colour bg | White card + workspace-tinted chip |
| `window.innerWidth` for breakpoint check | `useMobile()` from `@/hooks/useMobile` |
| Hardcoded colour hex in JSX `style` | CSS variable (`var(--m-canvas)`, `var(--m-ink)`, etc.) |
| Hard `.delete()` on user content | Soft-delete: `.update({ deleted_at: new Date().toISOString() })` |
| Missing `navPrefix` on `<Link>` / `router.push()` | `const p = path => isDemoMode ? '/demo' + path : path` |
| Skipping `.is('deleted_at', null)` on list queries | Always filter deleted records |
| Body background wrong colour on mobile | `globals.css`: `@media (max-width: 767px) { html, body { background: #EDEBE5; } }` |
| Missing PWA meta tags | See §2c — all five meta tags must be in `layout.js` |
