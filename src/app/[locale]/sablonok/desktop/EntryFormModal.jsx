'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { UNIT_I18N } from '@/lib/constants';
import Modal from '@/components/Modal';
import ProductPicker from '@/components/desktop/ProductPicker';
import { LIMIT } from '@/lib/textLimits';
import { TYPE_META_FORM, ENTRY_TYPE_LABEL_KEY, ALL_UNITS } from '@/lib/templateStyles';
import DecimalInput from '@/components/DecimalInput';
import { FLD } from './sablonShared';
import useConfirmDelete from '@/components/mobile/useConfirmDelete';

export const ENTRY_TYPES = ['labour', 'material', 'other'];

export function EntryFormModal({ initial, onSave, onSaveAndNext, onDelete, onClose, t }) {
  const { askDelete, confirmDialog } = useConfirmDelete();
  const tc = useTranslations('common');
  const tS = useTranslations('surveyDetail');
  const isEdit = !!initial;
  const [type,      setType]      = useState(initial?.entry_type || 'labour');
  const [desc,      setDesc]      = useState(initial?.name || '');
  const [qty,       setQty]       = useState(initial?.qty_rate != null ? initial.qty_rate : 1);
  const [unit,      setUnit]      = useState(initial?.unit || 'm²');
  const [unitPrice, setUnitPrice] = useState(initial?.suggested_price_huf != null ? String(initial.suggested_price_huf) : '');
  const [saving,    setSaving]    = useState(false);
  const [deleting,  setDeleting]  = useState(false);
  const [product,   setProduct]   = useState({
    pricing_product_id: initial?.pricing_product_id || null,
    pricing_product_name: initial?.pricing_product_name || null,
  });
  const [productImage, setProductImage] = useState(null);
  const noProduct = { pricing_product_id: null, pricing_product_name: null };

  const amount  = Math.round((qty || 0) * (parseFloat(unitPrice) || 0));
  const canSave = !saving && desc.trim().length > 0;

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      await onSave({ name: desc.trim(), entry_type: type, qty_rate: qty || 1, unit, suggested_price_huf: parseFloat(unitPrice) || null, ...product });
      onClose();
    } catch {}
    setSaving(false);
  };

  const handleSaveAndNext = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      await onSaveAndNext({ name: desc.trim(), entry_type: type, qty_rate: qty || 1, unit, suggested_price_huf: parseFloat(unitPrice) || null, ...product });
      setDesc(''); setQty(1); setUnitPrice(''); setProduct(noProduct); setProductImage(null);
    } catch {}
    setSaving(false);
  };

  const handleDelete = async () => {
    setDeleting(true);
    try { await onDelete(); onClose(); } catch {}
    setDeleting(false);
  };

  const title = isEdit ? t('formEditTitle') : t('formCreateTitle');

  return (
    <>
    <Modal isOpen onClose={onClose} title={title} maxWidth="480px">
      {/* Type selector */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 16 }}>
        {ENTRY_TYPES.map(tp => {
          const m  = TYPE_META_FORM[tp];
          const on = type === tp;
          return (
            <button key={tp} type="button" onClick={() => setType(tp)}
              style={{ height: 40, border: `1.5px solid ${on ? m.dark : m.border}`, borderRadius: 20, background: on ? m.dark : m.bg, color: on ? '#fff' : m.fg, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
              {t(ENTRY_TYPE_LABEL_KEY[tp])}
            </button>
          );
        })}
      </div>

      {/* Description */}
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 14 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{t('formEntryNameLabel')}</span>
        <input maxLength={LIMIT.line} autoFocus={!isEdit} style={FLD} value={desc} onChange={e => setDesc(e.target.value)} placeholder={t('formEntryNamePlaceholder')} />
      </label>

      {type === 'material' && (
        <div style={{ marginBottom: 14 }}>
          <ProductPicker
            linked={product.pricing_product_name ? { name: product.pricing_product_name, image: productImage } : null}
            initialQuery={desc}
            onPick={p => {
              setProduct({ pricing_product_id: p.id, pricing_product_name: `${p.name}${p.brand ? ` (${p.brand})` : ''}` });
              setProductImage(p.image_url || null);
              if (p.price_brutto) setUnitPrice(String(Math.round(p.price_brutto)));
              if (!desc.trim()) setDesc(p.name);
            }}
            onClear={() => { setProduct(noProduct); setProductImage(null); }}
          />
        </div>
      )}

      {/* Qty + unit */}
      <div style={{ marginBottom: 14 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116', display: 'block', marginBottom: 8 }}>{t('formEntryQtyLabel')}</span>
        <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: 12, alignItems: 'start' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#F7F5EF', borderRadius: 14, padding: '6px 10px' }}>
            <button type="button" onClick={() => setQty(q => Math.max(0, q - 1))}
              style={{ width: 32, height: 32, border: 0, borderRadius: 16, background: '#fff', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0, fontSize: 18, fontWeight: 700 }}>−</button>
            <DecimalInput value={qty} onValue={setQty}
              style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 20, fontWeight: 700, width: 48, textAlign: 'center', border: 0, background: 'transparent', outline: 'none', color: '#0E1116' }} />
            <button type="button" onClick={() => setQty(q => q + 1)}
              style={{ width: 32, height: 32, border: 0, borderRadius: 16, background: '#15181E', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0, fontSize: 18, fontWeight: 700 }}>+</button>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {ALL_UNITS.map(u => (
              <button key={u} type="button" onClick={() => setUnit(u)}
                style={{ height: 36, padding: '0 12px', border: `1.5px solid ${unit === u ? '#15181E' : '#D5D2C8'}`, borderRadius: 18, background: unit === u ? '#E8E5DF' : '#fff', color: unit === u ? '#15181E' : '#4A4F57', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                {UNIT_I18N[u] ? tS(UNIT_I18N[u]) : u}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Price + Total */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 20 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{t('formEntryPrice')}</span>
          <div style={{ position: 'relative' }}>
            <input type="number" inputMode="numeric" min="0" value={unitPrice} onChange={e => setUnitPrice(e.target.value)} placeholder="0"
              style={{ ...FLD, paddingRight: 36 }} />
            <span style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 11, fontWeight: 700, color: '#8A8F97', pointerEvents: 'none' }}>Ft</span>
          </div>
        </label>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{t('formEntryTotal')}</span>
          <div style={{ position: 'relative', height: 46, borderRadius: 14, background: amount > 0 ? '#E8E5DF' : '#F7F5EF', display: 'flex', alignItems: 'center', paddingLeft: 14, paddingRight: 36, boxSizing: 'border-box' }}>
            <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 16, fontWeight: 700, letterSpacing: '-0.02em', color: amount > 0 ? '#15181E' : '#B0ADA6', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {amount > 0 ? amount.toLocaleString('hu-HU') : '0'}
            </span>
            <span style={{ position: 'absolute', right: 12, fontSize: 11, fontWeight: 700, color: amount > 0 ? '#5A5F68' : '#B0ADA6' }}>Ft</span>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" onClick={handleSave} disabled={!canSave} className="dk-btn dk-btn-dark" style={{ flex: 1, opacity: canSave ? 1 : 0.5 }}>
            {saving ? t('formSaving') : t('formSaveBtn')}
          </button>
          {!isEdit && (
            <button type="button" onClick={handleSaveAndNext} disabled={!canSave} className="dk-btn dk-btn-l" style={{ flex: 1, opacity: canSave ? 1 : 0.5 }}>
              {t('formAddBtn')}
            </button>
          )}
        </div>
        {isEdit && (
          <button type="button" onClick={() => askDelete(handleDelete, { message: tc('deleteLineConfirm') })} disabled={deleting} className="dk-btn" style={{ background: '#FDECEC', color: '#B71C1C' }}>
            {deleting ? '…' : t('formDeleteEntry')}
          </button>
        )}
      </div>
    </Modal>
    {confirmDialog}
    </>
  );
}
