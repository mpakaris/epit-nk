'use client';

import { useState } from 'react';
import { UNIT_I18N } from '@/lib/constants';
import Sheet from '@/components/mobile/Sheet';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';
import { TYPE_META } from '@/components/mobile/itemTypeUi';
import DecimalInput from '@/components/DecimalInput';
import { SURVEY_BG } from './surveyItemShared';

export const SURVEY_INK  = '#0A5C53';

export const TYPE_ORDER = ['material', 'labour', 'equipment', 'transport', 'other'];

export const UNITS_BY_TYPE = {
  material:  ['m²', 'm', 'fm', 'db', 'kg', 'l', 'zsák', 'csomag', 'm³'],
  labour:    ['m²', 'm', 'fm', 'db', 'nap', 'h'],
  equipment: ['nap', 'db', 'h'],
  transport: ['db', 'km', 'nap'],
  other:     ['db', 'h', 'nap', 'm²'],
};

export const DEFAULT_UNIT = { material: 'm²', labour: 'm²', equipment: 'nap', transport: 'db', other: 'db' };

export function ItemSheet({ initial, entryId, surveyId, onSave, onDelete, onClose, tS, tM, tc }) {
  const isEdit = !!initial?.id;
  const [type,  setType]  = useState(initial?.entry_type || 'material');
  const [desc,  setDesc]  = useState(initial?.description || '');
  const [qty,   setQty]   = useState(initial?.quantity != null ? initial.quantity : 0);
  const [unit,  setUnit]  = useState(initial?.unit || DEFAULT_UNIT['material']);
  const [notes, setNotes] = useState(initial?.notes || '');
  const [saving,   setSaving]   = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Product link state (material only)
  const [linkedProductId,    setLinkedProductId]    = useState(initial?.pricing_product_id        || null);
  const [linkedProductName,  setLinkedProductName]  = useState(initial?.pricing_product_name      || null);
  const [linkedProductUrl,   setLinkedProductUrl]   = useState(initial?.pricing_product_url       || null);
  const [linkedProductImage, setLinkedProductImage] = useState(initial?.pricing_product_image_url || null);
  const [showProductPicker,  setShowProductPicker]  = useState(false);
  const [productQuery,       setProductQuery]       = useState('');
  const [productResults,     setProductResults]     = useState([]);
  const [productSearching,   setProductSearching]   = useState(false);

  // Labour / equipment unit price — pre-filled from labour_rates if no existing value
  const [unitPrice, setUnitPrice] = useState(
    initial?.suggested_unit_price_huf != null ? String(Math.round(initial.suggested_unit_price_huf)) : ''
  );
  const labourTotal = Math.round((qty || 0) * (parseFloat(unitPrice) || 0));

  const canSave = !saving && !!desc.trim();

  const TYPE_LABELS = {
    material:  tS('itemsTypeAnyag'),
    labour:    tS('itemsTypeMunkadij'),
    equipment: tS('itemsTypeEszkozberles'),
    transport: tS('itemsTypeSzallitas'),
    other:     tS('itemsTypeEgyeb'),
  };

  const handleTypeChange = (t) => { setType(t); if (!isEdit) setUnit(DEFAULT_UNIT[t]); };

  const buildFields = () => {
    const isLabour = type !== 'material';
    const up = parseFloat(unitPrice) || null;
    return {
      description:               desc.trim(),
      entry_type:                type,
      quantity:                  qty || null,
      unit:                      unit || null,
      notes:                     notes.trim() || null,
      // Labour/equipment: user-entered unit price
      ...(isLabour && {
        suggested_unit_price_huf: up,
        suggested_price_huf:      up && qty ? Math.round(qty * up) : null,
        is_price_estimated:       false,
      }),
      // Material: product link + price from selected product
      ...(!isLabour && {
        pricing_product_id:        linkedProductId   || null,
        pricing_product_name:      linkedProductName || null,
        pricing_product_url:       linkedProductUrl  || null,
        pricing_product_image_url: linkedProductImage || null,
        ...(linkedProductId && up && {
          suggested_unit_price_huf: up,
          suggested_price_huf:      qty ? Math.round(qty * up) : null,
          is_price_estimated:       true,
        }),
      }),
    };
  };

  const openProductPicker = () => {
    const q = desc.trim();
    setProductQuery(q);
    setProductResults([]);
    setShowProductPicker(true);
    if (q.length >= 2) {
      setProductSearching(true);
      apiFetch(`/api/sablonok/product-search?q=${encodeURIComponent(q)}`)
        .then(r => r.json()).then(d => setProductResults(d.products || []))
        .catch(() => {}).finally(() => setProductSearching(false));
    }
  };

  const handleSave = async () => {
    if (!desc.trim()) return;
    setSaving(true);
    try {
      await onSave(buildFields());
      onClose();
    } catch {}
    setSaving(false);
  };

  const handleSaveAndNext = async () => {
    if (!desc.trim()) return;
    setSaving(true);
    try {
      await onSave(buildFields());
      setDesc('');
      setQty(0);
      setNotes('');
    } catch {}
    setSaving(false);
  };

  const handleDelete = async () => {
    setDeleting(true);
    try { await onDelete(); onClose(); } catch {}
    setDeleting(false);
  };

  const FLD = { height: 56, border: 0, borderRadius: 18, background: '#fff', padding: '0 16px', fontSize: 17, fontWeight: 500, color: '#0E1116', boxShadow: '0 1px 0 rgba(14,17,22,0.05),0 8px 16px -12px rgba(14,17,22,0.4)', width: '100%', boxSizing: 'border-box', outline: 'none', fontFamily: "'Plus Jakarta Sans', sans-serif" };
  const units = UNITS_BY_TYPE[type] || UNITS_BY_TYPE.other;

  return (
    <Sheet
      onClose={onClose}
      ariaLabel={isEdit ? tM('itemsEditSheetTitle') : tM('itemsManualSheetTitle')}
      maxHeight="94svh"
      footer={
        isEdit ? (
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              aria-label={tS('itemsDeleteBtn')}
              style={{ flex: 2, height: 60, border: 0, borderRadius: 30, background: '#FDECEC', color: '#B71C1C', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
            >
              {deleting
                ? <span style={{ fontSize: 16 }}>…</span>
                : <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg>
              }
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={!canSave}
              style={{ flex: 10, height: 60, border: 0, borderRadius: 30, background: canSave ? SURVEY_BG : '#B9B5AA', color: '#fff', fontSize: 17, fontWeight: 700, cursor: canSave ? 'pointer' : 'default' }}
            >
              {saving ? tS('itemsSavingBtn') : tS('itemsModifyBtn')}
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || !desc.trim()}
              style={{ height: 60, border: 0, borderRadius: 30, background: '#0E1116', color: '#fff', fontSize: 17, fontWeight: 700, cursor: 'pointer', opacity: saving || !desc.trim() ? 0.6 : 1, width: '100%' }}
            >
              {saving ? tS('itemsSavingBtn') : tS('itemsAddNewBtn')}
            </button>
            <button
              type="button"
              onClick={handleSaveAndNext}
              disabled={saving || !desc.trim()}
              style={{ height: 54, border: 0, borderRadius: 27, background: '#F1F1F3', color: '#0E1116', fontSize: 16, fontWeight: 700, cursor: 'pointer', opacity: saving || !desc.trim() ? 0.5 : 1, width: '100%' }}
            >
              {tS('itemsAddAndNext')}
            </button>
          </>
        )
      }
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 23, fontWeight: 700, color: '#0E1116' }}>
          {isEdit ? tM('itemsEditSheetTitle') : tM('itemsManualSheetTitle')}
        </span>
        <button type="button" onClick={onClose} aria-label={tc('close')} style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: '#EFEDE6', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
        </button>
      </div>

      {/* Type grid — 3 + 2 */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
        {TYPE_ORDER.map(t => {
          const m = TYPE_META[t] || TYPE_META.other;
          const active = type === t;
          return (
            <button
              key={t}
              type="button"
              onClick={() => handleTypeChange(t)}
              style={{ height: 44, border: 0, borderRadius: 22, background: active ? m.dark : '#fff', color: active ? '#fff' : '#5A5F68', fontSize: 13, fontWeight: 700, cursor: 'pointer', width: '100%' }}
            >
              {TYPE_LABELS[t]}
            </button>
          );
        })}
      </div>

      {/* Description */}
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{tS('itemsDescLabel')}</span>
        <input maxLength={LIMIT.line}
          autoFocus={!isEdit}
          style={FLD}
          value={desc}
          onChange={e => setDesc(e.target.value)}
          placeholder={tS(`itemsPlaceholder${type.charAt(0).toUpperCase() + type.slice(1)}`)}
        />
      </label>

      {/* Qty stepper + unit chips */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{tS('itemsQtyLabel')}</span>
        <div style={{ display: 'grid', gridTemplateColumns: '4fr 8fr', gap: 12, alignItems: 'center' }}>
          {/* Counter — vertical */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, flexShrink: 0 }}>
            <button type="button" onClick={() => setQty(q => q + 1)} aria-label="+1" style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: SURVEY_BG, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
            </button>
            <DecimalInput value={qty} onValue={setQty}
              style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 26, fontWeight: 700, width: 44, textAlign: 'center', border: 0, background: 'transparent', outline: 'none', color: '#0E1116', padding: '10px 0' }} />
            <button type="button" onClick={() => setQty(q => Math.max(0, q - 1))} aria-label="-1" style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: '#F1F1F3', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14"/></svg>
            </button>
          </div>
          {/* Unit chips — wrap freely */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {units.map(u => (
              <button key={u} type="button" onClick={() => setUnit(u)} style={{ height: 44, padding: '0 14px', border: `1.5px solid ${unit === u ? '#0A7F72' : '#D5D2C8'}`, borderRadius: 22, background: unit === u ? '#D9F2EE' : '#fff', color: unit === u ? '#0A5C53' : '#4A4F57', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                {UNIT_I18N[u] ? tS(UNIT_I18N[u]) : u}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Unit price — labour / equipment only */}
      {type !== 'material' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{tM('itemUnitPriceLabel')}</span>
            <div style={{ position: 'relative' }}>
              <input
                type="number"
                inputMode="numeric"
                min="0"
                value={unitPrice}
                onChange={e => setUnitPrice(e.target.value)}
                onFocus={e => e.target.select()}
                placeholder="0"
                style={{ ...FLD, paddingRight: 36 }}
              />
              <span style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 11, fontWeight: 700, color: '#8A8F97', pointerEvents: 'none' }}>Ft</span>
            </div>
          </label>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{tM('itemTotalLabel')}</span>
            <div style={{ position: 'relative', height: 56, borderRadius: 18, background: labourTotal > 0 ? '#D9F2EE' : '#F7F5EF', display: 'flex', alignItems: 'center', paddingLeft: 14, paddingRight: 36, boxSizing: 'border-box' }}>
              <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: labourTotal > 0 ? 18 : 15, fontWeight: 700, letterSpacing: '-0.02em', color: labourTotal > 0 ? SURVEY_BG : '#B0ADA6', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {labourTotal > 0 ? labourTotal.toLocaleString('hu-HU') : '0'}
              </span>
              <span style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 11, fontWeight: 700, color: labourTotal > 0 ? SURVEY_INK : '#B0ADA6', pointerEvents: 'none' }}>Ft</span>
            </div>
          </div>
        </div>
      )}

      {/* Notes */}
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{tS('itemsNotesLabel')}</span>
        <input maxLength={LIMIT.line} style={{ ...FLD, height: 48, fontSize: 15 }} value={notes} onChange={e => setNotes(e.target.value)} placeholder={tS('itemsNotesPlaceholder')} />
      </label>

      {/* Product link — only shown for material items */}
      {type === 'material' && (
        <div style={{ borderRadius: 18, background: '#F7F5EF', overflow: 'hidden' }}>
          {linkedProductId ? (
            <>
              <a
                href={linkedProductUrl || undefined}
                target="_blank"
                rel="noopener noreferrer"
                onClick={e => { if (!linkedProductUrl) e.preventDefault(); }}
                style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', textDecoration: 'none', cursor: linkedProductUrl ? 'pointer' : 'default' }}
              >
                {linkedProductImage ? (
                  <img src={linkedProductImage} alt={linkedProductName || ''} style={{ width: 44, height: 44, borderRadius: 8, objectFit: 'cover', flexShrink: 0 }} />
                ) : (
                  <div style={{ width: 44, height: 44, borderRadius: 8, background: '#D9F2EE', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={SURVEY_BG} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2z"/><path d="M16 3H8l-2 4h12z"/></svg>
                  </div>
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: SURVEY_BG, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 1 }}>{tM('itemLinkedProduct')}</div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#0E1116', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{linkedProductName}</div>
                </div>
                {linkedProductUrl && <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke={SURVEY_BG} strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" style={{ flexShrink: 0 }}><path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6M15 3h6v6M10 14L21 3"/></svg>}
              </a>
              <div style={{ display: 'flex', gap: 6, padding: '0 10px 10px' }}>
                <button type="button" onClick={openProductPicker}
                  style={{ flex: 1, height: 32, border: 0, borderRadius: 16, background: '#fff', color: SURVEY_BG, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                  {tM('itemSwapProduct')}
                </button>
                <button type="button" onClick={() => { setLinkedProductId(null); setLinkedProductName(null); setLinkedProductImage(null); setLinkedProductUrl(null); }}
                  style={{ flex: 1, height: 32, border: 0, borderRadius: 16, background: '#fff', color: '#B71C1C', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                  {tM('itemUnlinkProduct')}
                </button>
              </div>
            </>
          ) : (
            <button type="button" onClick={openProductPicker}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, height: 44, width: '100%', border: 0, background: 'transparent', color: '#5A5F68', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/></svg>
              {tM('itemSearchProduct')}
            </button>
          )}
        </div>
      )}

      {/* Product picker sheet */}
      {showProductPicker && (
        <Sheet title={tM('itemProductPickerTitle')} onClose={() => setShowProductPicker(false)} maxHeight="92svh" gap={10}>
          <div style={{ position: 'sticky', top: 0, zIndex: 2, background: 'var(--m-sheet,#F5F5F5)', paddingBottom: 4 }}>
            <div style={{ position: 'relative' }}>
              <input maxLength={LIMIT.search}
                autoFocus
                value={productQuery}
                onChange={async e => {
                  const q = e.target.value;
                  setProductQuery(q);
                  if (q.trim().length < 2) { setProductResults([]); return; }
                  setProductSearching(true);
                  try {
                    const r = await apiFetch(`/api/sablonok/product-search?q=${encodeURIComponent(q.trim())}`);
                    setProductResults((await r.json()).products || []);
                  } catch {}
                  setProductSearching(false);
                }}
                placeholder={tM('itemProductPickerPlaceholder')}
                style={{ ...FLD, fontSize: 15 }}
              />
              {productQuery && (
                <button type="button" onClick={() => { setProductQuery(''); setProductResults([]); }} aria-label={tc('close')}
                  style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', width: 30, height: 30, border: 0, borderRadius: 15, background: '#EDEBE5', color: '#5A5F68', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
                </button>
              )}
            </div>
          </div>

          {!productSearching && productQuery.length >= 2 && productResults.length === 0 && (
            <div style={{ fontSize: 13, color: '#8A8F97', textAlign: 'center', padding: '12px 0' }}>{tM('itemProductPickerEmpty')}</div>
          )}

          {productResults.map(p => (
            <div key={p.id} style={{ display: 'flex', borderRadius: 14, overflow: 'hidden', background: '#fff', boxShadow: '0 2px 8px -3px rgba(0,0,0,0.15)', flexShrink: 0 }}>
              <div style={{ width: 60, minHeight: 60, flexShrink: 0, background: '#F1F1F3', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                {p.image_url
                  ? <img src={p.image_url} alt="" style={{ width: 60, height: '100%', objectFit: 'cover' }} />
                  : <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#C0BDB8" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M20 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2z"/><path d="M16 3H8l-2 4h12z"/></svg>
                }
              </div>
              <button type="button"
                onClick={() => {
                  setLinkedProductId(p.id);
                  setLinkedProductName(p.name);
                  setLinkedProductImage(p.image_url || null);
                  setLinkedProductUrl(p.product_url || null);
                  if (p.price_brutto) setUnitPrice(String(Math.round(p.price_brutto)));
                  setShowProductPicker(false);
                }}
                style={{ flex: 1, border: 0, background: 'transparent', textAlign: 'left', padding: '10px 12px', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 2 }}
              >
                <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'block' }}>{p.name}</span>
                <span style={{ fontSize: 12, fontWeight: 700, color: SURVEY_BG }}>
                  {p.price_brutto?.toLocaleString('hu-HU')} Ft/{p.price_unit}
                </span>
              </button>
            </div>
          ))}
        </Sheet>
      )}

    </Sheet>
  );
}
