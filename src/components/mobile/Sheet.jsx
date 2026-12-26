'use client';

import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useScrollLock } from '@/hooks/useScrollLock';

const SheetDepthContext = createContext(0);

export function SheetHandle() {
  return (
    <div style={{ margin: '0 auto', width: 44, height: 5, borderRadius: 3, background: '#D5D2C8', flexShrink: 0 }} />
  );
}

const DURATION = 300; // ms — must match keyframe durations below

const KEYFRAMES = `
@keyframes sheet-in  { from { transform: translateY(100%) } to { transform: translateY(0) } }
@keyframes sheet-out { from { transform: translateY(0) } to { transform: translateY(100%) } }
@keyframes sheet-bd-in  { from { opacity: 0 } to { opacity: 1 } }
@keyframes sheet-bd-out { from { opacity: 1 } to { opacity: 0 } }
`;

/**
 * Unified mobile bottom-sheet primitive.
 *
 * Props:
 *   isOpen      — when provided, Sheet controls its own visibility + animates in/out
 *   onClose     — called by backdrop tap and (when title set) the X button
 *   ariaLabel   — accessible label for the dialog
 *   title       — renders a sticky handle + title + X bar; children scroll below
 *   footer      — ReactNode rendered in a sticky footer outside the scroll area. Action buttons belong here.
 *                 Pass `false` while there is nothing to show (not undefined), so the layout stays put.
 *   maxHeight   — CSS max-height on the panel (default '92svh')
 *   height      — fixed height (overrides content-driven sizing)
 *   zIndex      — explicit z-index; auto-stacks via SheetDepthContext if omitted
 *   gap         — gap between children in the scroll area (default 12)
 *   variant     — 'default' | 'flex'
 *   persistent  — a tap on the backdrop does not close (a payment in progress)
 */
export default function Sheet({
  isOpen,
  onClose,
  children,
  ariaLabel,
  title,
  footer,
  maxHeight = '92svh',
  height,
  zIndex: zIndexProp,
  gap = 12,
  variant = 'default',
  persistent = false,
}) {
  const depth  = useContext(SheetDepthContext);
  const zIndex = zIndexProp ?? (50 + depth * 50);

  const controlled = isOpen !== undefined;

  // Animation state
  const [visible, setVisible] = useState(controlled ? !!isOpen : true);
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);

  // Intercept onClose: animate out first, then call parent's handler.
  // This works for both conditional-render parents (component stays mounted
  // until onClose fires) and isOpen-controlled parents.
  function handleClose() {
    if (!onClose || closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    setTimeout(() => {
      closingRef.current = false;
      setClosing(false);
      onClose();
    }, DURATION);
  }

  // Handle programmatic isOpen=false (e.g. parent sets state directly without
  // going through the backdrop/X button).
  useEffect(() => {
    if (!controlled) return;
    if (isOpen) {
      setVisible(true);
      setClosing(false);
      closingRef.current = false;
    } else if (visible && !closingRef.current) {
      // Not already animating — start exit animation then hide
      closingRef.current = true;
      setClosing(true);
      const id = setTimeout(() => {
        closingRef.current = false;
        setVisible(false);
        setClosing(false);
      }, DURATION);
      return () => clearTimeout(id);
    }
  }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  useScrollLock(visible);

  // Track visual viewport height so sheets shrink when the keyboard opens.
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

  if (!visible) return null;

  const hasTitleHeader = Boolean(title);
  const hasFooter      = Boolean(footer);
  const isFlexVariant  = variant === 'flex' && !hasTitleHeader;
  const useFlexLayout  = hasTitleHeader || footer !== undefined;

  const panelAnim = closing
    ? `sheet-out ${DURATION}ms cubic-bezier(0.4,0,1,1) forwards`
    : `sheet-in ${DURATION}ms cubic-bezier(0.32,1,0.6,1)`;

  const backdropAnim = closing
    ? `sheet-bd-out ${DURATION}ms ease forwards`
    : `sheet-bd-in 200ms ease`;

  const backdrop = (
    <div
      onClick={persistent ? undefined : handleClose}
      style={{
        position: 'fixed', inset: 0,
        background: 'rgba(13,15,19,.45)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
        zIndex: zIndex - 1,
        animation: backdropAnim,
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
    animation: panelAnim,
  };

  return (
    <SheetDepthContext.Provider value={depth + 1}>
      <style>{KEYFRAMES}</style>
      {backdrop}

      {/* ── Titled / footer variant ── */}
      {useFlexLayout && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
          style={{ ...panelBase, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
        >
          <div style={{ flexShrink: 0, padding: hasTitleHeader ? '10px 16px 14px' : `10px 16px ${gap}px` }}>
            <SheetHandle />
            {hasTitleHeader && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 18 }}>
                <span style={{ flex: 1, fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 25, fontWeight: 700, lineHeight: 1.1, color: 'var(--m-ink)' }}>
                  {title}
                </span>
                {onClose && (
                  <button
                    type="button"
                    onClick={handleClose}
                    aria-label="Bezárás"
                    style={{ width: 44, height: 44, flexShrink: 0, border: 0, borderRadius: 22, background: '#EFEDE6', color: 'var(--m-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
                  </button>
                )}
              </div>
            )}
          </div>

          <div style={{ flex: 1, overflowY: 'auto', padding: `0 16px ${hasFooter ? '12px' : `calc(20px + env(safe-area-inset-bottom))`}`, display: 'flex', flexDirection: 'column', gap }}>
            {children}
          </div>

          {hasFooter && (
            <div style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 10, padding: `12px 16px calc(16px + env(safe-area-inset-bottom))` }}>
              {footer}
            </div>
          )}
        </div>
      )}

      {/* ── Flex variant ── */}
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

      {/* ── Default variant ── */}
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
