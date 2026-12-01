'use client';

import { createContext, useContext } from 'react';
import { useScrollLock } from '@/hooks/useScrollLock';

// Tracks nesting depth so each inner Sheet gets a higher z-index automatically.
const SheetDepthContext = createContext(0);

export function SheetHandle() {
  return (
    <div style={{ alignSelf: 'center', width: 44, height: 5, borderRadius: 3, background: '#D5D2C8', flexShrink: 0 }} />
  );
}

/**
 * Unified mobile bottom-sheet primitive.
 *
 * Owns: blurred backdrop, position:fixed anchor, --m-sheet background,
 * border-radius, SheetHandle pill, useScrollLock, safe-area padding.
 * Tap outside (backdrop click) always closes — improvement #4.
 *
 * Usage — parent controls mounting:
 *   {open && <Sheet onClose={...} ariaLabel="...">…content…</Sheet>}
 *
 * Usage — component owns open state:
 *   <Sheet isOpen={open} onClose={...} ariaLabel="...">…content…</Sheet>
 *
 * Variants:
 *   default   — overflow-y: auto on the container; gap + padding applied
 *   flex      — overflow hidden, display flex column; child manages scroll
 *               (QuickCostSheet, QuickDiarySheet — fixed header/footer)
 *
 * Sticky title header (improvement #3):
 *   Pass `title` prop — renders a sticky handle + title + X button above
 *   scrollable children. The flex layout is handled automatically.
 *
 * Z-index stacking (improvement #2):
 *   Sheets rendered inside other Sheet children get a higher z-index via
 *   SheetDepthContext. Pass explicit `zIndex` to override (e.g. upgrade
 *   sheets that must always appear on top use zIndex={300}).
 */
export default function Sheet({
  isOpen,
  onClose,
  children,
  ariaLabel,
  title,
  maxHeight = '88%',
  zIndex: zIndexProp,
  gap = 12,
  variant = 'default', // 'default' | 'flex'
}) {
  const depth = useContext(SheetDepthContext);
  const zIndex = zIndexProp ?? (50 + depth * 50);

  const mounted = isOpen !== undefined ? isOpen : true;
  useScrollLock(mounted);
  if (!mounted) return null;

  const hasTitleHeader = Boolean(title);
  const isFlexVariant  = variant === 'flex' && !hasTitleHeader;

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
    maxHeight,
  };

  return (
    <SheetDepthContext.Provider value={depth + 1}>
      {backdrop}

      {/* ── Titled variant — sticky handle + title bar, children scroll ── */}
      {hasTitleHeader && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
          style={{ ...panelBase, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
        >
          {/* Sticky header */}
          <div style={{ flexShrink: 0, padding: '10px 16px 14px' }}>
            <SheetHandle />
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
          </div>
          {/* Scrollable content */}
          <div style={{ flex: 1, overflowY: 'auto', padding: `0 16px calc(20px + env(safe-area-inset-bottom))`, display: 'flex', flexDirection: 'column', gap }}>
            {children}
          </div>
        </div>
      )}

      {/* ── Flex variant — no handle, children manage full layout ── */}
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
      {!hasTitleHeader && !isFlexVariant && (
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
