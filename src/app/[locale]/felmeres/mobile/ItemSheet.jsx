'use client';

import { useState } from 'react';
import Sheet from '@/components/mobile/Sheet';
import { LIMIT } from '@/lib/textLimits';
import useConfirmDelete from '@/components/mobile/useConfirmDelete';
import { TYPE_META } from '@/components/mobile/itemTypeUi';
import SheetTitle from '@/components/mobile/itemForm/SheetTitle';
import TypeGrid from '@/components/mobile/itemForm/TypeGrid';
import QtyUnitField from '@/components/mobile/itemForm/QtyUnitField';
import PriceTotalFields from '@/components/mobile/itemForm/PriceTotalFields';
import LinkedProduct from '@/components/mobile/itemForm/LinkedProduct';
import ProductPickerSheet from '@/components/mobile/itemForm/ProductPickerSheet';
import { FIELD } from '@/components/mobile/itemForm/styles';
import { NO_PRODUCT, productFromItem, productFields, productFromResult } from '@/lib/productLink';
import { SURVEY_BG } from './surveyItemShared';
import { StepsField } from '@/components/mobile/itemForm/StepsField';
import { useItemSteps } from '@/hooks/useItemSteps';

export const SURVEY_INK  = '#0A5C53';

export const TYPE_ORDER = ['material', 'labour', 'equipment', 'transport', 'other'];

export const UNITS_BY_TYPE = {
  material:  ['m²', 'm', 'fm', 'db', 'kg', 'l', 'zsák', 'csomag', 'm³'],
  labour:    ['m²', 'm³', 'm', 'fm', 'db', 'alk', 'nap', 'h'],
  equipment: ['nap', 'db', 'h'],
  transport: ['db', 'km', 'nap'],
  other:     ['db', 'alk', 'h', 'nap', 'm²'],
};

export const DEFAULT_UNIT = { material: 'm²', labour: 'm²', equipment: 'nap', transport: 'db', other: 'db' };

const ACCENT = { strong: SURVEY_BG, tint: '#D9F2EE', ink: SURVEY_INK };

