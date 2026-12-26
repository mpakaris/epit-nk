'use client';

import { useState } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import { UNIT_I18N } from '@/lib/constants';
import { TEMPLATE_SECTIONS, getSectionName } from '@/lib/templateSections';
import Sheet from '@/components/mobile/Sheet';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';
import { TYPE_META_FORM, ENTRY_TYPE_LABEL_KEY, ALL_UNITS } from '@/lib/templateStyles';
import DecimalInput from '@/components/DecimalInput';
import { HEADER_BG, FLD } from './sablonShared';

export const ENTRY_TYPES = ['labour', 'material', 'other'];

export function EntrySheet({ initial, defaultSection = 'fo_munka', onSave, onSaveAndNext, onDelete, onClose, t }) {
  const tS     = useTranslations('surveyDetail');
  const locale = useLocale();
  const isEdit = !!initial;
  const [type,          setType]          = useState(initial?.entry_type || 'labour');
  const [desc,          setDesc]          = useState(initial?.name || '');
  const [qty,           setQty]           = useState(initial?.qty_rate != null ? initial.qty_rate : 1);
  const [unit,          setUnit]          = useState(initial?.unit || 'm²');
  const [unitPrice,     setUnitPrice]     = useState(initial?.suggested_price_huf != null ? String(initial.suggested_price_huf) : '');
  const [section,       setSection]       = useState(initial?.section || defaultSection);
  const [saving,           setSaving]           = useState(false);
  const [deleting,         setDeleting]         = useState(false);
  const [linkedProductId,  setLinkedProductId]  = useState(initial?.pricing_product_id  || null);
  const [linkedProductName,setLinkedProductName]= useState(initial?.pricing_product_name || null);
  const [showProductPicker,setShowProductPicker]= useState(false);
  const [productQuery,     setProductQuery]     = useState('');
  const [productResults,   setProductResults]   = useState([]);
  const [productSearching, setProductSearching] = useState(false);
  const [filterSources,    setFilterSources]    = useState([]); // empty = show all
  const [availableSources, setAvailableSources] = useState([]); // derived once per result-set, never cleared during re-search

  const amount  = Math.round((qty || 0) * (parseFloat(unitPrice) || 0));
  const canSave = !saving && desc.trim().length > 0;

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      await onSave({ name: desc.trim(), entry_type: type, qty_rate: qty || 1, unit, suggested_price_huf: parseFloat(unitPrice) || null, section, pricing_product_id: linkedProductId || null, pricing_product_name: linkedProductName || null });
      onClose();
    } catch {}
    setSaving(false);
  };

  const handleSaveAndNext = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      await onSaveAndNext({ name: desc.trim(), entry_type: type, qty_rate: qty || 1, unit, suggested_price_huf: parseFloat(unitPrice) || null, section, pricing_product_id: linkedProductId || null, pricing_product_name: linkedProductName || null });
      setDesc(''); setQty(1); setUnitPrice(''); setLinkedProductId(null); setLinkedProductName(null);
    } catch {}
    setSaving(false);
  };

  const handleDelete = async () => {
    setDeleting(true);
    try { await onDelete(); onClose(); } catch {}
    setDeleting(false);
  };

  return (
    <Sheet
      onClose={onClose}
      ariaLabel={isEdit ? t('formEditTitle') : t('formCreateTitle')}
      maxHeight="94svh"
      zIndex={411}
      gap={12}
      footer={
        isEdit ? (
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" onClick={handleDelete} disabled={deleting} aria-label={t('formDeleteEntry')}
              style={{ flex: 2, height: 60, border: 0, borderRadius: 30, background: '#7F1D1D', color: '#fff',
                display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: deleting ? 'default' : 'pointer', opacity: deleting ? 0.6 : 1, flexShrink: 0 }}>
              {deleting ? (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" style={{ animation: 'spin 1s linear infinite' }}>
                  <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
                </svg>
              ) : (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                  <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/>
                  <path d="M10 11v6M14 11v6"/>
                </svg>
              )}
            </button>
            <button type="button" onClick={handleSave} disabled={!canSave}
              style={{ flex: 10, height: 60, border: 0, borderRadius: 30, background: canSave ? '#1E293B' : '#B9B5AA', color: '#fff', fontSize: 17, fontWeight: 700, cursor: canSave ? 'pointer' : 'default' }}>
              {saving ? t('formSaving') : t('formSaveBtn')}
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" onClick={handleSaveAndNext} disabled={!canSave}
              style={{ flex: 6, height: 60, border: 0, borderRadius: 30, background: canSave ? '#F1F1F3' : '#E8E5DF', color: canSave ? '#0E1116' : '#B0ADA6', fontSize: 15, fontWeight: 700, cursor: canSave ? 'pointer' : 'default' }}>
              {t('formAddBtn')}
            </button>
            <button type="button" onClick={handleSave} disabled={!canSave}
              style={{ flex: 6, height: 60, border: 0, borderRadius: 30, background: canSave ? '#1E293B' : '#B9B5AA', color: '#fff', fontSize: 15, fontWeight: 700, cursor: canSave ? 'pointer' : 'default' }}>
              {saving ? t('formSaving') : t('formSaveBtn')}
            </button>
          </div>
        )
      }
    >
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 23, fontWeight: 700, color: '#0E1116' }}>
          {isEdit ? t('entryEditTitle') : t('entryCreateTitle')}
        </span>
        <button type="button" onClick={onClose} style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: '#EFEDE6', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
        </button>
      </div>

      {/* Type grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
        {ENTRY_TYPES.map(tp => {
          const m  = TYPE_META_FORM[tp];
          const on = type === tp;
          return (
            <button key={tp} type="button" onClick={() => setType(tp)}
              style={{ height: 44, border: 0, borderRadius: 22, background: on ? m.dark : '#fff', color: on ? '#fff' : '#5A5F68', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
              {t(ENTRY_TYPE_LABEL_KEY[tp])}
            </button>
          );
        })}
      </div>

      {/* Description */}
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{t('formEntryNameLabel')}</span>
        <input maxLength={LIMIT.line} autoFocus={!isEdit} style={FLD} value={desc} onChange={e => setDesc(e.target.value)} placeholder={t('formEntryNamePlaceholder')} />
      </label>

      {/* Section picker */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{t('entrySection')}</span>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
          {TEMPLATE_SECTIONS.map(sec => {
            const isActive = section === sec.key;
            return (
              <button key={sec.key} type="button" onClick={() => setSection(sec.key)}
                style={{ height: 36, padding: '0 8px', border: 0, borderRadius: 18, background: isActive ? sec.color : '#F1F1F3', color: isActive ? sec.fg : '#5A5F68', fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', transition: 'background 0.15s, color 0.15s' }}>
                {getSectionName({ section_names: {} }, sec.key, locale)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Qty stepper + unit chips */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{t('formEntryQtyLabel')}</span>
        <div style={{ display: 'grid', gridTemplateColumns: '4fr 8fr', gap: 12, alignItems: 'center' }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
            <button type="button" onClick={() => setQty(q => q + 1)} aria-label="+1"
              style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: HEADER_BG, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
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
                style={{ height: 44, padding: '0 14px', border: `1.5px solid ${unit === u ? HEADER_BG : '#D5D2C8'}`, borderRadius: 22, background: unit === u ? '#E8E5DF' : '#fff', color: unit === u ? HEADER_BG : '#4A4F57', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                {UNIT_I18N[u] ? tS(UNIT_I18N[u]) : u}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Unit price + Total */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{t('formEntryPrice')}</span>
          <div style={{ position: 'relative' }}>
            <input type="number" inputMode="numeric" min="0" value={unitPrice} onChange={e => setUnitPrice(e.target.value)} placeholder="0"
              style={{ ...FLD, paddingRight: 42 }} />
            <span style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 11, fontWeight: 700, color: '#8A8F97', pointerEvents: 'none' }}>Ft</span>
          </div>
        </label>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{t('formEntryTotal')}</span>
          <div style={{ position: 'relative', height: 56, borderRadius: 18, background: amount > 0 ? '#E8E5DF' : '#F7F5EF', display: 'flex', alignItems: 'center', paddingLeft: 14, paddingRight: 42, boxSizing: 'border-box' }}>
            <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: amount > 0 ? 18 : 15, fontWeight: 700, letterSpacing: '-0.02em', color: amount > 0 ? HEADER_BG : '#B0ADA6', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {amount > 0 ? amount.toLocaleString('hu-HU') : '0'}
            </span>
            <span style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 11, fontWeight: 700, color: amount > 0 ? '#5A5F68' : '#B0ADA6', pointerEvents: 'none' }}>Ft</span>
          </div>
        </div>
      </div>

      {/* Product picker — material only */}
      {type === 'material' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {linkedProductId ? (
            <div style={{ background: '#EEF2FF', borderRadius: 14, padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#3B5BDB', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 2 }}>{t('productLinkedLabel')}</div>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#1E3A5F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{linkedProductName}</div>
              </div>
              {/* Swap — open picker to find alternative (keeps current link until new one selected) */}
              <button type="button"
                onClick={() => {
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
                  })
                      .catch(() => {}).finally(() => setProductSearching(false));
                  }
                }}
                style={{ width: 34, height: 34, border: 0, borderRadius: 17, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}
                title="Csere">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#3B5BDB" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>
                </svg>
              </button>
              {/* Remove — clears the link entirely */}
              <button type="button" onClick={() => { setLinkedProductId(null); setLinkedProductName(null); }}
                style={{ width: 34, height: 34, border: 0, borderRadius: 17, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}
                title={t('productUnlink')}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#B71C1C" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => {
                const q = desc.trim();
                setProductQuery(q);
                setProductResults([]);
                setFilterSources([]);
                setShowProductPicker(true);
                // auto-search with item name on open
                if (q.length >= 2) {
                  setProductSearching(true);
                  apiFetch(`/api/sablonok/product-search?q=${encodeURIComponent(q)}`)
                    .then(r => r.json()).then(d => {
                    const prods = d.products || [];
                    setProductResults(prods);
                    const srcs = [...new Map(prods.filter(p => p.pricing_sources?.slug).map(p => [p.pricing_sources.slug, p.pricing_sources.name])).entries()].map(([slug, name]) => ({ slug, name }));
                    if (srcs.length >= 2) setAvailableSources(srcs);
                  })
                    .catch(() => {}).finally(() => setProductSearching(false));
                }
              }}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, height: 44, padding: '0 16px', border: '1.5px solid #D5D2C8', borderRadius: 22, background: '#fff', color: '#5A5F68', fontSize: 14, fontWeight: 700, cursor: 'pointer', width: '100%' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/></svg>
              {t('searchProductBtn')}
            </button>
          )}
        </div>
      )}

      {/* Product picker sheet — height (not maxHeight) locks panel size regardless of content */}
      {showProductPicker && (
        <Sheet
          title={t('productPickerTitle')}
          onClose={() => setShowProductPicker(false)}
          height="92%"
          maxHeight="94svh"
          zIndex={420}
          gap={12}
        >
          <style>{`@keyframes shimmer { 0%{opacity:.45} 60%{opacity:1} 100%{opacity:.45} }`}</style>

          {/* Sticky search input + chips — stays pinned to top while results scroll */}
          <div style={{ position: 'sticky', top: 0, zIndex: 2, background: 'var(--m-sheet, #F5F5F5)', paddingBottom: 4, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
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
              placeholder={t('productPickerPlaceholder')}
              style={{ ...FLD, fontSize: 15 }}
            />

            {/* Store filter chips — stable: derived once per result-set, not on every render */}
            {availableSources.length >= 2 && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button type="button" onClick={() => setFilterSources([])}
                  style={{ height: 30, padding: '0 12px', border: 0, borderRadius: 15, fontSize: 12, fontWeight: 700, cursor: 'pointer',
                    background: filterSources.length === 0 ? '#0E1116' : '#F1F1F3',
                    color:      filterSources.length === 0 ? '#fff' : '#5A5F68' }}>
                  Mind
                </button>
                {availableSources.map(s => (
                  <button key={s.slug} type="button" onClick={() => setFilterSources(prev =>
                    prev.includes(s.slug) ? prev.filter(x => x !== s.slug) : [...prev, s.slug]
                  )}
                    style={{ height: 30, padding: '0 12px', border: 0, borderRadius: 15, fontSize: 12, fontWeight: 700, cursor: 'pointer',
                      background: filterSources.includes(s.slug) ? '#0E1116' : '#F1F1F3',
                      color:      filterSources.includes(s.slug) ? '#fff' : '#5A5F68' }}>
                    {s.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Skeleton cards — shown whenever there are no real results (initial, searching, or empty) */}
          {productResults.length === 0 && [0,1,2,3,4,5,6].map(i => (
            <div key={i} style={{ display: 'flex', borderRadius: 16, overflow: 'hidden', background: '#fff', boxShadow: '0 2px 8px -3px rgba(0,0,0,0.1)', flexShrink: 0, animation: `shimmer 1.6s ease-in-out ${i*0.12}s infinite` }}>
              <div style={{ width: 68, minHeight: 68, background: '#EDEBE5', flexShrink: 0 }} />
              <div style={{ flex: 1, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 7, justifyContent: 'center' }}>
                <div style={{ height: 11, borderRadius: 6, background: '#EDEBE5', width: `${55 + (i * 7) % 30}%` }} />
                <div style={{ height: 9, borderRadius: 5, background: '#F1F1F3', width: `${35 + (i * 11) % 25}%` }} />
              </div>
              <div style={{ width: 60, padding: '12px 10px', display: 'flex', flexDirection: 'column', gap: 5, justifyContent: 'center', alignItems: 'flex-end' }}>
                <div style={{ height: 11, borderRadius: 6, background: '#EDEBE5', width: 44 }} />
                <div style={{ height: 9, borderRadius: 5, background: '#F1F1F3', width: 28 }} />
              </div>
            </div>
          ))}

          {!productSearching && productQuery.length >= 2 && productResults.length === 0 && (
            <div style={{ fontSize: 13, color: '#8A8F97', flexShrink: 0, textAlign: 'center', padding: '8px 0' }}>{t('productPickerEmpty')}</div>
          )}

          {!productSearching && (filterSources.length > 0 ? productResults.filter(p => filterSources.includes(p.pricing_sources?.slug)) : productResults).map(p => {
            const selectProduct = () => {
              setLinkedProductId(p.id);
              setLinkedProductName(`${p.name}${p.brand ? ` (${p.brand})` : ''}`);
              if (p.price_brutto) setUnitPrice(String(p.price_brutto));
              setShowProductPicker(false);
            };
            return (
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
                <button type="button" onClick={selectProduct}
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
            );
          })}
        </Sheet>
      )}
    </Sheet>
  );
}
