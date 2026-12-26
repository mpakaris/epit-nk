'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';
import { formatMoney, UNIT_I18N } from '@/lib/constants';
import AudioRecorder from '@/components/AudioRecorder';
import { ReadOnlyUpgradeMobileProvider } from '@/context/ReadOnlyUpgradeContext';
import { useReadOnlyUpgrade } from '@/hooks/useReadOnlyUpgrade';
import Sheet from '@/components/mobile/Sheet';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';

export const OFFER_BG   = '#6D3FD1';
const OFFER_DEEP = '#1C1038';
export const OFFER_INK  = '#4A2796';

export const TYPE_ORDER = ['material', 'labour', 'equipment', 'transport', 'other'];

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

// Colors identical to survey's ItemsMobile — shared design system
export const TYPE_META  = {
  material:  { bg: '#eff6ff', fg: '#1d4ed8', border: '#bfdbfe', dark: '#1e3a8a' },
  labour:    { bg: '#fff7ed', fg: '#c2410c', border: '#fed7aa', dark: '#7c2d12' },
  equipment: { bg: '#f0f9ff', fg: '#0369a1', border: '#bae6fd', dark: '#0f4c5c' },
  transport: { bg: '#fdf4ff', fg: '#a21caf', border: '#f0abfc', dark: '#5c0a44' },
  other:     { bg: '#f1f5f9', fg: '#475569', border: '#cbd5e1', dark: '#1e293b' },
};

const TYPE_ICON_BG = {
  material:  '#DBEAFE',
  labour:    '#FEE2CC',
  equipment: '#E0F2FE',
  transport: '#F3E8FF',
  other:     '#F1F5F9',
};

function TypeIcon({ type, fg }) {
  const icons = {
    material:  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={fg} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>,
    labour:    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={fg} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z"/></svg>,
    equipment: <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={fg} strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z"/></svg>,
    transport: <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={fg} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="1" y="3" width="15" height="13"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>,
    other:     <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={fg} strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>,
  };
  return icons[type] || icons.other;
}
const ALL_UNITS = ['m²', 'm', 'fm', 'db', 'kg', 'l', 'zsák', 'csomag', 'm³', 'nap', 'h', 'km'];
const DEFAULT_UNIT = 'db';

