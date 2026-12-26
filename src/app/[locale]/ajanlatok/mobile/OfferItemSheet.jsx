'use client';

import { useState, useEffect } from 'react';
import Sheet from '@/components/mobile/Sheet';
import { LIMIT } from '@/lib/textLimits';
import useConfirmDelete from '@/components/mobile/useConfirmDelete';
import { apiFetch } from '@/lib/apiFetch';
import { TYPE_META } from '@/components/mobile/itemTypeUi';
import SheetTitle from '@/components/mobile/itemForm/SheetTitle';
import TypeGrid from '@/components/mobile/itemForm/TypeGrid';
import QtyUnitField from '@/components/mobile/itemForm/QtyUnitField';
import PriceTotalFields from '@/components/mobile/itemForm/PriceTotalFields';
import LinkedProduct from '@/components/mobile/itemForm/LinkedProduct';
import ProductPickerSheet from '@/components/mobile/itemForm/ProductPickerSheet';
import { FIELD } from '@/components/mobile/itemForm/styles';
import { NO_PRODUCT, productFromItem, productFields, productFromResult } from '@/lib/productLink';
import { StepsField } from '@/components/mobile/itemForm/StepsField';
import { useItemSteps } from '@/hooks/useItemSteps';

export const OFFER_BG   = '#6D3FD1';

export const OFFER_INK  = '#4A2796';

export const TYPE_ORDER = ['material', 'labour', 'equipment', 'transport', 'other'];

export const ALL_UNITS = ['m²', 'm', 'fm', 'db', 'alk', 'kg', 'l', 'zsák', 'csomag', 'm³', 'nap', 'h', 'km'];

export const DEFAULT_UNIT = 'db';

const ACCENT = { strong: OFFER_BG, tint: '#EDE7FB', ink: OFFER_INK };

