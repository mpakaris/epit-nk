export const GLOBAL_CSS = `
  *, *::before, *::after { box-sizing: border-box; }
  html, body { margin: 0; background: var(--sp-page-bg, #eef0f2); }
  ::placeholder { color: #94a3b8; }
  input:focus, textarea:focus { outline: none; border-color: var(--sp-accent) !important; }

  .sp-page { font-family: var(--sp-bfont, 'Plus Jakarta Sans', sans-serif); color: var(--sp-text, #0f172a); }

  .sp-page { background: transparent; }
  .sp-section { padding: 4rem 1.25rem; margin: 1.25rem 0.75rem; border-radius: 15px; overflow: hidden; }
  @media (min-width: 1280px) { .sp-section { margin-left: 0; margin-right: 0; } }
  .sp-container { max-width: 680px; margin: 0 auto; width: 100%; }
  .sp-container--wide { max-width: 1000px; margin: 0 auto; width: 100%; }

  .sp-eyebrow {
    display: inline-block;
    font-size: clamp(0.7rem, 2vw, 1rem);
    font-weight: 700;
    letter-spacing: 0.02em;
    text-transform: uppercase;
    color: var(--sp-accent, #f97316);
    margin-bottom: 0.4rem;
  }
  .sp-h2 {
    font-family: var(--sp-hfont, 'Plus Jakarta Sans', sans-serif);
    font-size: clamp(1.75rem, 5vw, 2.5rem);
    font-weight: var(--sp-hw, 800);
    letter-spacing: var(--sp-htrac, -0.02em);
    line-height: 1.15;
    color: var(--sp-text, #0f172a);
    margin: 0 0 1rem;
  }
  .sp-h2--light { color: #ffffff; }
  .sp-lead {
    font-size: 1.05rem;
    color: var(--sp-muted, #64748b);
    line-height: 1.8;
    margin: 0;
  }

  /* Services numbered list */
  .sp-service-item {
    display: grid;
    grid-template-columns: 2.5rem 1fr;
    gap: 0 1rem;
    align-items: start;
    padding: 1.25rem 0;
    border-bottom: 1px solid var(--sp-border, #e2e8f0);
  }
  .sp-service-item:last-child { border-bottom: none; }
  .sp-service-num {
    font-size: 0.75rem;
    font-weight: 800;
    color: var(--sp-accent, #f97316);
    letter-spacing: 0.04em;
    padding-top: 0.15rem;
    opacity: 0.7;
  }

  /* Contact form inputs */
  .sp-input {
    width: 100%;
    background: rgba(255,255,255,0.06);
    border: 1px solid rgba(255,255,255,0.12);
    border-radius: 10px;
    color: #f1f5f9;
    padding: 0.75rem 1rem;
    font-size: 0.925rem;
    font-family: inherit;
  }
  .sp-input::placeholder { color: #475569; }

  /* Gallery grid */
  .sp-gallery-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 0.35rem;
  }
  @media (min-width: 640px) { .sp-gallery-grid { grid-template-columns: repeat(5, 1fr); gap: 0.5rem; } }

  /* Hero avatar ring */
  @keyframes ring-pulse {
    0%, 100% { box-shadow: 0 0 0 0 rgba(249,115,22,0.35); }
    50%       { box-shadow: 0 0 0 10px rgba(249,115,22,0); }
  }
  @keyframes bounce-y {
    0%, 100% { transform: translateX(-50%) translateY(0); }
    50%       { transform: translateX(-50%) translateY(7px); }
  }
  @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }

  /* Mobile: about stacks vertically */
  .sp-about-2col { grid-template-columns: 1fr !important; }
  .sp-about-2col img { height: 260px !important; }

  /* Desktop tweaks */
  @media (min-width: 640px) {
    .sp-section { padding: 5.5rem 3rem; margin: 1.5rem 0.75rem; }
    .sp-service-item { grid-template-columns: 3rem 1fr; gap: 0 1.5rem; }
    .sp-about-2col { grid-template-columns: minmax(220px, 300px) 1fr !important; }
    .sp-about-2col img { height: 340px !important; }
    .sp-about-grid { display: grid; grid-template-columns: auto 1fr; gap: 2.5rem; align-items: start; }
    .sp-contact-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 3.5rem; align-items: start; }
    .sp-services-grid { columns: 2; column-gap: 0; }
    .sp-service-item { break-inside: avoid; }
  }
  @media (min-width: 900px) {
    .sp-services-grid { columns: 1; }
    .sp-services-cols { display: grid; grid-template-columns: 1fr 1fr; gap: 0 3rem; }
  }
  .sp-pricing-grid { display: grid; grid-template-columns: 1fr; gap: 0.85rem; }
  @media (min-width: 640px) { .sp-pricing-grid-2 { grid-template-columns: repeat(2, 1fr); } }
  @media (min-width: 640px) { .sp-pricing-grid-3 { grid-template-columns: repeat(3, 1fr); } }
  .sp-testimonials-grid { grid-template-columns: 1fr !important; }
  @media (min-width: 640px) { .sp-testimonials-grid { grid-template-columns: repeat(2, 1fr) !important; } }
  .sp-faq-grid { display: flex; flex-direction: column; gap: 0.5rem; }
  @media (min-width: 640px) { .sp-faq-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 0.75rem; align-items: start; } }
  .sp-certs-grid { display: flex; flex-direction: column; gap: 0.75rem; }
  @media (min-width: 640px) { .sp-certs-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 0.75rem; } }
`;
