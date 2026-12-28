'use client';

import { useTranslations } from 'next-intl';
import { TYPE_META, TYPE_ICON_BG, TypeIcon } from '@/components/mobile/itemTypeUi';
import { useState, useRef } from 'react';
import { SURVEY_BG } from './surveyItemShared';
import { ItemExtras } from '@/components/mobile/ItemExtras';
import { ItemPriceLine } from '@/components/mobile/ItemPriceLine';
import { suggestionView } from '@/lib/itemProposal';
import SheetActions from '@/components/mobile/SheetActions';

const TYPE_KEY = { material: 'itemsTypeAnyag', labour: 'itemsTypeMunkadij', equipment: 'itemsTypeEszkozberles', transport: 'itemsTypeSzallitas', other: 'itemsTypeEgyeb' };

export function inferType(item) {
  if (item.entry_type && item.entry_type !== 'material') return item.entry_type;
  const u = (item.unit || '').toLowerCase();
  if (u === 'munkafázis' || u === 'munka') return 'labour';
  return item.entry_type || 'material';
}

export function ProductSubCard({ item }) {
  if (!item.pricing_product_name) return null;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', background: '#fff', borderRadius: 10 }}>
      <div style={{ width: 44, height: 44, borderRadius: 8, background: '#F1F1F3', flexShrink: 0, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {item.pricing_product_image_url
          ? <img src={item.pricing_product_image_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          : <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#C0BDB8" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="M20 7H4a2 2 0 00-2 2v9a2 2 0 002 2h16a2 2 0 002-2V9a2 2 0 00-2-2z"/><path d="M16 3H8l-2 4h12z"/></svg>
        }
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, color: '#5A5F68', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {item.pricing_product_name}
        </div>
      </div>
    </div>
  );
}

export function ItemRow({ item, onEdit }) {
  const tM   = useTranslations('mobilePods');
  const type = inferType(item);
  const m    = TYPE_META[type] || TYPE_META.other;
  return (
    <button
      type="button"
      onClick={() => onEdit(item)}
      style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '12px 14px', width: '100%', textAlign: 'left', cursor: 'pointer', background: m.bg, border: 0, borderRadius: 16, boxSizing: 'border-box', boxShadow: '0 2px 8px -2px rgba(0,0,0,0.08), 0 1px 2px rgba(0,0,0,0.04)' }}
    >
      {/* Main row: icon · description · qty */}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
        <div style={{ width: 36, height: 36, borderRadius: 10, background: TYPE_ICON_BG[type] || '#F1F5F9', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <TypeIcon type={type} fg={m.fg} />
        </div>
        <div style={{ flex: 1, minWidth: 0, paddingTop: 1 }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: '#0E1116', lineHeight: 1.35 }}>
            {item.description}
          </div>
          <ItemExtras note={item.notes} steps={item.steps} />
        </div>
        <div style={{ flexShrink: 0, paddingTop: 1, fontSize: 15, fontWeight: 700, color: m.fg, whiteSpace: 'nowrap' }}>
          {item.quantity != null ? Number(item.quantity).toLocaleString('hu-HU') : ''}
          {item.unit ? ` ${item.unit}` : ''}
        </div>
      </div>
      {/* Material: white product sub-card */}
      {type === 'material' && <ProductSubCard item={item} />}
      <ItemPriceLine item={item} />
    </button>
  );
}

export function SwipeToDismiss({ onDismiss, children }) {
  const [tx, setTx] = useState(0);
  const startX = useRef(0);
  const REVEAL  = 72;  // px where trash becomes visible
  const SNAP    = 110; // px where auto-dismiss fires

  return (
    <div style={{ position: 'relative', overflow: 'hidden', borderRadius: 18, marginBottom: 6 }}>
      {/* Red trash zone revealed on swipe left */}
      <div aria-hidden="true" style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: REVEAL, background: '#EF4444', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 18 }}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg>
      </div>
      <div
        onTouchStart={e => { startX.current = e.touches[0].clientX; }}
        onTouchMove={e => {
          const d = e.touches[0].clientX - startX.current;
          if (d < 0) setTx(Math.max(d, -REVEAL));
        }}
        onTouchEnd={() => {
          setTx(0);
          if (tx < -(SNAP - REVEAL)) onDismiss();
        }}
        style={{ transform: `translateX(${tx}px)`, transition: tx === 0 ? 'transform 0.22s ease' : 'none' }}
      >
        {children}
      </div>
    </div>
  );
}

export function PendingItemRow({ item: stored, onAccept, onDismiss }) {
  const { kind, item, before } = suggestionView(stored);
  const tM   = useTranslations('mobilePods');
  const t    = useTranslations('surveyDetail');
  const type = inferType(item);
  const m    = TYPE_META[type] || TYPE_META.other;
  return (
    <SwipeToDismiss onDismiss={onDismiss}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '12px 14px', background: '#F0FAF9', border: `1.5px dashed ${SURVEY_BG}`, borderRadius: 16, boxSizing: 'border-box', boxShadow: '0 2px 8px -2px rgba(0,0,0,0.08), 0 1px 2px rgba(0,0,0,0.04)' }}>
        {/* Main row */}
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
          {/* AI sparkle */}
          <div style={{ width: 36, height: 36, borderRadius: 10, background: '#D9F2EE', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: SURVEY_BG }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/></svg>
          </div>
          <div style={{ flex: 1, minWidth: 0, paddingTop: 1 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: '#0E1116', lineHeight: 1.35, textDecoration: kind === 'remove' ? 'line-through' : 'none' }}>{item.description}</div>
            <div style={{ fontSize: 12, fontWeight: 600, color: '#5A5F68', marginTop: 2 }}>{[kind === 'remove' && tM('proposalRemove'), kind === 'update' && tM('proposalUpdate'), t(TYPE_KEY[type] || TYPE_KEY.other)].filter(Boolean).join(' · ')}</div>
            {before && <div style={{ fontSize: 12, fontWeight: 600, color: '#5A5F68' }}>{tM('proposalWas', { value: [before.description, before.quantity != null && `${Number(before.quantity).toLocaleString('hu-HU')} ${before.unit || ''}`.trim()].filter(Boolean).join(', ') })}</div>}
          </div>
          <div style={{ flexShrink: 0, paddingTop: 1, fontSize: 15, fontWeight: 700, color: m.fg, whiteSpace: 'nowrap' }}>
            {item.quantity != null ? Number(item.quantity).toLocaleString('hu-HU') : ''}
            {item.unit ? ` ${item.unit}` : ''}
          </div>
        </div>

        {/* Material: product sub-card */}
        {inferType(item) === 'material' && <ProductSubCard item={item} />}

        <ItemPriceLine item={item} />

        <SheetActions onCancel={onDismiss} label={tM('itemsRejectBtn')}>
          <button
            type="button"
            onClick={onAccept}
            style={{ width: '100%', minHeight: 44, border: 0, borderRadius: 22, background: SURVEY_BG, color: '#fff', fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, cursor: 'pointer' }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>
            {t('itemsAcceptBtn')}
          </button>
        </SheetActions>
      </div>
    </SwipeToDismiss>
  );
}