export function ItemSheet({ initial, entryId, surveyId, onSave, onDelete, onClose, tS, tM, tc }) {
  const isEdit = !!initial?.id;
  const sub = useItemSteps(initial);
  const [type,  setType]  = useState(initial?.entry_type || 'material');
  const [desc,  setDesc]  = useState(initial?.description || '');
  const [qty,   setQty]   = useState(initial?.quantity != null ? initial.quantity : 0);
  const [unit,  setUnit]  = useState(initial?.unit || DEFAULT_UNIT['material']);
  const [notes, setNotes] = useState(sub.note);
  const [saving,   setSaving]   = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Product link (material only)
  const [product,           setProduct]           = useState(() => productFromItem(initial));
  const [showProductPicker, setShowProductPicker] = useState(false);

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
      ...sub.fields,
      // Labour/equipment: user-entered unit price
      ...(isLabour && {
        suggested_unit_price_huf: up,
        suggested_price_huf:      up && qty ? Math.round(qty * up) : null,
        is_price_estimated:       false,
      }),
      // Material: product link + price from selected product
      ...(!isLabour && {
        ...productFields(product),
        ...(product.id && up && {
          suggested_unit_price_huf: up,
          suggested_price_huf:      qty ? Math.round(qty * up) : null,
          is_price_estimated:       true,
        }),
      }),
    };
  };

  const pickProduct = (p) => {
    setProduct(productFromResult(p));
    if (p.price_brutto) setUnitPrice(String(Math.round(p.price_brutto)));
    setShowProductPicker(false);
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
      sub.setSteps([]);
    } catch {}
    setSaving(false);
  };

  const { askDelete, confirmDialog } = useConfirmDelete();

  const handleDelete = async () => {
    setDeleting(true);
    try { await onDelete(); onClose(); } catch {}
    setDeleting(false);
  };

  const units = UNITS_BY_TYPE[type] || UNITS_BY_TYPE.other;

  return (
    <>
    <Sheet
      onClose={onClose}
      ariaLabel={isEdit ? tM('itemsEditSheetTitle') : tM('itemsManualSheetTitle')}
      maxHeight="94svh"
      footer={
        isEdit ? (
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="button"
              onClick={() => askDelete(handleDelete, { name: desc })}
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
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" onClick={handleSaveAndNext} disabled={saving || !desc.trim()}
              style={{ flex: 1, minWidth: 0, height: 60, border: 0, borderRadius: 30, background: '#0E1116', color: '#fff', fontSize: 16, fontWeight: 700, lineHeight: 1.2, padding: '0 8px', cursor: saving || !desc.trim() ? 'default' : 'pointer', opacity: saving || !desc.trim() ? 0.5 : 1 }}>
              {tS('itemsAddAndNext')}
            </button>
            <button type="button" onClick={handleSave} disabled={saving || !desc.trim()}
              style={{ flex: 1, minWidth: 0, height: 60, border: 0, borderRadius: 30, background: SURVEY_BG, color: '#fff', fontSize: 16, fontWeight: 700, lineHeight: 1.2, padding: '0 8px', cursor: saving || !desc.trim() ? 'default' : 'pointer', opacity: saving || !desc.trim() ? 0.5 : 1 }}>
              {saving ? tS('itemsSavingBtn') : tS('itemsAddNewBtn')}
            </button>
          </div>
        )
      }
    >
      <SheetTitle title={isEdit ? tM('itemsEditSheetTitle') : tM('itemsManualSheetTitle')} closeLabel={tc('close')} onClose={onClose} />

      <TypeGrid value={type} onChange={handleTypeChange}
        options={TYPE_ORDER.map(tp => ({ key: tp, label: TYPE_LABELS[tp], color: (TYPE_META[tp] || TYPE_META.other).dark }))} />

      {/* Description */}
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{tS('itemsDescLabel')}</span>
        <input maxLength={LIMIT.line}
          autoFocus={!isEdit}
          style={FIELD}
          value={desc}
          onChange={e => setDesc(e.target.value)}
          placeholder={tS(`itemsPlaceholder${type.charAt(0).toUpperCase() + type.slice(1)}`)}
        />
      </label>

      <QtyUnitField label={tS('itemsQtyLabel')} qty={qty} onQty={setQty} units={units} unit={unit} onUnit={setUnit} accent={ACCENT} tUnit={tS} />

      {/* Unit price — labour / equipment only */}
      {type !== 'material' && (
        <PriceTotalFields priceLabel={tM('itemUnitPriceLabel')} totalLabel={tM('itemTotalLabel')} price={unitPrice} onPrice={setUnitPrice} total={labourTotal} currency="Ft" accent={ACCENT} />
      )}

      {/* Sub-items: the price above covers all of them */}
      <StepsField steps={sub.steps} onChange={sub.setSteps} askDelete={askDelete}
        labels={{ title: tS('itemsStepsTitle'), add: tS('itemsStepsAdd'), remove: tS('itemsDeleteBtn') }} />
      {isEdit && sub.changed && type !== 'material' && unitPrice && (
        <div style={{ fontSize: 13, color: '#5A5F68' }}>{tS('itemsStepsPriceCheck')}</div>
      )}

      {/* Notes */}
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{tS('itemsNotesLabel')}</span>
        <input maxLength={LIMIT.line} style={{ ...FIELD, height: 48, fontSize: 15 }} value={notes} onChange={e => setNotes(e.target.value)} placeholder={tS('itemsNotesPlaceholder')} />
      </label>

      {type === 'material' && (
        <LinkedProduct product={product} onSearch={() => setShowProductPicker(true)} onUnlink={() => setProduct(NO_PRODUCT)}
          labels={{ search: tM('itemSearchProduct'), linked: tM('itemLinkedProduct'), swap: tM('itemSwapProduct'), unlink: tM('itemUnlinkProduct') }} />
      )}

      {showProductPicker && (
        <ProductPickerSheet initialQuery={desc.trim()} onPick={pickProduct} onClose={() => setShowProductPicker(false)}
          title={tM('itemProductPickerTitle')} placeholder={tM('itemProductPickerPlaceholder')} emptyText={tM('itemProductPickerEmpty')} />
      )}
    </Sheet>
    {confirmDialog}
    </>
  );
}
