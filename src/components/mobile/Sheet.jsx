'use client';

import { createContext, useContext, useEffect } from 'react';
import { useScrollLock } from '@/hooks/useScrollLock';

// Tracks nesting depth so each inner Sheet gets a higher z-index automatically.
const SheetDepthContext = createContext(0);

export function SheetHandle() {
  return (
    <div style={{ margin: '0 auto', width: 44, height: 5, borderRadius: 3, background: '#D5D2C8', flexShrink: 0 }} />
  );
}

/**
 * Unified mobile bottom-sheet primitive.
 *
 * Owns: blurred backdrop, position:fixed anchor, --m-sheet background,
 * border-radius, SheetHandle pill, useScrollLock, safe-area padding.
 *
 * Props:
 *   isOpen      — when provided, Sheet controls its own visibility
 *   onClose     — called by backdrop tap and (when title set) the X button
 *   ariaLabel   — accessible label for the dialog
 *   title       — renders a sticky handle + title + X bar; children scroll below
 *   footer      — ReactNode rendered in a sticky footer outside the scroll area.
 *                 Use for primary action buttons (Save, Submit, Cancel) so they
 *                 are NEVER squashed or scrolled away regardless of content length.
 *   maxHeight   — CSS max-height on the panel (default '88%')
 *   zIndex      — explicit z-index; auto-stacks via SheetDepthContext if omitted
 *   gap         — gap between children in the scroll area (default 12)
 *   variant     — 'default' (overflow-y auto) | 'flex' (children own layout)
 *
 * Z-index stacking: Sheets inside other Sheet children get depth+1 × 50.
 * Upgrade/system sheets that must always be on top use explicit zIndex={300}.
 */
export default function Sheet({
  isOpen,
  onClose,
  children,
  ariaLabel,
  title,
  footer,
  maxHeight = '92svh',
  height,              // optional: fixes the panel at an exact height (overrides content-driven sizing)
  zIndex: zIndexProp,
  gap = 12,
  variant = 'default', // 'default' | 'flex'
}) {
  const depth = useContext(SheetDepthContext);
  const zIndex = zIndexProp ?? (50 + depth * 50);

  const mounted = isOpen !== undefined ? isOpen : true;
  useScrollLock(mounted);

  // Track visual viewport height so sheets shrink when the keyboard opens.
  // iOS keyboard reduces window.visualViewport.height; svh/dvh don't adapt to it.
  // --vvh stays on :root so stacked sheets all benefit without re-registering.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () =>
      document.documentElement.style.setProperty('--vvh', `${vv.height}px`);
    vv.addEventListener('resize', update);
    update();
    return () => vv.removeEventListener('resize', update);
  }, []);

  if (!mounted) return null;

  const hasTitleHeader = Boolean(title);
  const hasFooter      = Boolean(footer);
  const isFlexVariant  = variant === 'flex' && !hasTitleHeader;

  // Any sheet that has a title or footer uses the flex column structure
  // so the header and footer are always sticky and content scrolls between them.
  const useFlexLayout = hasTitleHeader || hasFooter;

  const backdrop = (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0,
        background: 'rgba(13,15,19,.45)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
        zIndex: zIndex - 1,
      }}
      aria-hidden="true"
    />
  );

  const panelBase = {
    position: 'fixed',
    left: 0, right: 0, bottom: 0,
    zIndex,
    borderRadius: 'var(--m-r-sheet, 32px 32px 0 0)',
    background: 'var(--m-sheet, #F5F5F5)',
    maxHeight: `min(${maxHeight}, var(--vvh, ${maxHeight}))`,
    ...(height ? { height: `min(${height}, var(--vvh, ${height}))` } : {}),
  };

  return (
    <SheetDepthContext.Provider value={depth + 1}>
      {backdrop}

      {/* ── Titled / footer variant — sticky header, scrollable content, sticky footer ── */}
      {useFlexLayout && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
          style={{ ...panelBase, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
        >
          {/* Sticky header */}
          <div style={{ flexShrink: 0, padding: hasTitleHeader ? '10px 16px 14px' : '10px 16px 0' }}>
            <SheetHandle />
            {hasTitleHeader && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10 }}>
                <span style={{ flex: 1, fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 25, fontWeight: 700, lineHeight: 1.1, color: 'var(--m-ink)' }}>
                  {title}
                </span>
                {onClose && (
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Bezárás"
                    style={{ width: 44, height: 44, flexShrink: 0, border: 0, borderRadius: 22, background: '#EFEDE6', color: 'var(--m-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Scrollable content */}
          <div style={{ flex: 1, overflowY: 'auto', padding: `0 16px ${hasFooter ? '12px' : `calc(20px + env(safe-area-inset-bottom))`}`, display: 'flex', flexDirection: 'column', gap }}>
            {children}
          </div>

          {/* Sticky footer — primary action buttons never squash or scroll away */}
          {hasFooter && (
            <div style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 10, padding: `12px 16px calc(16px + env(safe-area-inset-bottom))` }}>
              {footer}
            </div>
          )}
        </div>
      )}

      {/* ── Flex variant — no handle, children own the full layout ── */}
      {isFlexVariant && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
          style={{ ...panelBase, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
        >
          {children}
        </div>
      )}

      {/* ── Default variant — handle + gap layout + overflow-y auto ── */}
      {!useFlexLayout && !isFlexVariant && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
          style={{ ...panelBase, boxSizing: 'border-box', padding: `10px 16px calc(20px + env(safe-area-inset-bottom))`, display: 'flex', flexDirection: 'column', gap, overflowY: 'auto' }}
        >
          <SheetHandle />
          {children}
        </div>
      )}
    </SheetDepthContext.Provider>
  );
}
