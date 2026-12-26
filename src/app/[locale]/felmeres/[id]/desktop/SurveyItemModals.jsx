'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';
import Modal from '@/components/Modal';
import { useReadOnlyUpgrade } from '@/hooks/useReadOnlyUpgrade';
import { Check, Loader2, AlertCircle, Trash2, Copy } from 'lucide-react';
import { ITEM_TYPE_ORDER, ITEM_TYPE_ICONS, ITEM_TYPE_COLORS, ITEM_TYPE_LABEL_KEYS } from '@/app/[locale]/felmeres/[id]/components/itemTypes';
import { UNITS_BY_TYPE as ITEM_UNITS_BY_TYPE, DEFAULT_UNIT_BY_TYPE, getUnitLabel } from '@/lib/surveyUnits';
import ProductPicker from '@/components/desktop/ProductPicker';
import { LIMIT } from '@/lib/textLimits';
import StepsField from '@/components/desktop/StepsField';
import useConfirmDelete from '@/components/mobile/useConfirmDelete';
import { cleanSteps, noteAndSteps } from '@/lib/itemSteps';

/** Item columns for a linked product; `null` unlinks. */
export function productFields(product, qty) {
  if (product === null) return { pricing_product_id: null, pricing_product_name: null, pricing_product_url: null, pricing_product_image_url: null };
  if (!product) return {};
  const unitPrice = product.price_brutto ? Math.round(product.price_brutto) : null;
  return {
    pricing_product_id: product.id,
    pricing_product_name: product.name,
    pricing_product_url: product.product_url || null,
    pricing_product_image_url: product.image_url || null,
    ...(unitPrice && {
      suggested_unit_price_huf: unitPrice,
      suggested_price_huf: parseFloat(qty) ? Math.round(parseFloat(qty) * unitPrice) : null,
      is_price_estimated: true,
    }),
  };
}

