export const CSS = `
  /* ── Design tokens ── */
  .lp-root {
    --ink:      #0c0e12;
    --body:     #4b5059;
    --soft:     #3d434c;
    --mute:     #5f6671;
    --graphite: #22262d;
    --gold:     #e0a33a;
    --cream:    #fbf5ea;
    --light:    #fffcf6;
    --page:     #fbf8f3;
    --teal:     #0A7F72;
    --r-card:   28px;
    --r-band:   28px;
  }

  /* ── Base ── */
  .lp-root {
    position: fixed; inset: 0; overflow-y: auto;
    background: var(--page);
    font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
    color: var(--ink); -webkit-font-smoothing: antialiased;
    overflow-x: clip;
  }
  .lp-root *, .lp-root *::before, .lp-root *::after { box-sizing: border-box; }
  .lp-root a { text-decoration: none; }
  .lp-wrap { max-width: 1800px; margin: 0 auto; padding: 0 32px; }

  /* ── Floating navbar ── */
  .lp-nav {
    position: fixed; top: 12px; left: 50%; transform: translateX(-50%);
    width: calc(100% - 24px); max-width: 1800px;
    z-index: 100;
    background: transparent;
    border-radius: 20px;
    transition: background 0.3s ease, box-shadow 0.3s ease;
  }
  .lp-nav.solid {
    -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px);
    background: rgba(255,255,255,0.95);
    box-shadow: 0 0 0 1px rgba(15,18,24,0.06), 0 12px 30px -18px rgba(15,18,24,0.35);
  }
  .lp-nav-in {
    display: flex; align-items: center; justify-content: space-between; gap: 24px;
    height: 76px; padding: 0 28px;
  }
  .lp-logo {
    font-family: 'Bricolage Grotesque', sans-serif;
    font-weight: 700; font-size: 26px; letter-spacing: -0.02em; line-height: 1;
    color: var(--cream); text-decoration: none;
    transition: color 0.25s;
  }
  .lp-nav.solid .lp-logo { color: var(--ink); }
  .lp-logo-dot { color: #6F93FF; }

  .lp-nav-links {
    display: flex; gap: 4px; padding: 5px;
    background: rgba(255,237,214,0.12); border: 1px solid rgba(255,236,208,0.18);
    border-radius: 999px; font-size: 15px; font-weight: 500;
    transition: background 0.25s, border-color 0.25s;
    -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px);
  }
  .lp-nav.solid .lp-nav-links { background: #f1f3f6; border-color: transparent; }
  .lp-nav-link {
    display: flex; align-items: center; height: 38px; padding: 0 18px;
    border-radius: 999px; color: rgba(251,245,234,0.9);
    transition: color 0.15s, background 0.15s; text-decoration: none;
  }
  .lp-nav-link:hover { color: var(--cream); background: rgba(255,237,214,0.16); }
  .lp-nav.solid .lp-nav-link { color: var(--soft); }
  .lp-nav.solid .lp-nav-link:hover { color: var(--ink); background: #fff; }

  .lp-nav-right { display: flex; align-items: center; gap: 20px; }
  .lp-nav-login {
    background: none; border: none; cursor: pointer;
    font-family: inherit; font-size: 15.5px; font-weight: 500;
    color: rgba(251,245,234,0.9); padding: 0;
    transition: color 0.15s;
  }
  .lp-nav-login:hover { color: var(--cream); }
  .lp-nav.solid .lp-nav-login { color: var(--soft); }
  .lp-nav.solid .lp-nav-login:hover { color: var(--ink); }

  /* ── Buttons ── */
  .lp-btn {
    display: inline-flex; align-items: center; justify-content: center;
    gap: 10px; border: none; border-radius: 999px; cursor: pointer;
    font-family: inherit; font-weight: 600; white-space: nowrap;
    text-decoration: none; transition: background 0.15s, transform 0.15s;
    -webkit-tap-highlight-color: transparent;
    height: 58px; padding: 0 30px; font-size: 17px;
    background: var(--ink); color: #fff;
    box-shadow: 0 1px 2px rgba(15,18,24,0.25), 0 12px 26px -12px rgba(15,18,24,0.7);
  }
  .lp-btn:hover { background: var(--graphite); transform: translateY(-1px); }
  .lp-btn:active { transform: scale(0.98); }
  .lp-btn-sm { height: 44px; padding: 0 20px; font-size: 15px; }

  .lp-btn-pill {
    gap: 16px; height: 56px; padding: 0 6px 0 28px; font-size: 18px;
  }
  .lp-btn-pill .lp-arr {
    background: var(--ink); color: #fff; border-radius: 999px;
    flex: none; display: flex; align-items: center; justify-content: center;
    width: 44px; height: 44px;
  }
  .lp-btn-light {
    background: var(--light); color: var(--ink);
    box-shadow: 0 14px 30px -12px rgba(0,0,0,0.55);
  }
  .lp-btn-light:hover { background: #f1f3f6; color: var(--ink); }
  .lp-btn-light .lp-arr { background: var(--ink); }
  .lp-btn-teal {
    background: var(--teal); color: #fff;
    box-shadow: 0 1px 2px rgba(10,127,114,0.2), 0 12px 26px -12px rgba(10,127,114,0.5);
  }
  .lp-btn-teal:hover { background: #09706a; }
  .lp-btn-teal .lp-arr { background: rgba(0,0,0,0.25); }
  .lp-btn-outline {
    background: #fff; color: var(--ink);
    box-shadow: 0 0 0 1.5px var(--ink);
  }
  .lp-btn-outline:hover { background: #f7f7f7; }
  .lp-nav-cta {
    background: var(--light); color: var(--ink);
    box-shadow: none; height: 44px; padding: 0 20px; font-size: 15px;
  }
  .lp-nav-cta:hover { background: #f1f3f6; }
  .lp-nav.solid .lp-nav-cta { background: var(--ink); color: #fff; }

  .lp-lang { display: flex; gap: 2px; padding: 3px; border-radius: 10px; background: rgba(255,255,255,0.1); }
  .lp-nav.solid .lp-lang { background: rgba(0,0,0,0.06); }
  .lp-lang-btn {
    padding: 4px 9px; border-radius: 7px; border: none; cursor: pointer;
    font-family: inherit; font-weight: 800; font-size: 11px;
    text-transform: uppercase; letter-spacing: 0.05em;
    transition: background 0.15s, color 0.15s;
  }

  /* ── Hero ── */
  .lp-hero-card {
    background: #14161a;
    border-radius: var(--r-card);
    max-width: 1800px;
    margin: 12px max(12px, calc(50% - 900px)) 12px;
    position: relative; overflow: hidden;
    min-height: 80vh;
    padding: 96px 24px 72px;
    text-align: center;
    isolation: isolate;
    display: flex; align-items: center; justify-content: center;
  }
  .lp-hero-ov {
    position: absolute; inset: 0; z-index: 1; pointer-events: none;
    background:
      radial-gradient(ellipse 55% 35% at 50% 0%, rgba(224,163,58,0.07) 0%, transparent 55%),
      linear-gradient(to bottom, rgba(12,14,18,0.82) 0%, rgba(12,14,18,0.68) 40%, rgba(12,14,18,0.72) 70%, rgba(12,14,18,0.88) 100%);
  }
  .lp-hero-inner { position: relative; z-index: 2; }

  .lp-hero-proof {
    display: inline-flex; align-items: center; gap: 12px;
    background: rgba(12,14,18,0.38); border-radius: 999px;
    padding: 8px 18px; margin-bottom: 24px;
    color: var(--cream); font-size: 15px;
    box-shadow: inset 0 0 0 1px rgba(251,245,234,0.14);
    -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px);
  }
  .lp-hp-q { font-style: italic; font-weight: 400; letter-spacing: 0.005em; }
  .lp-hp-sep { background: rgba(251,245,234,0.35); width: 1px; height: 16px; }
  .lp-hp-who { font-weight: 600; }

  .lp-hero-h {
    font-family: 'Bricolage Grotesque', sans-serif;
    font-weight: 800; font-size: clamp(48px,5.7vw,84px);
    letter-spacing: -0.025em; line-height: 0.97;
    color: var(--cream); text-shadow: 0 2px 30px rgba(12,14,18,0.45);
    margin: 0 0 20px;
  }
  .lp-strike-wrap {
    display: block; font-size: 0.7em; line-height: 1.0; margin-bottom: 0.08em;
  }

  @keyframes lp-draw-line {
    from { background-size: 0% max(2px,.065em); }
    to   { background-size: 100% max(2px,.065em); }
  }
  @keyframes lp-grey-out {
    from { opacity: 1; }
    to   { opacity: 0.4; }
  }
  .lp-strike {
    background: linear-gradient(var(--gold), var(--gold)) no-repeat 0 55% / 0 max(2px,.065em);
    -webkit-box-decoration-break: clone; box-decoration-break: clone;
    padding: 0 0.06em; text-decoration: none;
    animation: lp-draw-line 0.65s cubic-bezier(.65,0,.25,1) 0.45s forwards,
               lp-grey-out 0.5s 1.1s forwards;
  }

  .lp-hero-sub {
    color: rgba(251,245,234,0.92);
    font-size: clamp(16px,1.6vw,18px); line-height: 1.55;
    max-width: 480px; margin: 0 auto 32px;
    text-shadow: 0 1px 16px rgba(12,14,18,0.5);
    white-space: pre-line;
  }
  .lp-hero-trust {
    list-style: none; padding: 0; margin: 20px 0 0;
    display: flex; flex-wrap: wrap; justify-content: center; gap: 0;
    color: var(--cream); font-size: 14px; font-weight: 500; line-height: 1.5;
  }
  .lp-hero-trust li { white-space: nowrap; }
  .lp-ht-dot { color: var(--gold); vertical-align: -0.12em; margin: 0 10px; font-size: 1.5em; font-weight: 900; line-height: 0; }

  /* ── Sections ── */
  .lp-sec { padding: 104px 0 0; }
  .lp-sec-last { padding: 104px 0 80px; }
  .lp-sec-head { text-align: center; }
  .lp-h2 {
    font-family: 'Bricolage Grotesque', sans-serif;
    font-weight: 700; font-size: clamp(35px,4vw,52px);
    letter-spacing: -0.02em; line-height: 0.97; margin: 0;
  }
  .lp-lead { color: var(--body); font-size: 17px; line-height: 1.55; margin: 0; }

  /* ── Steps / Alt rows ── */
  .lp-alt { display: flex; flex-direction: column; gap: 0; }
  .lp-alt-row {
    display: grid; grid-template-columns: minmax(0,1fr) minmax(0,2fr);
    align-items: center; gap: 72px;
    padding: 80px 0;
    border-top: 1px solid rgba(12,14,18,0.08);
  }
  .lp-alt-row:first-child { border-top: none; padding-top: 0; }
  .lp-alt-flip { grid-template-columns: minmax(0,2fr) minmax(0,1fr); }
  .lp-alt-flip .lp-alt-media { order: 2; }
  .lp-alt-media {
    aspect-ratio: 1; border-radius: 16px; position: relative; overflow: hidden;
    display: flex; align-items: center; justify-content: center;
  }
  .lp-alt-text {
    display: flex; flex-direction: column; align-items: flex-start;
  }
  .lp-alt-pain {
    font-style: italic; color: var(--mute); font-size: 15px;
    line-height: 1.55; margin: 0 0 18px;
  }
  .lp-alt-pill {
    display: inline-flex; align-items: center;
    background: var(--graphite); color: #fff;
    border-radius: 999px; height: 32px; padding: 0 14px;
    font-size: 15px; font-weight: 700;
    margin-bottom: 22px;
  }
  .lp-alt-h3 {
    font-family: 'Bricolage Grotesque', sans-serif;
    font-weight: 700; font-size: clamp(32px,3.5vw,48px);
    letter-spacing: -0.02em; line-height: 1.0;
    color: var(--ink); margin: 0 0 14px;
  }
  .lp-alt-p { color: var(--body); font-size: 18px; line-height: 1.6; margin: 0; }

  .lp-step-icon-wrap {
    width: 80px; height: 80px; border-radius: 24px;
    display: flex; align-items: center; justify-content: center;
    background: rgba(255,255,255,0.65);
    box-shadow: 0 4px 24px rgba(0,0,0,0.1);
  }

  /* ── Pricing ── */
  .lp-pricing-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%,300px),1fr));
    gap: 20px; max-width: 1040px; margin: 0 auto;
  }
  .lp-price-card {
    background: #fff; border-radius: 24px; padding: 32px;
    border: 1px solid #e3e6ea;
    box-shadow: 0 2px 12px rgba(12,14,18,0.04);
    display: flex; flex-direction: column; gap: 24px;
  }
  .lp-price-card.featured { background: #f7f5f0; }
  .lp-price-items { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 10px; }
  .lp-price-item { display: flex; align-items: flex-start; gap: 8px; font-size: 14px; color: var(--body); font-weight: 500; }

  /* ── FAQ ── */
  .lp-faq-list { display: flex; flex-direction: column; gap: 8px; }
  .lp-faq-item {
    background: #fff; border-radius: 16px;
    border: 1px solid #e3e6ea; overflow: hidden;
    transition: border-color 0.2s;
  }
  .lp-faq-item.open { border-color: rgba(10,127,114,0.4); }
  .lp-faq-trigger {
    width: 100%; padding: 20px 24px; text-align: left;
    display: flex; justify-content: space-between; align-items: center; gap: 16px;
    background: none; border: none; cursor: pointer;
    font-family: inherit; font-weight: 700; font-size: 15px; color: var(--ink);
    transition: background 0.1s; -webkit-tap-highlight-color: transparent;
  }
  .lp-faq-chevron { flex-shrink: 0; color: var(--mute); transition: transform 0.28s cubic-bezier(0.25,1,0.5,1); }
  .lp-faq-chevron.open { transform: rotate(180deg); }
  .lp-faq-body { display: grid; grid-template-rows: 0fr; transition: grid-template-rows 0.28s cubic-bezier(0.25,1,0.5,1); }
  .lp-faq-body.open { grid-template-rows: 1fr; }
  .lp-faq-body-inner { overflow: hidden; }
  .lp-faq-body-content { padding: 16px 24px 20px; font-size: 15px; color: var(--body); line-height: 1.65; border-top: 1px solid #eceef1; }

  /* ── CTA band ── */
  .lp-cta-band {
    background: var(--ink);
    border-radius: var(--r-band);
    max-width: 1800px;
    margin: 0 max(12px, calc(50% - 900px)) 0;
    padding: 96px 24px 104px; text-align: center;
  }
  .lp-cta-h {
    font-family: 'Bricolage Grotesque', sans-serif;
    font-weight: 800; font-size: clamp(36px,5vw,72px);
    letter-spacing: -0.025em; line-height: 0.97;
    color: var(--cream); margin: 0 0 20px;
  }

  /* ── Footer ── */
  .lp-footer {
    background: #090b0d; padding: 24px 32px;
    display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px;
    margin-top: 2px;
  }

  /* ── Mobile bottom sheet ── */
  .lp-overlay {
    position: fixed; inset: 0; background: rgba(0,0,0,0.5); z-index: 10000;
    backdrop-filter: blur(2px); -webkit-backdrop-filter: blur(2px);
  }
  .lp-sheet {
    position: fixed; bottom: 0; left: 0; right: 0; z-index: 10001;
    background: #fff; border-radius: 20px 20px 0 0;
    box-shadow: 0 -4px 48px rgba(0,0,0,0.2);
    animation: lp-sheet-up 0.32s cubic-bezier(0.32,1.1,0.6,1);
    padding-bottom: env(safe-area-inset-bottom);
    font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
    touch-action: none;
  }
  @keyframes lp-sheet-up { from { transform: translateY(100%); } to { transform: translateY(0); } }
  .lp-sheet-handle {
    width: 36px; height: 4px; border-radius: 2px; background: #d1d5db;
    margin: 12px auto 4px;
  }

  /* ── Responsive ── */
  @media(min-width:768px){ .lp-show-mobile { display: none !important; } }
  @media(max-width:767px){ .lp-hide-mobile { display: none !important; } }

  @media(max-width:767px){
    .lp-wrap { padding: 0 20px; }
    .lp-hero-card { margin: 12px; border-radius: 20px; padding: 88px 20px 56px; }
    .lp-alt-row { grid-template-columns: 1fr; gap: 28px; padding: 48px 0; }
    .lp-alt-row:first-child { padding-top: 0; }
    .lp-alt-flip .lp-alt-media { order: unset; }
    .lp-alt-media { aspect-ratio: 4/3; max-height: 240px; }
    .lp-alt-text { max-width: 100%; }
    .lp-cta-band { margin: 0 12px; border-radius: 20px; padding: 72px 20px 80px; }
    .lp-sec { padding: 72px 0 0; }
    .lp-nav-in { height: 64px; padding: 0 20px; }
    .lp-hero-h { font-size: clamp(40px,10vw,60px); }
    .lp-alt-h3 { font-size: clamp(28px,6vw,36px); }
  }

  @media(prefers-reduced-motion:reduce){
    .lp-strike { animation: none !important; background-size: 100% max(2px,.065em) !important; opacity: 0.5 !important; }
    .lp-btn { transition: background 0.15s !important; transform: none !important; }
    .lp-faq-body { transition: none !important; }
    .lp-sheet { animation: none !important; }
  }
`;
