'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useReadOnlyUpgradeContext } from '@/context/ReadOnlyUpgradeContext';
import { Plus, Trash2, FileText, Edit3, Clipboard, MoreHorizontal, Search, Camera, Ruler, Pencil, Sparkles } from 'lucide-react';
import { ITEM_TYPE_ORDER, ITEM_TYPE_ICONS, ITEM_TYPE_COLORS, ITEM_TYPE_LABEL_KEYS, inferType } from '@/app/[locale]/felmeres/[id]/components/itemTypes';
import { huf, ProductThumb } from '@/components/desktop/ProductPicker';
import { Suggestions, costTotals } from '@/app/[locale]/felmeres/[id]/desktop/SurveyAiAndProperty';
import { LIMIT } from '@/lib/textLimits';

// ── Pod colour palette — index-derived, stable ────────────────────────────────
export const POD_COLORS = [
  { c: '#2F5BFF', tint: '#E3EAFF', ink: '#1B3AA8' }, // blue
  { c: '#C2562B', tint: '#FBE6DC', ink: '#8A3512' }, // orange
  { c: '#6D3FD1', tint: '#EDE9FF', ink: '#4A2A9A' }, // violet
  { c: '#B8456B', tint: '#FDEAF0', ink: '#7D2047' }, // rose
  { c: '#0E7490', tint: '#CFFAFE', ink: '#164E63' }, // cyan
  { c: '#B45309', tint: '#FEF3C7', ink: '#78350F' }, // amber
  { c: '#15803D', tint: '#DCFCE7', ink: '#14532D' }, // green
  { c: '#6B21A8', tint: '#F3E8FF', ink: '#581C87' }, // purple
];

export function getPodColor(idx) { return POD_COLORS[idx % POD_COLORS.length]; }

export function entryArea(entry) {
  const w = Number(entry?.width_m) || 0;
  const l = Number(entry?.length_m) || 0;
  if (!w || !l) return null;
  return `${(w * l).toFixed(1).replace('.', ',')} m²`;
}

