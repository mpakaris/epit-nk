'use client';

import { useState, useEffect } from 'react';
import { UNIT_I18N } from '@/lib/constants';
import Sheet from '@/components/mobile/Sheet';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';
import { TYPE_META } from '@/components/mobile/itemTypeUi';
import DecimalInput from '@/components/DecimalInput';

export const OFFER_BG   = '#6D3FD1';

export const OFFER_INK  = '#4A2796';

export const TYPE_ORDER = ['material', 'labour', 'equipment', 'transport', 'other'];

export const ALL_UNITS = ['m²', 'm', 'fm', 'db', 'kg', 'l', 'zsák', 'csomag', 'm³', 'nap', 'h', 'km'];

export const DEFAULT_UNIT = 'db';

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
            <DecimalInput value={qty} onValue={setQty}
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