// ─── Product sub-card — same design as survey's ItemsMobile ──────────────────
function ProductSubCard({ entry, fgColor }) {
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

// ─── Item sheet ─────────────────────────────────────────────────────────────────
export function OfferItemSheet({ initial, onSave, onDelete, onClose, t, tS, tc, userCurrency }) {
  const isEdit = !!initial?.id;
  const [type,              setType]              = useState(() => initial?.entry_type || 'material');
  const [desc,              setDesc]              = useState(() => initial?.work_description || '');
  const [qty,               setQty]               = useState(() => initial?.quantity  != null ? initial.quantity  : 1);
  const [unit,              setUnit]              = useState(() => initial?.unit || DEFAULT_UNIT);
  const [unitPrice,         setUnitPrice]         = useState(() => initial?.unit_price != null ? String(initial.unit_price) : '');
  const [notes,             setNotes]             = useState(() => initial?.notes || '');
  const [saving,            setSaving]            = useState(false);
  const [deleting,          setDeleting]          = useState(false);
  const [linkedProductId,    setLinkedProductId]    = useState(() => initial?.pricing_product_id        || null);
  const [linkedProductName,  setLinkedProductName]  = useState(() => initial?.pricing_product_name      || null);
  const [linkedProductImage, setLinkedProductImage] = useState(() => initial?.pricing_product_image_url || null);
  const [linkedProductUrl,   setLinkedProductUrl]   = useState(() => initial?.pricing_product_url       || null);
  const [showProductPicker, setShowProductPicker] = useState(false);
  const [productQuery,      setProductQuery]      = useState('');
  const [productResults,    setProductResults]    = useState([]);
  const [productSearching,  setProductSearching]  = useState(false);
  const [filterSources,     setFilterSources]     = useState([]);
  const [availableSources,  setAvailableSources]  = useState([]);

  const amount = Math.round((qty || 0) * (parseFloat(unitPrice) || 0));

  // If editing an existing entry that has a product link but no image URL
  // (saved before migration 178 or before the feature), fetch it lazily.
  useEffect(() => {
    if (!initial?.pricing_product_id || linkedProductImage) return;
    const q = initial.pricing_product_name || '';
    if (q.length < 2) return;
    apiFetch(`/api/sablonok/product-search?q=${encodeURIComponent(q)}`)
      .then(r => r.ok ? r.json() : {})
      .then(d => {
        const match = (d.products || []).find(p => p.id === initial.pricing_product_id);
        if (match?.image_url)   setLinkedProductImage(match.image_url);
        if (match?.product_url) setLinkedProductUrl(match.product_url);
      })
      .catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const openPicker = () => {
    const q = desc.trim();
    setProductQuery(q);
    setProductResults([]);
    setFilterSources([]);
    setShowProductPicker(true);
    if (q.length >= 2) {
      setProductSearching(true);
      apiFetch(`/api/sablonok/product-search?q=${encodeURIComponent(q)}`)
        .then(r => r.json()).then(d => {
          const prods = d.products || [];
          setProductResults(prods);
          const srcs = [...new Map(prods.filter(p => p.pricing_sources?.slug).map(p => [p.pricing_sources.slug, p.pricing_sources.name])).entries()].map(([slug, name]) => ({ slug, name }));
          if (srcs.length >= 2) setAvailableSources(srcs);
        }).catch(() => {}).finally(() => setProductSearching(false));
    }
  };

  const buildFields = () => ({
    entry_type:            type,
    work_description:      desc.trim(),
    quantity:              qty || null,
    unit:                  unit || null,
    unit_price:            parseFloat(unitPrice) || null,
    amount_huf:            amount,
    notes:                 notes.trim() || null,
    pricing_product_id:         linkedProductId    || null,
    pricing_product_name:       linkedProductName  || null,
    pricing_product_image_url:  linkedProductImage || null,
    pricing_product_url:        linkedProductUrl   || null,
  });

  const handleSave = async () => {
    if (!desc.trim() || amount <= 0) return;
    setSaving(true);
    try { await onSave(buildFields()); onClose(); } catch {}
    setSaving(false);
  };

  const handleSaveAndNext = async () => {
    if (!desc.trim() || amount <= 0) return;
    setSaving(true);
    try {
      await onSave(buildFields());
      setDesc(''); setQty(1); setUnitPrice(''); setNotes('');
      setLinkedProductId(null); setLinkedProductName(null);
      setLinkedProductImage(null); setLinkedProductUrl(null);
    } catch {}
    setSaving(false);
  };

  const handleDelete = async () => {
    setDeleting(true);
    try { await onDelete(); onClose(); } catch {}
    setDeleting(false);
  };

  const FLD = {
    height: 56, border: 0, borderRadius: 18, background: '#fff', padding: '0 16px',
    fontSize: 17, fontWeight: 500, color: '#0E1116',
    boxShadow: '0 1px 0 rgba(14,17,22,0.05),0 8px 16px -12px rgba(14,17,22,0.4)',
    width: '100%', boxSizing: 'border-box', outline: 'none',
    fontFamily: "'Plus Jakarta Sans', sans-serif",
  };
  const TYPE_LABELS = {
    material: tS('itemsTypeAnyag'), labour: tS('itemsTypeMunkadij'),
    equipment: tS('itemsTypeEszkozberles'), transport: tS('itemsTypeSzallitas'), other: tS('itemsTypeEgyeb'),
  };
  const canSave = !saving && desc.trim() && amount > 0;

  return (
    <Sheet
      onClose={onClose}
      ariaLabel={isEdit ? t('entryModalEdit') : t('entryModalAdd')}
      maxHeight="94svh"
      footer={
        isEdit ? (
          /* Edit mode: [trash icon] [Update wide] — 1 row */
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" onClick={handleDelete} disabled={deleting} aria-label={tS('itemsDeleteBtn')}
              style={{ flexShrink: 0, width: 60, height: 60, border: 0, borderRadius: 30, background: '#FDECEC', color: '#B71C1C', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
              {deleting
                ? <span style={{ fontSize: 18 }}>…</span>
                : <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg>
              }
            </button>
            <button type="button" onClick={handleSave} disabled={!canSave}
              style={{ flex: 1, height: 60, border: 0, borderRadius: 30, background: canSave ? OFFER_BG : '#B9B5AA', color: '#fff', fontSize: 17, fontWeight: 700, cursor: canSave ? 'pointer' : 'default' }}>
              {saving ? tS('itemsSavingBtn') : tS('itemsModifyBtn')}
            </button>
          </div>
        ) : (
          /* New mode: Save (full) + Save & Next */
          <>
            <button type="button" onClick={handleSave} disabled={!canSave}
              style={{ height: 60, border: 0, borderRadius: 30, background: canSave ? OFFER_BG : '#B9B5AA', color: '#fff', fontSize: 17, fontWeight: 700, cursor: canSave ? 'pointer' : 'default', width: '100%' }}>
              {saving ? tS('itemsSavingBtn') : tS('itemsAddNewBtn')}
            </button>
            <button type="button" onClick={handleSaveAndNext} disabled={!canSave}
              style={{ height: 54, border: 0, borderRadius: 27, background: '#F1F1F3', color: 'var(--m-ink, #0E1116)', fontSize: 16, fontWeight: 700, cursor: canSave ? 'pointer' : 'default', opacity: canSave ? 1 : 0.5, width: '100%' }}>
              {tS('itemsAddAndNext')}
            </button>
          </>
        )
      }
    >
      {/* Header — sticky so it stays visible while content scrolls */}
      <div style={{ position: 'sticky', top: 0, zIndex: 2, background: 'var(--m-sheet, #F5F5F5)', paddingBottom: 8, marginBottom: -4, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 23, fontWeight: 700, color: '#0E1116' }}>
          {isEdit ? t('entryModalEdit') : t('entryModalAdd')}
        </span>
        <button type="button" onClick={onClose} aria-label={tc('close')} style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: '#EFEDE6', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
        </button>
      </div>

      {/* Type chips — white inactive, dark active, no border */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
        {TYPE_ORDER.map(tp => {
          const m  = TYPE_META[tp] || TYPE_META.other;
          const on = type === tp;
          return (
            <button key={tp} type="button" onClick={() => setType(tp)}
              style={{ height: 44, border: 0, borderRadius: 22, background: on ? m.dark : '#fff', color: on ? '#fff' : '#5A5F68', fontSize: 13, fontWeight: 700, cursor: 'pointer', boxShadow: on ? 'none' : '0 1px 3px rgba(0,0,0,0.08)' }}>
              {TYPE_LABELS[tp]}
            </button>
          );
        })}
      </div>

      {/* Description */}
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{tS('itemsDescLabel')}</span>
        <input maxLength={LIMIT.line} autoFocus={!isEdit} style={FLD} value={desc} onChange={e => setDesc(e.target.value)}
          placeholder={tS(`itemsPlaceholder${type.charAt(0).toUpperCase() + type.slice(1)}`)} />
      </label>

      {/* Qty stepper + unit chips */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{tS('itemsQtyLabel')}</span>
        <div style={{ display: 'grid', gridTemplateColumns: '4fr 8fr', gap: 12, alignItems: 'center' }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
            <button type="button" onClick={() => setQty(q => q + 1)} aria-label="+1"
              style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: OFFER_BG, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
            </button>
            <input type="text" inputMode="decimal" value={qty || 0}
              onChange={e => { const v = parseFloat(e.target.value.replace(/,/g, '.')); setQty(isNaN(v) ? 0 : v); }}
              onFocus={e => e.target.select()}
              style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700, width: 72, textAlign: 'center', border: 0, background: 'transparent', outline: 'none', color: '#0E1116', padding: '10px 0' }} />
            <button type="button" onClick={() => setQty(q => Math.max(0, q - 1))} aria-label="-1"
              style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: '#F1F1F3', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14"/></svg>
            </button>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {ALL_UNITS.map(u => (
              <button key={u} type="button" onClick={() => setUnit(u)}
                style={{ height: 44, padding: '0 14px', border: `1.5px solid ${unit === u ? OFFER_BG : '#D5D2C8'}`, borderRadius: 22, background: unit === u ? '#EDE7FB' : '#fff', color: unit === u ? OFFER_INK : '#4A4F57', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                {UNIT_I18N[u] ? tS(UNIT_I18N[u]) : u}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Unit price + Total */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{t('entryUnitPrice')}</span>
          <div style={{ position: 'relative' }}>
            <input type="number" inputMode="numeric" min="0" value={unitPrice} onChange={e => setUnitPrice(e.target.value)} placeholder="0"
              style={{ ...FLD, paddingRight: 42 }} />
            <span style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 11, fontWeight: 700, color: '#8A8F97', pointerEvents: 'none' }}>{userCurrency}</span>
          </div>
        </label>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{t('entryTotal')}</span>
          <div style={{ position: 'relative', height: 56, borderRadius: 18, background: amount > 0 ? '#EDE7FB' : '#F7F5EF', display: 'flex', alignItems: 'center', paddingLeft: 14, paddingRight: 42, boxSizing: 'border-box' }}>
            <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: amount > 0 ? 18 : 15, fontWeight: 700, letterSpacing: '-0.02em', color: amount > 0 ? OFFER_BG : '#B0ADA6', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {amount > 0 ? amount.toLocaleString('hu-HU') : '0'}
            </span>
            <span style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 11, fontWeight: 700, color: amount > 0 ? OFFER_INK : '#B0ADA6', pointerEvents: 'none' }}>{userCurrency}</span>
          </div>
        </div>
      </div>

      {/* Product search — material only */}
      {type === 'material' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {linkedProductId ? (
            <div style={{ borderRadius: 14, border: '1.5px solid #C7D2FE', background: '#EEF2FF', overflow: 'hidden' }}>
              {/* Clickable row — opens product URL */}
              <a
                href={linkedProductUrl || undefined}
                target="_blank"
                rel="noopener noreferrer"
                onClick={e => { if (!linkedProductUrl) e.preventDefault(); }}
                style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', textDecoration: 'none', cursor: linkedProductUrl ? 'pointer' : 'default' }}
              >
                {linkedProductImage ? (
                  <img src={linkedProductImage} alt={linkedProductName || ''} style={{ width: 48, height: 48, borderRadius: 8, objectFit: 'cover', flexShrink: 0, display: 'block' }} />
                ) : (
                  <div style={{ width: 48, height: 48, borderRadius: 8, background: '#C7D2FE', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#3B5BDB" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2z"/><path d="M16 3H8l-2 4h12z"/></svg>
                  </div>
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#3B5BDB', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 2 }}>{t('entryProductLinked')}</div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#1E3A5F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{linkedProductName}</div>
                </div>
                {linkedProductUrl && (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#3B5BDB" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" style={{ flexShrink: 0 }}><path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6M15 3h6v6M10 14L21 3"/></svg>
                )}
              </a>
              {/* Action buttons */}
              <div style={{ display: 'flex', gap: 6, padding: '0 10px 10px' }}>
                <button type="button" onClick={openPicker}
                  style={{ flex: 1, height: 34, border: 0, borderRadius: 17, background: '#fff', color: '#3B5BDB', fontSize: 12, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>
                  </svg>
                  {t('entryProductSwap')}
                </button>
                <button type="button" onClick={() => { setLinkedProductId(null); setLinkedProductName(null); setLinkedProductImage(null); setLinkedProductUrl(null); }}
                  style={{ flex: 1, height: 34, border: 0, borderRadius: 17, background: '#fff', color: '#B71C1C', fontSize: 12, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
                  {t('entryProductUnlink')}
                </button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={openPicker}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, height: 44, border: '1.5px solid #D5D2C8', borderRadius: 22, background: '#fff', color: '#5A5F68', fontSize: 14, fontWeight: 700, cursor: 'pointer', width: '100%' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/></svg>
              {t('entrySearchProduct')}
            </button>
          )}
        </div>
      )}

      {/* Notes */}
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{tS('itemsNotesLabel')}</span>
        <input maxLength={LIMIT.line} style={{ ...FLD, height: 48, fontSize: 15 }} value={notes} onChange={e => setNotes(e.target.value)} placeholder={tS('itemsNotesPlaceholder')} />
      </label>

      {/* Product picker sheet */}
      {showProductPicker && (
        <Sheet
          title={t('entryProductPickerTitle')}
          onClose={() => setShowProductPicker(false)}
          height="92%"
          maxHeight="94svh"
          gap={12}
        >
          <style>{`@keyframes shimmer{0%{opacity:.45}60%{opacity:1}100%{opacity:.45}}`}</style>
          <div style={{ position: 'sticky', top: 0, zIndex: 2, background: 'var(--m-sheet,#F5F5F5)', paddingBottom: 4, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ position: 'relative' }}>
              <input maxLength={LIMIT.search}
                autoFocus
                value={productQuery}
                onChange={async e => {
                  const q = e.target.value;
                  setProductQuery(q);
                  if (q.trim().length < 2) { setProductResults([]); setAvailableSources([]); setFilterSources([]); return; }
                  setProductSearching(true);
                  try {
                    const res = await apiFetch(`/api/sablonok/product-search?q=${encodeURIComponent(q.trim())}`);
                    const data = await res.json();
                    const prods = data.products || [];
                    setProductResults(prods);
                    const srcs = [...new Map(prods.filter(p => p.pricing_sources?.slug).map(p => [p.pricing_sources.slug, p.pricing_sources.name])).entries()].map(([slug, name]) => ({ slug, name }));
                    if (srcs.length >= 2) setAvailableSources(srcs);
                  } catch {}
                  setProductSearching(false);
                }}
                placeholder={t('entryProductPickerPlaceholder')}
                style={{ ...FLD, fontSize: 15, paddingRight: productQuery ? 48 : 16 }}
              />
              {productQuery.length > 0 && (
                <button
                  type="button"
                  onClick={() => { setProductQuery(''); setProductResults([]); setAvailableSources([]); setFilterSources([]); }}
                  aria-label="Törlés"
                  style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', width: 32, height: 32, border: 0, borderRadius: 16, background: '#EDEBE5', color: '#5A5F68', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
                </button>
              )}
            </div>
            {availableSources.length >= 2 && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button type="button" onClick={() => setFilterSources([])}
                  style={{ height: 30, padding: '0 12px', border: 0, borderRadius: 15, fontSize: 12, fontWeight: 700, cursor: 'pointer', background: filterSources.length === 0 ? '#0E1116' : '#F1F1F3', color: filterSources.length === 0 ? '#fff' : '#5A5F68' }}>
                  Mind
                </button>
                {availableSources.map(s => (
                  <button key={s.slug} type="button" onClick={() => setFilterSources(prev => prev.includes(s.slug) ? prev.filter(x => x !== s.slug) : [...prev, s.slug])}
                    style={{ height: 30, padding: '0 12px', border: 0, borderRadius: 15, fontSize: 12, fontWeight: 700, cursor: 'pointer', background: filterSources.includes(s.slug) ? '#0E1116' : '#F1F1F3', color: filterSources.includes(s.slug) ? '#fff' : '#5A5F68' }}>
                    {s.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          {productResults.length === 0 && [0,1,2,3,4,5].map(i => (
            <div key={i} style={{ display: 'flex', borderRadius: 16, overflow: 'hidden', background: '#fff', boxShadow: '0 2px 8px -3px rgba(0,0,0,0.1)', flexShrink: 0, animation: `shimmer 1.6s ease-in-out ${i*0.12}s infinite` }}>
              <div style={{ width: 68, minHeight: 68, background: '#EDEBE5', flexShrink: 0 }} />
              <div style={{ flex: 1, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 7, justifyContent: 'center' }}>
                <div style={{ height: 11, borderRadius: 6, background: '#EDEBE5', width: `${55+(i*7)%30}%` }} />
                <div style={{ height: 9,  borderRadius: 5, background: '#F1F1F3', width: `${35+(i*11)%25}%` }} />
              </div>
              <div style={{ width: 60, padding: '12px 10px', display: 'flex', flexDirection: 'column', gap: 5, justifyContent: 'center', alignItems: 'flex-end' }}>
                <div style={{ height: 11, borderRadius: 6, background: '#EDEBE5', width: 44 }} />
                <div style={{ height: 9,  borderRadius: 5, background: '#F1F1F3', width: 28 }} />
              </div>
            </div>
          ))}

          {!productSearching && productQuery.length >= 2 && productResults.length === 0 && (
            <div style={{ fontSize: 13, color: '#8A8F97', flexShrink: 0, textAlign: 'center', padding: '8px 0' }}>{t('entryProductPickerEmpty')}</div>
          )}

          {!productSearching && (filterSources.length > 0 ? productResults.filter(p => filterSources.includes(p.pricing_sources?.slug)) : productResults).map(p => (
            <div key={p.id} style={{ display: 'flex', borderRadius: 16, overflow: 'hidden', background: '#fff', boxShadow: '0 2px 8px -3px rgba(0,0,0,0.18)', flexShrink: 0 }}>
              {p.image_url ? (
                <a href={p.product_url || '#'} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}
                  style={{ width: 68, flexShrink: 0, display: 'flex', alignItems: 'stretch', textDecoration: 'none' }}>
                  <img src={p.image_url} alt={p.name} style={{ width: 68, height: '100%', minHeight: 68, objectFit: 'cover', display: 'block' }} />
                </a>
              ) : (
                <div style={{ width: 68, minHeight: 68, flexShrink: 0, background: '#F1F1F3', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#C0BDB8" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2z"/><path d="M16 3H8l-2 4h12z"/></svg>
                </div>
              )}
              <button type="button"
                onClick={() => {
                  setLinkedProductId(p.id);
                  setLinkedProductName(`${p.name}${p.brand ? ` (${p.brand})` : ''}`);
                  setLinkedProductImage(p.image_url || null);
                  setLinkedProductUrl(p.product_url || null);
                  if (p.price_brutto) setUnitPrice(String(p.price_brutto));
                  if (!desc.trim()) setDesc(p.name);
                  setShowProductPicker(false);
                }}
                style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', background: 'transparent', border: 0, cursor: 'pointer', textAlign: 'left' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#0E1116', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', lineHeight: 1.3 }}>{p.name}</div>
                  {p.brand && <div style={{ fontSize: 11, color: '#8A8F97', marginTop: 2 }}>{p.brand}</div>}
                  {p.pricing_sources?.name && <div style={{ fontSize: 10, color: '#B0ADA6', marginTop: 2 }}>{p.pricing_sources.name}</div>}
                </div>
                {p.price_brutto != null && (
                  <div style={{ flexShrink: 0, textAlign: 'right' }}>
                    <div style={{ fontSize: 13, fontWeight: 800, color: '#0E1116', whiteSpace: 'nowrap' }}>{Number(p.price_brutto).toLocaleString('hu-HU')} Ft</div>
                    <div style={{ fontSize: 10, color: '#8A8F97', whiteSpace: 'nowrap' }}>/{p.price_unit || 'db'}</div>
                  </div>
                )}
              </button>
            </div>
          ))}
        </Sheet>
      )}
    </Sheet>
  );
}

// ─── Main component ─────────────────────────────────────────────────────────────
function OfferItemsMobileInner() {
  const { id: quoteId, sectionId } = useParams();
  const router       = useRouter();
  const searchParams = useSearchParams();
  const autoTriggered = useRef(false);
  const t  = useTranslations('quotes');
  const tS = useTranslations('surveyDetail');
  const tM = useTranslations('mobilePods');
  const tc = useTranslations('common');
  const { currentUser, isDemoMode, userCurrency, quotes = [], refreshSupabaseData } = useApp();
  const quote = quotes.find(q => q.id === quoteId);
  const quoteTitle = quote?.title || '';
  const isReadOnly = !!quote?.is_read_only;
  const { openUpgrade } = useReadOnlyUpgrade();

  const p = (path) => isDemoMode ? `/demo${path}` : path;

  const [sectionName,  setSectionName]  = useState('');
  const [entries,      setEntries]      = useState([]);
  const [loading,      setLoading]      = useState(true);
  const [addSheet,     setAddSheet]     = useState(null);
  const [anySheet,     setAnySheet]     = useState(false);
  const [alertMsg,     setAlertMsg]     = useState('');
  const [aiStatus,      setAiStatus]      = useState('idle'); // idle|generating|done|error
  const [genError,      setGenError]      = useState('');
  const [promptOpen,      setPromptOpen]      = useState(false);
  const [promptText,      setPromptText]      = useState('');
  const [promptMicTrig,   setPromptMicTrig]   = useState(0);
  const [promptLabourOnly,setPromptLabourOnly]= useState(false);

  const refresh = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/quotes/${quoteId}/sections`);
      if (res.ok) {
        const data = await res.json();
        const sec  = (data.sections || []).find(s => s.id === sectionId);
        if (sec) { setSectionName(sec.name || ''); setEntries(sec.entries || []); }
      }
    } catch {}
  }, [quoteId, sectionId]);

  useEffect(() => {
    refresh().finally(() => setLoading(false));
  }, [refresh]);

  // Open add sheet immediately on mount if ?mode=add — data loads in background
  useEffect(() => {
    if (searchParams?.get('mode') === 'add' && !autoTriggered.current) {
      autoTriggered.current = true;
      setAddSheet({ mode: 'add' });
      setAnySheet(true);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const closeSheet = useCallback(() => {
    setAddSheet(null);
    setPromptOpen(false);
    setAnySheet(false);
  }, []);
  const openAdd  = ()      => { if (isReadOnly) { openUpgrade(); return; } setAddSheet({ mode: 'add' }); setAnySheet(true); };
  const openEdit = (entry) => { if (isReadOnly) { openUpgrade(); return; } setAddSheet({ mode: 'edit', entry }); setAnySheet(true); };

  const handleGenerateFromText = useCallback(async (text) => {
    if (!text.trim()) return;
    if (isReadOnly) { openUpgrade(); return; }
    setAiStatus('generating');
    setGenError('');
    setPromptOpen(false);
    setAnySheet(false);
    setPromptText('');
    try {
      const res = await apiFetch(`/api/quotes/${quoteId}/sections/${sectionId}/generate-entries`, { quiet: true,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript: text.trim(), labourOnly: promptLabourOnly }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || t('errorUnknown'));
      }
      const { entries: generated } = await res.json();
      if (generated?.length) {
        await Promise.allSettled(generated.map(e =>
          apiFetch(`/api/quotes/${quoteId}/entries`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              entry_type:                e.entry_type,
              work_description:          e.work_description,
              quantity:                  e.quantity,
              unit:                      e.unit,
              unit_price:                e.unit_price,
              amount_huf:                (e.quantity && e.unit_price) ? Math.round(e.quantity * e.unit_price) : (e.flat_amount || 0),
              notes:                     e.notes || null,
              pricing_product_id:        e.pricing_product_id        ?? null,
              pricing_product_name:      e.pricing_product_name      ?? null,
              pricing_product_url:       e.pricing_product_url       ?? null,
              pricing_product_image_url: e.pricing_product_image_url ?? null,
              quote_id:                  quoteId,
              section_id:                sectionId,
              user_id:                   currentUser?.id,
            }),
          })
        ));
      }
      await refresh();
      refreshSupabaseData?.();
      setAiStatus('done');
      setTimeout(() => setAiStatus('idle'), 3000);
    } catch (err) {
      setGenError(err.message || t('errorUnknown'));
      setAiStatus('error');
    }
  }, [quoteId, sectionId, isReadOnly, openUpgrade, t, refresh, refreshSupabaseData, currentUser]);

  // Mic inside the combined sheet appends to textarea
  const handlePromptTranscript = useCallback((text) => {
    setPromptText(prev => prev ? prev + ' ' + text : text);
  }, []);

  const handleSaveEntry = async (fields) => {
    if (isReadOnly) { openUpgrade(); throw new Error('read_only'); }
    try {
      if (addSheet?.mode === 'edit') {
        const res = await apiFetch(`/api/quotes/${quoteId}/entries/${addSheet.entry.id}`, {
          method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(fields),
        });
        if (!res.ok) { const d = await res.json().catch(() => ({})); throw new Error(d.error || t('errorUnknown')); }
      } else {
        const res = await apiFetch(`/api/quotes/${quoteId}/entries`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...fields, quote_id: quoteId, section_id: sectionId, user_id: currentUser?.id }),
        });
        if (!res.ok) { const d = await res.json().catch(() => ({})); throw new Error(d.error || t('errorUnknown')); }
      }
      await refresh();
      refreshSupabaseData?.();
    } catch (err) {
      setAlertMsg(err.message || t('errorUnknown'));
      throw err;
    }
  };

  const handleDeleteEntry = async () => {
    if (!addSheet?.entry?.id) return;
    const res = await apiFetch(`/api/quotes/${quoteId}/entries/${addSheet.entry.id}`, { method: 'DELETE' });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setAlertMsg(d.error || t('errorUnknown'));
      throw new Error(d.error || t('errorUnknown'));
    }
    await refresh();
    refreshSupabaseData?.();
  };

  const grouped = TYPE_ORDER
    .map(type => ({ type, items: entries.filter(e => e.entry_type === type) }))
    .filter(g => g.items.length > 0);

  const [openPods, setOpenPods] = useState(() =>
    Object.fromEntries(TYPE_ORDER.map(t => [t, true]))
  );
  const togglePod = (type) => setOpenPods(prev => ({ ...prev, [type]: !prev[type] }));

  const total = entries.reduce((s, e) => s + Number(e.amount_huf || 0), 0);

  const TYPE_LABELS = {
    material: tS('itemsTypeAnyag'), labour: tS('itemsTypeMunkadij'),
    equipment: tS('itemsTypeEszkozberles'), transport: tS('itemsTypeSzallitas'), other: tS('itemsTypeEgyeb'),
  };

  return (
    <div className="pod-screen-dark m-screen-2" style={{ background: OFFER_DEEP }}>


      <div className="m-scroll" style={{ boxSizing: 'border-box', paddingBottom: 'calc(env(safe-area-inset-bottom) + 120px)', background: 'var(--m-canvas)' }}>

        {alertMsg && (
          <div style={{ position: 'sticky', top: 0, zIndex: 15, padding: '10px 16px', background: '#FDECEC', display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ flex: 1, fontSize: 13, fontWeight: 700, color: '#B71C1C' }}>{alertMsg}</span>
            <button type="button" onClick={() => setAlertMsg('')} style={{ width: 32, height: 32, border: 0, borderRadius: 16, background: 'rgba(183,28,28,0.1)', color: '#B71C1C', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
            </button>
          </div>
        )}

        {/* Header */}
        <header style={{ position: 'relative', overflow: 'hidden', background: OFFER_BG, borderRadius: '0 0 32px 32px', padding: 'max(18px, env(safe-area-inset-top)) 16px 20px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <span aria-hidden="true" style={{ position: 'absolute', right: -90, top: -120, width: 300, height: 300, borderRadius: 150, background: 'rgba(255,255,255,0.10)', pointerEvents: 'none' }} />
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 12 }}>
            <button type="button" onClick={() => router.push(p(`/ajanlatok/${quoteId}`))} aria-label={t('back')}
              style={{ flexShrink: 0, width: 48, height: 48, borderRadius: 24, border: 0, background: 'rgba(255,255,255,0.18)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>
            </button>
            {quoteTitle && (
              <span style={{ flex: 1, fontSize: 14, fontWeight: 700, color: 'rgba(255,255,255,0.92)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {quoteTitle}
              </span>
            )}
          </div>
          <span style={{ position: 'relative', fontSize: 13, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.85)' }}>
            {t('items')}
          </span>
          <h1 style={{ position: 'relative', margin: 0, fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 30, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.1 }}>
            {loading
              ? <span style={{ background: 'rgba(255,255,255,0.15)', borderRadius: 8, display: 'block', height: 32, width: 180, animation: 'pulse 1.4s infinite' }} />
              : sectionName || '—'}
          </h1>
          {entries.length > 0 && (
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ height: 28, padding: '0 12px', borderRadius: 14, fontSize: 13, fontWeight: 700, background: 'rgba(255,255,255,0.22)', color: '#fff', display: 'inline-flex', alignItems: 'center' }}>
                {tM('roomItemsBtn', { count: entries.length })}
              </span>
              {total > 0 && (
                <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 20, fontWeight: 700, color: '#fff' }}>
                  {formatMoney(total, userCurrency)}
                </span>
              )}
            </div>
          )}
        </header>

        {/* Body */}
        <div style={{ padding: '16px 16px 0', display: 'flex', flexDirection: 'column', gap: 14 }}>

          {/* AI status bar */}
          {aiStatus !== 'idle' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ padding: '12px 16px', borderRadius: 20, background: aiStatus === 'error' ? '#FDECEC' : aiStatus === 'done' ? '#E7F4EC' : 'rgba(109,63,209,0.2)', border: `1px solid ${aiStatus === 'error' ? '#FECACA' : aiStatus === 'done' ? '#A7F3D0' : 'rgba(109,63,209,0.4)'}`, display: 'flex', alignItems: 'center', gap: 10 }}>
                {aiStatus === 'generating' && (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" style={{ animation: 'spin 1s linear infinite', flexShrink: 0, color: OFFER_BG }}>
                    <path d="M21 12a9 9 0 11-18 0 9 9 0 0118 0" opacity=".25"/><path d="M21 12a9 9 0 00-9-9"/>
                  </svg>
                )}
                {aiStatus === 'done' && (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#14532D" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}>
                    <path d="M5 12l5 5 9-10"/>
                  </svg>
                )}
                <span style={{ flex: 1, fontSize: 14, fontWeight: 700, color: aiStatus === 'error' ? '#B71C1C' : aiStatus === 'done' ? '#14532D' : '#EDE7FB' }}>
                  {aiStatus === 'generating' && tM('itemsAiWorking')}
                  {aiStatus === 'done'       && tM('itemsAiDone')}
                  {aiStatus === 'error'      && (genError || tM('itemsAiError'))}
                </span>
                {aiStatus === 'error' && (
                  <button type="button" onClick={() => setAiStatus('idle')} style={{ height: 36, padding: '0 12px', border: 0, borderRadius: 18, background: '#fff', color: '#B71C1C', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                    {tM('itemsRetry')}
                  </button>
                )}
              </div>
              {aiStatus === 'generating' && (
                <div style={{ background: '#FFF3E0', border: '1.5px solid #F59E0B', borderRadius: 16, padding: '14px 16px', display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#D97706" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0, marginTop: 1 }}>
                    <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
                    <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
                  </svg>
                  <span style={{ fontSize: 13, fontWeight: 600, color: '#78350F', lineHeight: 1.5 }}>{tM('aiDisclaimer')}</span>
                </div>
              )}
            </div>
          )}

          {grouped.map(({ type, items }) => {
            const m       = TYPE_META[type] || TYPE_META.other;
            const isOpen  = !!openPods[type];
            const subTotal = items.reduce((s, e) => s + Number(e.amount_huf || 0), 0);
            return (
              <section key={type} style={{ background: m.dark, borderRadius: 26, overflow: 'hidden', boxShadow: `inset 0 1px 0 rgba(255,255,255,0.12), 0 16px 26px -14px rgba(0,0,0,0.7)` }}>
                <button
                  type="button"
                  onClick={() => togglePod(type)}
                  aria-expanded={isOpen}
                  style={{ width: '100%', minHeight: 68, boxSizing: 'border-box', padding: '12px 16px', border: 0, background: 'transparent', textAlign: 'left', display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer' }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', height: 28, padding: '0 12px', borderRadius: 14, background: '#fff', color: '#1a1d23', fontSize: 13, fontWeight: 700, flexShrink: 0 }}>
                    {TYPE_LABELS[type]}
                  </span>
                  <span style={{ fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,0.7)', flexShrink: 0 }}>
                    {items.length}×
                  </span>
                  <span style={{ flex: 1 }} />
                  {subTotal > 0 && (
                    <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontWeight: 700, letterSpacing: '-0.01em', fontSize: 17, color: '#fff', flexShrink: 0 }}>
                      {formatMoney(subTotal, userCurrency)}
                    </span>
                  )}
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" style={{ flexShrink: 0, transition: 'transform .2s', transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}>
                    <path d="M6 9l6 6 6-6"/>
                  </svg>
                </button>
                {isOpen && (
                  <div style={{ margin: '0 10px 10px', borderRadius: 18, background: '#fff', overflow: 'hidden', padding: '0 12px 4px' }}>
                    {items.map(entry => (
                      <EntryRow key={entry.id} entry={entry} onEdit={openEdit} userCurrency={userCurrency} />
                    ))}
                  </div>
                )}
              </section>
            );
          })}
          {entries.length === 0 && !loading && (
            <div style={{ padding: '32px 16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, textAlign: 'center' }}>
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"/></svg>
              <span style={{ fontSize: 18, fontWeight: 700, color: '#fff' }}>{t('noItems')}</span>
              <span style={{ fontSize: 14, fontWeight: 500, color: 'rgba(255,255,255,0.65)' }}>{t('entryItem')}</span>
            </div>
          )}
        </div>
      </div>

      {/* Bottom action bar */}
      {!anySheet && (
        <div style={{ position: 'fixed', zIndex: 20, left: 0, right: 0, bottom: 0, boxSizing: 'border-box', padding: `24px 16px calc(16px + env(safe-area-inset-bottom))`, background: `linear-gradient(to top, ${OFFER_DEEP} 65%, rgba(0,0,0,0))`, display: 'flex', gap: 10 }}>
          {/* Combined text + mic button — opens the "Munkák leírása" sheet */}
          <button
            type="button"
            onClick={() => { if (isReadOnly) { openUpgrade(); return; } setPromptOpen(true); setAnySheet(true); }}
            disabled={aiStatus === 'generating'}
            style={{ flex: 1, height: 60, border: 0, borderRadius: 30, background: '#fff', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, cursor: aiStatus === 'generating' ? 'default' : 'pointer', boxShadow: '0 10px 22px -10px rgba(14,17,22,0.4)', opacity: aiStatus === 'generating' ? 0.5 : 1, fontSize: 15, fontWeight: 700 }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/><path d="M19 10v2a7 7 0 01-14 0v-2M12 19v4M8 23h8"/></svg>
            {tM('roomDescribeWork')}
          </button>
          {/* Manual add button */}
          <button
            type="button"
            onClick={openAdd}
            aria-label={tS('itemsAddBtn')}
            style={{ flexShrink: 0, width: 60, height: 60, border: 0, borderRadius: 30, background: OFFER_BG, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxShadow: '0 10px 22px -10px rgba(109,63,209,0.6)' }}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
          </button>
        </div>
      )}

      {/* Add / Edit sheet */}
      {addSheet && (
        <OfferItemSheet
          initial={addSheet.mode === 'edit' ? addSheet.entry : (addSheet.prefill || null)}
          onSave={handleSaveEntry}
          onDelete={handleDeleteEntry}
          onClose={closeSheet}
          t={t} tS={tS} tc={tc}
          userCurrency={userCurrency}
        />
      )}

      {/* AI generating overlay — full-screen, non-dismissable */}
      {aiStatus === 'generating' && (
        <Sheet ariaLabel={tM('itemsAiWorking')} height="88svh" zIndex={300}>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 28, padding: '0 24px' }}>
            <div style={{ position: 'relative', width: 100, height: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: 'rgba(109,63,209,0.15)', animation: 'ai-ring 1.6s ease-in-out infinite' }} />
              <div style={{ width: 72, height: 72, borderRadius: '50%', background: OFFER_BG, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/></svg>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, textAlign: 'center' }}>
              <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 26, fontWeight: 700, color: '#0E1116', lineHeight: 1.1 }}>
                {tM('itemsAiWorking')}
              </span>
              <div style={{ background: '#FFF3E0', border: '1.5px solid #F59E0B', borderRadius: 16, padding: '14px 16px', display: 'flex', gap: 12, alignItems: 'flex-start', maxWidth: 320, width: '100%', boxSizing: 'border-box' }}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#D97706" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0, marginTop: 1 }}>
                  <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
                  <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
                </svg>
                <span style={{ fontSize: 13, fontWeight: 600, color: '#78350F', lineHeight: 1.5, textAlign: 'left' }}>{tM('aiDisclaimer')}</span>
              </div>
            </div>
          </div>
          <style>{`@keyframes ai-ring{0%,100%{transform:scale(1);opacity:.6}50%{transform:scale(1.35);opacity:.15}}`}</style>
        </Sheet>
      )}

      {/* Combined text + mic sheet — "Munkák leírása" */}
      {promptOpen && (
        <Sheet
          onClose={closeSheet}
          ariaLabel={tM('roomDescribeWork')}
          maxHeight="92svh"
          footer={
            <button
              type="button"
              onClick={() => handleGenerateFromText(promptText)}
              disabled={!promptText.trim()}
              style={{ width: '100%', height: 60, border: 0, borderRadius: 30, background: promptText.trim() ? OFFER_BG : '#B9B5AA', color: '#fff', fontSize: 17, fontWeight: 700, cursor: promptText.trim() ? 'pointer' : 'default', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/></svg>
              {tM('itemsTextGenerateBtn')}
            </button>
          }
        >
          <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700, color: '#0E1116' }}>
            {tM('roomDescribeWork')}
          </span>
          <span style={{ fontSize: 14, color: '#5A5F68', lineHeight: 1.5 }}>
            {tM('itemsTextInputPlaceholder')}
          </span>
          <div style={{ position: 'relative' }}>
            <textarea maxLength={LIMIT.prompt}
              autoFocus
              value={promptText}
              onChange={e => setPromptText(e.target.value)}
              placeholder={tM('itemsTextInputPlaceholder')}
              style={{ width: '100%', boxSizing: 'border-box', padding: '16px 64px 16px 18px', borderRadius: 18, border: 0, background: '#fff', fontSize: 16, fontWeight: 500, color: '#0E1116', lineHeight: 1.65, resize: 'none', outline: 'none', fontFamily: "'Plus Jakarta Sans', sans-serif", minHeight: 'calc(var(--vvh, 92svh) - 340px)', boxShadow: '0 1px 0 rgba(14,17,22,0.05), 0 8px 16px -12px rgba(14,17,22,0.4)' }}
            />
            <button
              type="button"
              onClick={() => setPromptMicTrig(c => c + 1)}
              aria-label={tM('itemsDictateBtn')}
              style={{ position: 'absolute', right: 10, bottom: 10, width: 44, height: 44, border: 0, borderRadius: 22, background: OFFER_BG, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/><path d="M19 10v2a7 7 0 01-14 0v-2M12 19v4M8 23h8"/></svg>
            </button>
          </div>
          <AudioRecorder
            hideTriggerButton
            externalTrigger={promptMicTrig}
            onTranscript={handlePromptTranscript}
            onError={() => {}}
            hint={sectionName ? `Ez a „${sectionName}" szakasz tételeinek felvétele.` : undefined}
          />
          <button
            type="button"
            onClick={() => setPromptLabourOnly(p => !p)}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', border: 0, background: 'transparent', padding: 0, cursor: 'pointer', textAlign: 'left' }}
          >
            <span style={{ fontSize: 14, fontWeight: 700, color: '#0E1116' }}>
              {promptLabourOnly ? tM('labourOnlyLabel') : tM('labourAndMaterialLabel')}
            </span>
            <div style={{ width: 48, height: 28, borderRadius: 14, background: promptLabourOnly ? OFFER_BG : '#D1D5DB', flexShrink: 0, position: 'relative', transition: 'background 0.2s' }}>
              <div style={{ position: 'absolute', top: 4, left: promptLabourOnly ? 24 : 4, width: 20, height: 20, borderRadius: 10, background: '#fff', transition: 'left 0.2s', boxShadow: '0 1px 3px rgba(0,0,0,0.25)' }} />
            </div>
          </button>
        </Sheet>
      )}

      <style>{`@keyframes pulse{0%,100%{opacity:1}50%{opacity:.5}} @keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}

export default function OfferItemsMobile() {
  return <ReadOnlyUpgradeMobileProvider><OfferItemsMobileInner /></ReadOnlyUpgradeMobileProvider>;
}