// ── SectionPod ────────────────────────────────────────────────────────────────
export function SectionPod({
  entry, idx, allItems, drawings, canAdd, canEditFn, surveyId,
  isReadOnly, isCollectiveFrozen, canInteract,
  isOpen, onToggle,
  openMenuId, onMenuToggle,
  onAddItem, onEditItem,
  onRename, onApplyTemplate, onMeasurements, onNotes, onMedia, onDrawings, onDeleteEntry,
  onAi, onAccept, onReject, isNew,
}) {
  const tm = useTranslations('mobilePods');
  const t  = useTranslations('surveyDetail');
  const ts = useTranslations('surveys');
  const { openUpgrade, openContactOwner } = useReadOnlyUpgradeContext();
  const [itemSearch, setItemSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');

  const pc         = getPodColor(idx);
  const isMenuOpen = openMenuId === entry.id;
  const roomItems  = allItems.filter(item => item.entry_id === entry.id);
  const entryItems = roomItems.filter(item => item.is_confirmed !== false);
  const pending    = roomItems.filter(item => item.is_confirmed === false);
  const cost       = costTotals(entryItems);
  const area       = entryArea(entry);

  useEffect(() => {
    if (!isOpen) { setItemSearch(''); setTypeFilter('all'); }
  }, [isOpen]);

  const filtered = itemSearch.trim()
    ? entryItems.filter(i => i.description?.toLowerCase().includes(itemSearch.toLowerCase()))
    : entryItems;
  const display = typeFilter === 'all' ? filtered : filtered.filter(i => inferType(i) === typeFilter);

  return (
    <div className="dk-card" style={{ padding: 0 }}>

      {/* ── Pod header ── */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 14px 0 0', background: pc.c, minHeight: 60, borderRadius: isOpen ? '24px 24px 0 0' : 24 }}>

        {/* Toggle area — takes up most of the row */}
        <button type="button" onClick={onToggle}
          style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 10, background: 'transparent', border: 0, cursor: 'pointer', color: '#fff', padding: '14px 0 14px 16px', textAlign: 'left', minWidth: 0 }}>
          <span style={{ width: 10, height: 10, borderRadius: 5, background: 'rgba(255,255,255,0.35)', flexShrink: 0 }} aria-hidden="true" />
          <span style={{ flex: 1, fontSize: 16, fontWeight: 700, letterSpacing: '-0.01em', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {entry.name}
          </span>
          {isNew && <span className="dk-badge" style={{ background: '#FFF1E0', color: '#8A4200', flexShrink: 0 }}>{tm('newReopenedBadge')}</span>}
          {pending.length > 0 && <span className="dk-badge" style={{ background: '#fff', color: '#0A7F72', flexShrink: 0 }}>+{pending.length}</span>}
          <span style={{ height: 26, padding: '0 10px', borderRadius: 13, background: 'rgba(255,255,255,.18)', fontSize: 13, fontWeight: 700, display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
            {entryItems.length} {ts('desktop.detailLabelItem')}
          </span>
          {area && (
            <span style={{ height: 26, padding: '0 10px', borderRadius: 13, background: 'rgba(255,255,255,.18)', fontSize: 13, fontWeight: 700, display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
              {area}
            </span>
          )}
        </button>

        {/* Add item button — only when open */}
        {isOpen && canAdd && (
          <button type="button" onClick={() => onAddItem(entry.id)}
            style={{ display: 'flex', alignItems: 'center', gap: 5, height: 32, padding: '0 12px', border: 0, borderRadius: 16, background: 'rgba(255,255,255,.22)', color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer', flexShrink: 0 }}>
            <Plus size={14} aria-hidden="true" />
            {ts('desktop.detailAddItemBtn')}
          </button>
        )}

        {canAdd && (
          <button type="button" onClick={onAi}
            style={{ display: 'flex', alignItems: 'center', gap: 5, height: 32, padding: '0 12px', border: 0, borderRadius: 16, background: '#fff', color: '#0E1116', fontSize: 13, fontWeight: 700, cursor: 'pointer', flexShrink: 0 }}>
            <Sparkles size={14} aria-hidden="true" />
            {tm('roomAiSuggest')}
          </button>
        )}

        {/* Context menu */}
        <div style={{ position: 'relative', flexShrink: 0 }}>
          <button type="button"
            onClick={(e) => { e.stopPropagation(); onMenuToggle(isMenuOpen ? null : entry.id); }}
            style={{ width: 36, height: 36, border: 0, borderRadius: 18, background: 'rgba(255,255,255,.18)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
            <MoreHorizontal size={18} aria-hidden="true" />
          </button>
          {isMenuOpen && (
            <div onClick={e => e.stopPropagation()}
              style={{ position: 'absolute', right: 0, top: 42, zIndex: 50, background: '#fff', borderRadius: 14, boxShadow: '0 8px 24px -8px rgba(0,0,0,.35), 0 2px 8px -2px rgba(0,0,0,.12)', padding: 6, minWidth: 210 }}>
              {[
                { icon: Edit3,     label: ts('desktop.renameSection'),     action: isCollectiveFrozen ? openContactOwner : isReadOnly ? openUpgrade : onRename,       danger: false },
                { icon: Clipboard, label: ts('desktop.applyTemplate'),     action: isCollectiveFrozen ? openContactOwner : isReadOnly ? openUpgrade : onApplyTemplate, danger: false },
                { icon: Ruler,     label: ts('desktop.detailDimsTitle'),   action: onMeasurements,   danger: false },
                { icon: FileText,  label: ts('desktop.detailNotesTitle'),  action: onNotes,           danger: false },
                { icon: Camera,    label: ts('desktop.detailMediaTitle'),  action: onMedia,           danger: false },
                { icon: Pencil,    label: ts('desktop.detailDrawingsTitle'), action: onDrawings,       danger: false },
                ...(onDeleteEntry ? [{ icon: Trash2, label: ts('desktop.detailDeleteSection'), action: isReadOnly ? openUpgrade : onDeleteEntry, danger: true }] : []),
              ].map(({ icon: Icon, label, action, danger }) => (
                <button key={label} type="button"
                  onClick={() => { action(); onMenuToggle(null); }}
                  style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '9px 12px', border: 0, borderRadius: 10, background: danger ? '#FDECEC' : 'transparent', fontSize: 14, fontWeight: 600, color: danger ? '#B71C1C' : '#0E1116', cursor: 'pointer', textAlign: 'left' }}>
                  <Icon size={15} aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── Pod body ── */}
      {isOpen && (
        <div style={{ overflow: 'hidden', borderRadius: '0 0 24px 24px' }}>
          {/* Filter bar */}
          <div className="scroll-x-hidden" style={{ display: 'flex', gap: 8, padding: '10px 16px', flexWrap: 'nowrap', overflowX: 'auto', background: '#F8F8F9', borderBottom: '1px solid #EDEBE5', alignItems: 'center' }}>
            <label style={{ position: 'relative', display: 'block', flexShrink: 0 }}>
              <span style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: '#5A5F68', display: 'flex', pointerEvents: 'none' }}>
                <Search size={15} aria-hidden="true" />
              </span>
              <input maxLength={LIMIT.search} className="dk-input" placeholder={ts('desktop.detailSearchItems')} value={itemSearch} onChange={e => setItemSearch(e.target.value)}
                style={{ paddingLeft: 32, height: 36, width: 190, background: '#fff', boxShadow: 'none', borderRadius: 18, fontSize: 13 }} />
            </label>
            <button className="dk-chip" onClick={() => setTypeFilter('all')}
              style={{ background: typeFilter === 'all' ? pc.c : '#fff', color: typeFilter === 'all' ? '#fff' : '#5A5F68', flexShrink: 0, height: 36 }}>
              {ts('desktop.filterAll')} ({filtered.length})
            </button>
            {ITEM_TYPE_ORDER.map(type => {
              const cnt = filtered.filter(i => inferType(i) === type).length;
              return (
                <button key={type} className="dk-chip" onClick={() => cnt > 0 && setTypeFilter(type)}
                  style={{ background: typeFilter === type ? pc.c : '#fff', color: typeFilter === type ? '#fff' : '#5A5F68', flexShrink: 0, height: 36, opacity: cnt === 0 ? 0.35 : 1, cursor: cnt === 0 ? 'default' : 'pointer' }}>
                  {t(ITEM_TYPE_LABEL_KEYS[type])} ({cnt})
                </button>
              );
            })}
          </div>

          {/* Column headers — quote style */}
          {display.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: '96px 1fr 80px 70px', padding: '0 18px', height: 40, alignItems: 'center', gap: 12, borderTop: '1px solid #EDEBE5', fontSize: 11, fontWeight: 700, letterSpacing: '.07em', textTransform: 'uppercase', color: '#5A5F68' }}>
              <span>{ts('desktop.detailColType')}</span>
              <span>{ts('desktop.detailColItem')}</span>
              <span>{ts('desktop.detailColQty')}</span>
              <span>{ts('desktop.detailColUnit')}</span>
            </div>
          )}

          {/* Empty state */}
          {display.length === 0 && (
            <div style={{ padding: '10px 18px', fontSize: 13, color: '#8A8F98', fontStyle: 'italic', borderTop: '1px solid #EDEBE5' }}>
              {ts('desktop.detailNoItems')}
            </div>
          )}

          {/* Quick-access: media + sketches — always visible when pod is open */}
          {canInteract && (
            <div style={{ display: 'flex', gap: 8, padding: '8px 16px', borderTop: '1px solid #EDEBE5', background: '#F8F8F9' }}>
              <button type="button" onClick={onMedia}
                style={{ display: 'flex', alignItems: 'center', gap: 6, height: 32, padding: '0 12px', border: 0, borderRadius: 16, background: '#fff', color: '#5A5F68', fontSize: 13, fontWeight: 600, cursor: 'pointer', boxShadow: '0 1px 3px rgba(0,0,0,0.08)' }}>
                <Camera size={14} aria-hidden="true" />
                {ts('desktop.detailMediaTitle')}
              </button>
              <button type="button" onClick={onDrawings}
                style={{ display: 'flex', alignItems: 'center', gap: 6, height: 32, padding: '0 12px', border: 0, borderRadius: 16, background: '#fff', color: '#5A5F68', fontSize: 13, fontWeight: 600, cursor: 'pointer', boxShadow: '0 1px 3px rgba(0,0,0,0.08)' }}>
                <Edit3 size={14} aria-hidden="true" />
                {ts('desktop.detailDrawingsTitle')}
              </button>
            </div>
          )}

          <Suggestions items={pending} canAct={canAdd} onAccept={onAccept} onReject={onReject}
            typeLabel={item => t(ITEM_TYPE_LABEL_KEYS[inferType(item)])} />

          {/* Item rows — flat, quote style */}
          {display.map(item => {
            const type      = inferType(item);
            const TypeIcon  = ITEM_TYPE_ICONS[type]  || MoreHorizontal;
            const typeColor = ITEM_TYPE_COLORS[type] || ITEM_TYPE_COLORS.other;
            return (
              <button key={item.id} type="button"
                onClick={() => onEditItem(item)}
                style={{ display: 'grid', gridTemplateColumns: '96px 1fr 80px 70px', padding: '0 18px', minHeight: 60, alignItems: 'center', gap: 12, borderTop: '1px solid #EDEBE5', fontSize: 14, fontWeight: 600, cursor: 'pointer', background: 'transparent', border: 'none', borderTopWidth: 1, borderTopStyle: 'solid', borderTopColor: '#EDEBE5', width: '100%', textAlign: 'left' }}>
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 9px', borderRadius: 12, background: typeColor.bg, color: typeColor.color, border: `1px solid ${typeColor.border}`, fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap' }}>
                    <TypeIcon size={10} aria-hidden="true" />
                    {t(ITEM_TYPE_LABEL_KEYS[type])}
                  </span>
                </span>
                <span style={{ minWidth: 0, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {item.description}
                  {item.notes && <span style={{ fontSize: 12, color: '#8A8F98', fontWeight: 500, marginLeft: 6 }}>{item.notes}</span>}
                  {(item.pricing_product_name || item.suggested_price_huf != null) && (
                    <span style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 3 }}>
                      {item.pricing_product_name && <ProductThumb url={item.pricing_product_image_url} size={28} />}
                      <span className="dk-m" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {[item.pricing_product_name, item.suggested_price_huf != null && tm('itemPriceHuf', { amount: huf(item.suggested_price_huf) })].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                  )}
                </span>
                <span style={{ color: '#5A5F68' }}>{item.quantity != null ? item.quantity : ''}</span>
                <span style={{ color: '#5A5F68' }}>{item.unit || ''}</span>
              </button>
            );
          })}

          {cost.total > 0 && (
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 18, padding: '10px 18px', borderTop: '1px solid #EDEBE5', fontSize: 13 }}>
              <span>{tm('roomMaterialCostLabel')}: <b>{tm('itemPriceHuf', { amount: huf(cost.material) })}</b></span>
              <span>{tm('roomLabourCostLabel')}: <b>{tm('itemPriceHuf', { amount: huf(cost.labour) })}</b></span>
              <span>{tm('roomTotalCostLabel')}: <b>{tm('itemPriceHuf', { amount: huf(cost.total) })}</b></span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