// ── AddItemModal ──────────────────────────────────────────────────────────────
export function AddItemModal({ isOpen, onClose, surveyId, entryId }) {
  const t  = useTranslations('surveyDetail');
  const tc = useTranslations('common');
  const { createSurveyItem } = useApp();
  const { handleError } = useReadOnlyUpgrade();

  const [entryType, setEntryType] = useState('material');
  const [desc,  setDesc]  = useState('');
  const [qty,   setQty]   = useState('');
  const [unit,  setUnit]  = useState(DEFAULT_UNIT_BY_TYPE.material);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState('');
  const [product, setProduct] = useState(null);
  const [steps, setSteps] = useState([]);
  const { askDelete, confirmDialog } = useConfirmDelete();

  useEffect(() => {
    if (!isOpen) return;
    setProduct(null);
    setEntryType('material'); setDesc(''); setQty('');
    setUnit(DEFAULT_UNIT_BY_TYPE.material); setNotes(''); setSteps([]); setError(''); setSaving(false);
  }, [isOpen]);

  const handleTypeChange = (type) => {
    setEntryType(type);
    setUnit(DEFAULT_UNIT_BY_TYPE[type]);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!desc.trim()) { setError(t('itemsDescRequired')); return; }
    setSaving(true); setError('');
    try {
      await createSurveyItem(surveyId, {
        entry_id: entryId, description: desc.trim(), entry_type: entryType,
        quantity: qty ? parseFloat(qty) : null, unit: unit.trim() || null,
        notes: notes.trim() || null, steps: cleanSteps(steps), source: 'manual', is_confirmed: true,
        ...(entryType === 'material' && productFields(product, qty)),
      });
      onClose();
    } catch (err) { if (handleError(err)) return; setError(err.message); setSaving(false); }
  };

  const PLACEHOLDERS = {
    material: t('itemsPlaceholderMaterial'), labour: t('itemsPlaceholderLabour'),
    equipment: t('itemsPlaceholderEquipment'), transport: t('itemsPlaceholderTransport'),
    other: t('itemsPlaceholderOther'),
  };

  return (
    <>
    <Modal isOpen={isOpen} onClose={onClose} title={t('itemsDrawerTitleNew')} maxWidth="500px">
      {error && (
        <div style={{ background: '#FDECEC', border: '1px solid #FBBABA', color: '#B71C1C', padding: '10px 14px', borderRadius: 14, fontSize: 13, fontWeight: 600, display: 'flex', gap: 8, alignItems: 'center', marginBottom: 16 }}>
          <AlertCircle size={14} style={{ flexShrink: 0 }} /><span>{error}</span>
        </div>
      )}
      <form onSubmit={handleSave}>
        {/* Entry type picker */}
        <div className="scroll-x-hidden" style={{ display: 'flex', gap: '0.4rem', marginBottom: '1.1rem', overflowX: 'auto', paddingBottom: '0.1rem' }}>
          {ITEM_TYPE_ORDER.map(type => {
            const tc2 = ITEM_TYPE_COLORS[type];
            const active = entryType === type;
            const Icon = ITEM_TYPE_ICONS[type];
            return (
              <button key={type} type="button" onClick={() => handleTypeChange(type)} style={{
                flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'center',
                gap: '0.3rem', padding: '0.55rem 0.75rem', borderRadius: 'var(--radius-md)',
                border: active ? `2px solid ${tc2.color}` : '2px solid var(--border-subtle)',
                background: active ? tc2.bg : 'var(--bg-card)', cursor: 'pointer', minWidth: 72,
              }}>
                <Icon size={16} color={active ? tc2.color : 'var(--text-muted)'} />
                <span style={{ fontSize: '0.68rem', fontWeight: 700, color: active ? tc2.color : 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                  {t(ITEM_TYPE_LABEL_KEYS[type])}
                </span>
              </button>
            );
          })}
        </div>

        {/* Description */}
        <div style={{ marginBottom: '1rem' }}>
          <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.07em', textTransform: 'uppercase', color: '#5A6070', display: 'block', marginBottom: 6 }}>{t('itemsDescLabel')}</span>
          <input maxLength={LIMIT.line} autoFocus className="dk-input" type="text" placeholder={PLACEHOLDERS[entryType]}
            value={desc} onChange={e => setDesc(e.target.value)} required />
        </div>

        {/* Qty + unit */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: '1rem' }}>
          <div>
            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.07em', textTransform: 'uppercase', color: '#5A6070', display: 'block', marginBottom: 6 }}>{t('itemsQtyLabel')}</span>
            <input className="dk-input" type="number" min="0" step="0.01" placeholder="pl. 9"
              value={qty} onChange={e => setQty(e.target.value)} />
          </div>
          <div>
            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.07em', textTransform: 'uppercase', color: '#5A6070', display: 'block', marginBottom: 6 }}>{t('itemsUnitLabel')}</span>
            <select className="dk-input" value={unit} onChange={e => setUnit(e.target.value)}>
              {(ITEM_UNITS_BY_TYPE[entryType] || []).map(u => <option key={u} value={u}>{getUnitLabel(u, t)}</option>)}
              {unit && !(ITEM_UNITS_BY_TYPE[entryType] || []).includes(unit) && <option value={unit}>{getUnitLabel(unit, t)}</option>}
            </select>
          </div>
        </div>

        {entryType === 'material' && (
          <div style={{ marginBottom: '1rem' }}>
            <ProductPicker linked={product && { name: product.name, image: product.image_url }} initialQuery={desc}
              onPick={setProduct} onClear={() => setProduct(null)} />
          </div>
        )}

        <StepsField steps={steps} onChange={setSteps} askDelete={askDelete} />

        {/* Notes */}
        <div style={{ marginBottom: '0.5rem' }}>
          <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.07em', textTransform: 'uppercase', color: '#5A6070', display: 'block', marginBottom: 6 }}>{t('itemsNotesLabel')}</span>
          <input maxLength={LIMIT.line} className="dk-input" type="text" placeholder={t('itemsNotesPlaceholder')}
            value={notes} onChange={e => setNotes(e.target.value)} />
        </div>

        <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
          <button type="button" className="dk-btn dk-btn-l" onClick={onClose} disabled={saving} style={{ flex: 1, justifyContent: 'center' }}>{tc('cancel')}</button>
          <button type="submit" className="dk-btn dk-btn-dark" disabled={saving} style={{ flex: 1, justifyContent: 'center', opacity: saving ? 0.6 : 1 }}>
            {saving ? <><Loader2 size={15} className="animate-spin" aria-hidden="true" />{t('itemsSavingBtn')}</> : <><Check size={15} aria-hidden="true" />{t('itemsAddNewBtn')}</>}
          </button>
        </div>
      </form>
    </Modal>
    {confirmDialog}
    </>
  );
}