// ─── Item sheet ─────────────────────────────────────────────────────────────────
export function OfferItemSheet({ initial, onSave, onDelete, onClose, t, tS, tc, userCurrency }) {
  const isEdit = !!initial?.id;
  const sub = useItemSteps(initial);
  const [type,              setType]              = useState(() => initial?.entry_type || 'material');
  const [desc,              setDesc]              = useState(() => initial?.work_description || '');
  const [qty,               setQty]               = useState(() => initial?.quantity  != null ? initial.quantity  : 1);
  const [unit,              setUnit]              = useState(() => initial?.unit || DEFAULT_UNIT);
  const [unitPrice,         setUnitPrice]         = useState(() => initial?.unit_price != null ? String(initial.unit_price) : '');
  const [notes,             setNotes]             = useState(sub.note);
  const [saving,            setSaving]            = useState(false);
  const [deleting,          setDeleting]          = useState(false);
  const [product,           setProduct]           = useState(() => productFromItem(initial));
  const [showProductPicker, setShowProductPicker] = useState(false);

  const amount = Math.round((qty || 0) * (parseFloat(unitPrice) || 0));

  // An entry saved without its product image (older data): look it up once.
  useEffect(() => {
    if (!initial?.pricing_product_id || product.image) return;
    const q = initial.pricing_product_name || '';
    if (q.length < 2) return;
    apiFetch(`/api/sablonok/product-search?q=${encodeURIComponent(q)}`)
      .then(r => r.ok ? r.json() : {})
      .then(d => {
        const match = (d.products || []).find(p => p.id === initial.pricing_product_id);
        if (match) setProduct(prev => ({ ...prev, image: match.image_url || prev.image, url: match.product_url || prev.url }));
      })
      .catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const pickProduct = (p) => {
    setProduct(productFromResult(p));
    if (p.price_brutto) setUnitPrice(String(p.price_brutto));
    if (!desc.trim()) setDesc(p.name);
    setShowProductPicker(false);
  };

  const buildFields = () => ({
    entry_type:            type,
    work_description:      desc.trim(),
    quantity:              qty || null,
    unit:                  unit || null,
    unit_price:            parseFloat(unitPrice) || null,
    amount_huf:            amount,
    notes:                 notes.trim() || null,
    ...sub.fields,
    ...productFields(product),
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
      setDesc(''); setQty(1); setUnitPrice(''); setNotes(''); sub.setSteps([]);
      setProduct(NO_PRODUCT);
    } catch {}
    setSaving(false);
  };

  const { askDelete, confirmDialog } = useConfirmDelete();

  const handleDelete = async () => {
    setDeleting(true);
    try { await onDelete(); onClose(); } catch {}
    setDeleting(false);
  };

  const TYPE_LABELS = {
    material: tS('itemsTypeAnyag'), labour: tS('itemsTypeMunkadij'),
    equipment: tS('itemsTypeEszkozberles'), transport: tS('itemsTypeSzallitas'), other: tS('itemsTypeEgyeb'),
  };
  const canSave = !saving && desc.trim() && amount > 0;

  return (
    <>
    <Sheet
      onClose={onClose}
      ariaLabel={isEdit ? t('entryModalEdit') : t('entryModalAdd')}
      maxHeight="94svh"
      footer={
        isEdit ? (
          /* Edit mode: [trash icon] [Update wide] — 1 row */
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" onClick={() => askDelete(handleDelete, { name: desc })} disabled={deleting} aria-label={tS('itemsDeleteBtn')}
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
          /* New mode: [Add + next] [Add] — 1 row, 50:50 */
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" onClick={handleSaveAndNext} disabled={!canSave}
              style={{ flex: 1, minWidth: 0, height: 60, border: 0, borderRadius: 30, background: '#0E1116', color: '#fff', fontSize: 16, fontWeight: 700, lineHeight: 1.2, padding: '0 8px', cursor: !canSave ? 'default' : 'pointer', opacity: !canSave ? 0.5 : 1 }}>
              {tS('itemsAddAndNext')}
            </button>
            <button type="button" onClick={handleSave} disabled={!canSave}
              style={{ flex: 1, minWidth: 0, height: 60, border: 0, borderRadius: 30, background: OFFER_BG, color: '#fff', fontSize: 16, fontWeight: 700, lineHeight: 1.2, padding: '0 8px', cursor: !canSave ? 'default' : 'pointer', opacity: !canSave ? 0.5 : 1 }}>
              {saving ? tS('itemsSavingBtn') : tS('itemsAddNewBtn')}
            </button>
          </div>
        )
      }
    >
      <SheetTitle title={isEdit ? t('entryModalEdit') : t('entryModalAdd')} closeLabel={tc('close')} onClose={onClose} />

      <TypeGrid value={type} onChange={setType}
        options={TYPE_ORDER.map(tp => ({ key: tp, label: TYPE_LABELS[tp], color: (TYPE_META[tp] || TYPE_META.other).dark }))} />

      {/* Description */}
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{tS('itemsDescLabel')}</span>
        <input maxLength={LIMIT.line} autoFocus={!isEdit} style={FIELD} value={desc} onChange={e => setDesc(e.target.value)}
          placeholder={tS(`itemsPlaceholder${type.charAt(0).toUpperCase() + type.slice(1)}`)} />
      </label>

      <QtyUnitField label={tS('itemsQtyLabel')} qty={qty} onQty={setQty} units={ALL_UNITS} unit={unit} onUnit={setUnit} accent={ACCENT} tUnit={tS} />

      <PriceTotalFields priceLabel={t('entryUnitPrice')} totalLabel={t('entryTotal')} price={unitPrice} onPrice={setUnitPrice} total={amount} currency={userCurrency} accent={ACCENT} />

      {type === 'material' && (
        <LinkedProduct product={product} onSearch={() => setShowProductPicker(true)} onUnlink={() => setProduct(NO_PRODUCT)}
          labels={{ search: t('entrySearchProduct'), linked: t('entryProductLinked'), swap: t('entryProductSwap'), unlink: t('entryProductUnlink') }} />
      )}

      {/* Sub-items: the price above covers all of them */}
      <StepsField steps={sub.steps} onChange={sub.setSteps} askDelete={askDelete}
        labels={{ title: tS('itemsStepsTitle'), add: tS('itemsStepsAdd'), remove: tS('itemsDeleteBtn') }} />
      {isEdit && sub.changed && unitPrice && (
        <div style={{ fontSize: 13, color: '#5A5F68' }}>{tS('itemsStepsPriceCheck')}</div>
      )}

      {/* Notes */}
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{tS('itemsNotesLabel')}</span>
        <input maxLength={LIMIT.line} style={{ ...FIELD, height: 48, fontSize: 15 }} value={notes} onChange={e => setNotes(e.target.value)} placeholder={tS('itemsNotesPlaceholder')} />
      </label>

      {showProductPicker && (
        <ProductPickerSheet initialQuery={desc.trim()} onPick={pickProduct} onClose={() => setShowProductPicker(false)}
          title={t('entryProductPickerTitle')} placeholder={t('entryProductPickerPlaceholder')} emptyText={t('entryProductPickerEmpty')} />
      )}
    </Sheet>
    {confirmDialog}
    </>
  );
}
