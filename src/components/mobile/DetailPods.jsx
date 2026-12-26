'use client';

import { CARD_SHADOW } from '@/lib/mobileShadow';

// ─── InfoPod ──────────────────────────────────────────────────────────────────
export function InfoPod({ isOpen, onToggle, title, headerRight, action, children }) {
  return (
    <div style={{ boxSizing: 'border-box', borderRadius: 26, background: '#fff', boxShadow: CARD_SHADOW, overflow: 'hidden', color: 'var(--m-ink)' }}>
      <div style={{ width: '100%', minHeight: 64, boxSizing: 'border-box', paddingRight: action ? 16 : 0, display: 'flex', alignItems: 'center' }}>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={isOpen}
          style={{ flex: 1, minWidth: 0, border: 0, background: 'transparent', textAlign: 'left', display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', minHeight: 64, boxSizing: 'border-box', padding: action ? '12px 10px 12px 16px' : '12px 16px' }}
        >
          <span style={{ fontSize: 13, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#5A5F68', flexShrink: 0 }}>{title}</span>
          <span style={{ flex: 1, minWidth: 0, display: 'flex', justifyContent: 'flex-end' }}>{headerRight}</span>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#5A5F68" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" style={{ flexShrink: 0, transition: 'transform .2s', transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}>
            <path d="M6 9l6 6 6-6"/>
          </svg>
        </button>
        {action}
      </div>
      <div className={`pod-anim${isOpen ? ' open' : ''}`}>
        <div>
          <div style={{ borderTop: '1px solid #EDEBE5', padding: '12px 16px 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── SectionPod ───────────────────────────────────────────────────────────────
export function SectionPod({ isOpen, onToggle, title, summary, background = 'rgba(255,255,255,0.09)', children }) {
  return (
    <div style={{ borderRadius: 26, background, overflow: 'hidden' }}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        style={{ width: '100%', minHeight: 56, boxSizing: 'border-box', padding: '12px 16px', border: 0, background: 'transparent', display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', textAlign: 'left' }}
      >
        <span style={{ fontSize: 13, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.5)', flex: 1 }}>
          {title}
        </span>
        {!isOpen && summary && (
          <span style={{ fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,0.55)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 160 }}>
            {summary}
          </span>
        )}
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" style={{ flexShrink: 0, transition: 'transform .2s', transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}>
          <path d="M6 9l6 6 6-6"/>
        </svg>
      </button>
      <div className={`pod-anim${isOpen ? ' open' : ''}`}>
        <div>
          <div style={{ padding: '0 10px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

export function SheetRowInline({ icon: iconKey, label, onClick, danger, success }) {
  const ICONS = {
    transfer: 'M7 17L17 7M9 7h8v8',
    revoke: 'M9 14L4 9l5-5M4 9h11a5 5 0 010 10h-3',
    pdf: 'M7 3h7l4 4v14H7zM14 3v5h4M10 13h5M10 17h5',
    send: 'M4 12l16-8-6 16-3-6z',
    check: 'M5 12l5 5 9-10',
    x: 'M5 5l14 14M12 3a9 9 0 100 18 9 9 0 000-18z',
    reset: 'M15 14l5-5-5-5M20 9H9a5 5 0 000 10h3',
    copy: 'M9 9h11v11H9zM5 15V4h11',
    hist: 'M4 12a8 8 0 108-8M4 4v5h5M12 8v4l3 2',
    target: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 8a4 4 0 100 8 4 4 0 000-8z',
    pause: 'M8 5v14M16 5v14',
    play: 'M7 4l12 8-12 8z',
    close: 'M6 11h12v9H6zM9 11V8a3 3 0 016 0v3',
    trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
    folder: 'M3 7h6l2 2h10v11H3z',
    edit: 'M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3',
    swap: 'M7 16V4m0 0L3 8m4-4l4 4M17 8v12m0 0l4-4m-4 4l-4-4',
    list: 'M4 6h16M4 12h16M4 18h8',
    dims: 'M3 7h18M6 7V4M18 7V4M3 17h18M6 17v3M18 17v3',
    plus: 'M12 5v14M5 12h14',
    mic:      'M12 1a4 4 0 014 4v6a4 4 0 01-8 0V5a4 4 0 014-4zM4.5 11.5A7.5 7.5 0 0012 19a7.5 7.5 0 007.5-7.5M12 19v4M8 23h8',
    camera:   'M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2zM12 17a4 4 0 100-8 4 4 0 000 8',
    penline:  'M12 20h9M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z',
    filetext: 'M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6M16 13H8M16 17H8M10 9H8',
  };
  return (
    <button onClick={onClick} style={{ width: '100%', minHeight: 60, boxSizing: 'border-box', padding: '10px 14px', border: 0, borderRadius: 22, background: '#fff', color: danger ? '#B71C1C' : success ? '#14532D' : 'var(--m-ink)', textAlign: 'left', display: 'flex', alignItems: 'center', gap: 12, fontSize: 16, fontWeight: 700, boxShadow: '0 1px 0 rgba(14,17,22,0.05), 0 12px 22px -18px rgba(14,17,22,0.35)', cursor: 'pointer' }}>
      <span style={{ flexShrink: 0, width: 44, height: 44, borderRadius: 15, background: danger ? '#FDECEC' : success ? '#D1FAE5' : '#F1F1F3', color: danger ? '#B71C1C' : success ? '#14532D' : '#1A1D23', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d={ICONS[iconKey] || ''} /></svg>
      </span>
      {label}
    </button>
  );
}
