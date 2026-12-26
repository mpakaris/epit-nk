'use client';

import { useState, useRef } from 'react';

const REVEAL = 72;
const SNAP   = 110;

/** Swipe left to dismiss. A mostly vertical movement is a scroll and is ignored. */
export function SwipeToDismiss({ onDismiss, children }) {
  const [tx, setTx] = useState(0);
  const start = useRef(null);

  const move = e => {
    if (!start.current) return;
    const dx = e.touches[0].clientX - start.current.x;
    const dy = e.touches[0].clientY - start.current.y;
    if (Math.abs(dy) > Math.abs(dx)) { setTx(0); return; }
    if (dx < 0) setTx(Math.max(dx, -REVEAL));
  };

  return (
    <div style={{ position: 'relative', overflow: 'hidden', borderRadius: 16 }}>
      <div aria-hidden="true" style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: REVEAL, background: 'var(--m-danger, #EF4444)', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 16, visibility: tx === 0 ? 'hidden' : 'visible' }}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg>
      </div>
      <div
        onTouchStart={e => { start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
        onTouchMove={move}
        onTouchEnd={() => { setTx(0); if (tx < -(SNAP - REVEAL)) onDismiss(); }}
        style={{ transform: `translateX(${tx}px)`, transition: tx === 0 ? 'transform 0.22s ease' : 'none' }}
      >
        {children}
      </div>
    </div>
  );
}
