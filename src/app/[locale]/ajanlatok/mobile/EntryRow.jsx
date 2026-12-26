'use client';

import { useState, useRef } from 'react';
import { TYPE_META, TYPE_ICON_BG, TypeIcon } from '@/components/mobile/itemTypeUi';

// ─── Swipe-to-dismiss (copied from survey's ItemsMobile) ─────────────────────
export function SwipeToDismiss({ onDismiss, children }) {
  const [tx, setTx] = useState(0);
  const startX = useRef(0);
  const REVEAL = 72;
  const SNAP   = 110;
  return (
    <div style={{ position: 'relative', overflow: 'hidden', borderRadius: 16 }}>
      <div aria-hidden="true" style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: REVEAL, background: '#EF4444', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 16 }}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg>
      </div>
      <div
        onTouchStart={e => { startX.current = e.touches[0].clientX; }}
        onTouchMove={e => { const d = e.touches[0].clientX - startX.current; if (d < 0) setTx(Math.max(d, -REVEAL)); }}
        onTouchEnd={() => { setTx(0); if (tx < -(SNAP - REVEAL)) onDismiss(); }}
        style={{ transform: `translateX(${tx}px)`, transition: tx === 0 ? 'transform 0.22s ease' : 'none' }}
      >
        {children}
      </div>
    </div>
  );
}

// ─── Product sub-card — same design as survey's ItemsMobile ──────────────────
export function ProductSubCard({ entry, fgColor }) {
  const hasProduct  = !!entry.pricing_product_name;
  const hasUnitPrice = entry.unit_price != null && entry.quantity != null;
  const hasTotal     = entry.amount_huf != null && entry.amount_huf > 0;
  if (!hasProduct && !hasTotal) return null;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', background: '#fff', borderRadius: 10 }}>
      <div style={{ width: 44, height: 44, borderRadius: 8, background: '#F1F1F3', flexShrink: 0, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {entry.pricing_product_image_url
          ? <img src={entry.pricing_product_image_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          : <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#C0BDB8" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="M20 7H4a2 2 0 00-2 2v9a2 2 0 002 2h16a2 2 0 002-2V9a2 2 0 00-2-2z"/><path d="M16 3H8l-2 4h12z"/></svg>
        }
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        {hasProduct && (
          <div style={{ fontSize: 13, color: '#5A5F68', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {entry.pricing_product_name}
          </div>
        )}
        {hasTotal && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: hasProduct ? 3 : 0 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: fgColor }}>
              {hasUnitPrice
                ? `${Number(entry.quantity).toLocaleString('hu-HU')} ${entry.unit || ''} × ${Math.round(entry.unit_price).toLocaleString('hu-HU')} Ft/${entry.unit || 'db'}`
                : ''}
            </span>
            <span style={{ fontSize: 14, fontWeight: 700, color: '#0E1116', flexShrink: 0 }}>
              {Math.round(entry.amount_huf).toLocaleString('hu-HU')} Ft
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Entry row — identical card design to survey's ItemRow ────────────────────
export function EntryRow({ entry, onEdit }) {
  const type = entry.entry_type || 'other';
  const m    = TYPE_META[type] || TYPE_META.other;
  const isMat = type === 'material';
  const hasPrice = entry.amount_huf != null && entry.amount_huf > 0;
  const hasFormula = entry.unit_price != null && entry.quantity != null;

  return (
    <button
      type="button"
      onClick={() => onEdit(entry)}
      style={{
        display: 'flex', flexDirection: 'column', gap: 8,
        padding: '12px 14px', width: '100%', textAlign: 'left',
        cursor: 'pointer', background: m.bg, border: 0, borderRadius: 16,
        boxSizing: 'border-box',
        boxShadow: '0 2px 8px -2px rgba(0,0,0,0.08), 0 1px 2px rgba(0,0,0,0.04)',
      }}
    >
      {/* Top row: icon · description · qty */}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
        <div style={{ width: 36, height: 36, borderRadius: 10, background: TYPE_ICON_BG[type] || '#F1F5F9', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <TypeIcon type={type} fg={m.fg} />
        </div>
        <div style={{ flex: 1, minWidth: 0, paddingTop: 1 }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: '#0E1116', lineHeight: 1.35 }}>
            {entry.work_description}
          </div>
          {entry.notes && <div style={{ fontSize: 12, color: '#5A5F68', fontStyle: 'italic', marginTop: 2 }}>{entry.notes}</div>}
        </div>
        {/* Qty badge — same as survey */}
        {entry.quantity != null && (
          <div style={{ flexShrink: 0, paddingTop: 1, fontSize: 15, fontWeight: 700, color: m.fg, whiteSpace: 'nowrap' }}>
            {Number(entry.quantity).toLocaleString('hu-HU')}{entry.unit ? ` ${entry.unit}` : ''}
          </div>
        )}
      </div>

      {/* Material: product sub-card */}
      {isMat && <ProductSubCard entry={entry} fgColor={m.fg} />}

      {/* Labour/equipment/etc: price formula line */}
      {!isMat && hasPrice && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 46 }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: '#8A8F97' }}>
            {hasFormula
              ? `${Number(entry.quantity).toLocaleString('hu-HU')} ${entry.unit || ''} × ${Math.round(entry.unit_price).toLocaleString('hu-HU')} Ft/${entry.unit || 'db'}`
              : ''}
          </span>
          <span style={{ fontSize: 14, fontWeight: 700, color: '#0E1116', whiteSpace: 'nowrap' }}>
            ~{Math.round(entry.amount_huf).toLocaleString('hu-HU')} Ft
          </span>
        </div>
      )}
    </button>
  );
}