// ── ItemEditModal — edit a single survey item ─────────────────────────────────
export function ItemEditModal({ item, surveyId, isOpen, onClose, onDuplicate, onDelete }) {
  const { handleError } = useReadOnlyUpgrade();
  const t  = useTranslations('surveyDetail');
  const td = useTranslations('surveys');
  const tc = useTranslations('common');
  const { updateSurveyItem } = useApp();
  const [desc,  setDesc]  = useState('');
  const [qty,   setQty]   = useState('');
  const [unit,  setUnit]  = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState('');
  const [product, setProduct] = useState(undefined); // undefined: unchanged, null: unlinked
  const [steps, setSteps] = useState([]);
  const { askDelete, confirmDialog } = useConfirmDelete();

  useEffect(() => {
    if (!isOpen || !item) return;
    setProduct(undefined);
    setDesc(item.description || ''); setQty(item.quantity != null ? String(item.quantity) : '');
    setUnit(item.unit || ''); setNotes(noteAndSteps(item).note); setSteps(noteAndSteps(item).steps); setError(''); setSaving(false);
  }, [isOpen, item]);

  const handleSave = async () => {
    if (!desc.trim()) { setError(t('itemsDescRequired')); return; }
    setSaving(true); setError('');
    try {
      const quantity = qty ? parseFloat(qty) : null;
      // A new quantity moves the estimated price with it
      const price = product === undefined && item.suggested_unit_price_huf != null && quantity !== item.quantity
        ? { suggested_price_huf: quantity ? Math.round(quantity * item.suggested_unit_price_huf) : null }
        : {};
      await updateSurveyItem(surveyId, item.id, { description: desc.trim(), quantity, unit: unit.trim() || null, notes: notes.trim() || null, steps: cleanSteps(steps), ...price, ...(product !== undefined && productFields(product, qty)) });
      onClose();
    }
    catch (err) { if (handleError(err)) return; setError(err.message); setSaving(false); }
  };

  const lbl = { fontSize: 11, fontWeight: 700, letterSpacing: '.07em', textTransform: 'uppercase', color: '#5A6070', display: 'block', marginBottom: 6 };

  return (
    <>
    <Modal isOpen={isOpen} onClose={onClose} title={td('desktop.detailEditItemTitle')} maxWidth="460px">
      {error && <div style={{ background: '#FDECEC', border: '1px solid #FBBABA', color: '#B71C1C', padding: '10px 14px', borderRadius: 14, fontSize: 13, fontWeight: 600, display: 'flex', gap: 8, alignItems: 'center', marginBottom: 16 }}><AlertCircle size={14} style={{ flexShrink: 0 }} /><span>{error}</span></div>}
      <div style={{ marginBottom: '1rem' }}>
        <span style={lbl}>{t('itemsDescLabel')}</span>
        <input maxLength={LIMIT.line} className="dk-input" type="text" autoFocus value={desc} onChange={e => setDesc(e.target.value)} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: '1rem' }}>
        <div>
          <span style={lbl}>{t('itemsQtyLabel')}</span>
          <input className="dk-input" type="number" min="0" step="0.01" value={qty} onChange={e => setQty(e.target.value)} />
        </div>
        <div>
          <span style={lbl}>{t('itemsUnitLabel')}</span>
          <select className="dk-input" value={unit} onChange={e => setUnit(e.target.value)}>
            <option value="">—</option>
            {(ITEM_UNITS_BY_TYPE[item?.entry_type] || ITEM_UNITS_BY_TYPE.material).map(u => (
              <option key={u} value={u}>{getUnitLabel(u, t)}</option>
            ))}
            {unit && !(ITEM_UNITS_BY_TYPE[item?.entry_type] || ITEM_UNITS_BY_TYPE.material).includes(unit) && (
              <option value={unit}>{getUnitLabel(unit, t)}</option>
            )}
          </select>
        </div>
      </div>
      {(item?.entry_type || 'material') === 'material' && (
        <div style={{ marginBottom: '1rem' }}>
          <ProductPicker
            linked={product === undefined
              ? (item?.pricing_product_name ? { name: item.pricing_product_name, image: item.pricing_product_image_url } : null)
              : (product && { name: product.name, image: product.image_url })}
            initialQuery={desc} onPick={setProduct} onClear={() => setProduct(null)} />
        </div>
      )}
      <StepsField steps={steps} onChange={setSteps} askDelete={askDelete} />
      <div style={{ marginBottom: '0.5rem' }}>
        <span style={lbl}>{t('itemsNotesLabel')}</span>
        <textarea maxLength={LIMIT.text} className="dk-input" value={notes} onChange={e => setNotes(e.target.value)} placeholder={t('itemsNotesPlaceholder')} style={{ height: 72, padding: '12px 14px', resize: 'none' }} />
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
        <button type="button" className="dk-btn dk-btn-l" onClick={onClose} disabled={saving} style={{ flex: 1, justifyContent: 'center' }}>{tc('cancel')}</button>
        <button type="button" className="dk-btn dk-btn-dark" onClick={handleSave} disabled={saving} style={{ flex: 1, justifyContent: 'center', opacity: saving ? 0.6 : 1 }}>
          {saving ? <><Loader2 size={15} className="animate-spin" aria-hidden="true" />{tc('saving')}</> : tc('save')}
        </button>
      </div>

      {/* Duplicate + Delete */}
      {(onDuplicate || onDelete) && (
        <div style={{ display: 'flex', gap: 8, marginTop: 8, paddingTop: 12, borderTop: '1px solid #EDEBE5' }}>
          {onDuplicate && (
            <button type="button" className="dk-btn dk-btn-l" onClick={onDuplicate} disabled={saving} style={{ flex: 1, justifyContent: 'center', gap: 8 }}>
              <Copy size={15} aria-hidden="true" />
              {td('desktop.detailDuplicateItem')}
            </button>
          )}
          {onDelete && (
            <button type="button" className="dk-btn" onClick={onDelete} disabled={saving} style={{ flex: 1, justifyContent: 'center', gap: 8, background: '#FDECEC', color: '#B71C1C' }}>
              <Trash2 size={15} aria-hidden="true" />
              {td('desktop.detailDeleteItem')}
            </button>
          )}
        </div>
      )}
    </Modal>
    {confirmDialog}
    </>
  );
}
