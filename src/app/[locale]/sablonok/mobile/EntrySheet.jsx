'use client';

import { useState } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import { TEMPLATE_SECTIONS, getSectionName } from '@/lib/templateSections';
import Sheet from '@/components/mobile/Sheet';
import { LIMIT } from '@/lib/textLimits';
import { TYPE_META_FORM, ENTRY_TYPE_LABEL_KEY, ALL_UNITS } from '@/lib/templateStyles';
import SheetTitle from '@/components/mobile/itemForm/SheetTitle';
import TypeGrid from '@/components/mobile/itemForm/TypeGrid';
import QtyUnitField from '@/components/mobile/itemForm/QtyUnitField';
import PriceTotalFields from '@/components/mobile/itemForm/PriceTotalFields';
import LinkedProduct from '@/components/mobile/itemForm/LinkedProduct';
import ProductPickerSheet from '@/components/mobile/itemForm/ProductPickerSheet';
import { FIELD } from '@/components/mobile/itemForm/styles';
import { NO_PRODUCT, productFromItem, productFromResult } from '@/lib/productLink';
import { HEADER_BG } from './sablonShared';
import useConfirmDelete from '@/components/mobile/useConfirmDelete';

export const ENTRY_TYPES = ['labour', 'material', 'other'];

const ACCENT = { strong: HEADER_BG, tint: '#E8E5DF', ink: HEADER_BG };

export function EntrySheet({ initial, defaultSection = 'fo_munka', onSave, onSaveAndNext, onDelete, onClose, t }) {
  const { askDelete, confirmDialog } = useConfirmDelete();
  const tS     = useTranslations('surveyDetail');
  const tc     = useTranslations('common');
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
  const [product,           setProduct]           = useState(() => productFromItem(initial));
  const [showProductPicker, setShowProductPicker] = useState(false);

  const amount  = Math.round((qty || 0) * (parseFloat(unitPrice) || 0));
  const canSave = !saving && desc.trim().length > 0;

  const buildFields = () => ({
    name: desc.trim(), entry_type: type, qty_rate: qty || 1, unit,
    suggested_price_huf: parseFloat(unitPrice) || null, section,
    pricing_product_id: product.id || null, pricing_product_name: product.name || null,
  });

  // A template line keeps only the product's id and name.
  const pickProduct = (p) => {
    const { id, name } = productFromResult(p);
    setProduct({ ...NO_PRODUCT, id, name });
    if (p.price_brutto) setUnitPrice(String(p.price_brutto));
    setShowProductPicker(false);
  };

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    try { await onSave(buildFields()); onClose(); } catch {}
    setSaving(false);
  };

  const handleSaveAndNext = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      await onSaveAndNext(buildFields());
      setDesc(''); setQty(1); setUnitPrice(''); setProduct(NO_PRODUCT);
    } catch {}
    setSaving(false);
  };

  const handleDelete = async () => {
    setDeleting(true);
    try { await onDelete(); onClose(); } catch {}
    setDeleting(false);
  };

  return (
    <>
    <Sheet
      onClose={onClose}
      ariaLabel={isEdit ? t('formEditTitle') : t('formCreateTitle')}
      maxHeight="94svh"
      zIndex={411}
      gap={12}
      footer={
        isEdit ? (
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" onClick={() => askDelete(handleDelete, { message: tc('deleteLineConfirm') })} disabled={deleting} aria-label={t('formDeleteEntry')}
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
      <SheetTitle title={isEdit ? t('entryEditTitle') : t('entryCreateTitle')} closeLabel={tc('close')} onClose={onClose} />

      <TypeGrid value={type} onChange={setType}
        options={ENTRY_TYPES.map(tp => ({ key: tp, label: t(ENTRY_TYPE_LABEL_KEY[tp]), color: TYPE_META_FORM[tp].dark }))} />

      {/* Description */}
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{t('formEntryNameLabel')}</span>
        <input maxLength={LIMIT.line} autoFocus={!isEdit} style={FIELD} value={desc} onChange={e => setDesc(e.target.value)} placeholder={t('formEntryNamePlaceholder')} />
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

      <QtyUnitField label={t('formEntryQtyLabel')} qty={qty} onQty={setQty} units={ALL_UNITS} unit={unit} onUnit={setUnit} accent={ACCENT} tUnit={tS} />

      <PriceTotalFields priceLabel={t('formEntryPrice')} totalLabel={t('formEntryTotal')} price={unitPrice} onPrice={setUnitPrice} total={amount} currency="Ft" accent={ACCENT} />

      {type === 'material' && (
        <LinkedProduct product={product} onSearch={() => setShowProductPicker(true)} onUnlink={() => setProduct(NO_PRODUCT)}
          labels={{ search: t('searchProductBtn'), linked: t('productLinkedLabel'), swap: tc('swap'), unlink: t('productUnlink') }} />
      )}

      {showProductPicker && (
        <ProductPickerSheet zIndex={420} initialQuery={desc.trim()} onPick={pickProduct} onClose={() => setShowProductPicker(false)}
          title={t('productPickerTitle')} placeholder={t('productPickerPlaceholder')} emptyText={t('productPickerEmpty')} />
      )}
    </Sheet>
    {confirmDialog}
    </>
  );
}
