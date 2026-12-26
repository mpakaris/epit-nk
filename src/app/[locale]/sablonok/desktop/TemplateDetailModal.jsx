'use client';

import { useState } from 'react';
import Modal from '@/components/Modal';
import { Copy } from 'lucide-react';
import { ENTRY_TYPE_COLOR, ENTRY_TYPE_TKEY, FORMULA_TKEY, FORMULA_COLOR } from '@/lib/templateStyles';
import { TRADE_COLOR } from './sablonShared';

export function TemplateDetailModal({ template, onClose, onDuplicate, isPremium, t }) {
  const [duplicating, setDuplicating] = useState(false);

  if (!template) return null;

  const entries = [...(template.template_entries || [])].sort((a, b) => a.sort_order - b.sort_order);
  const totalMaterial = entries.filter(e => e.entry_type === 'material').length;
  const totalLabour   = entries.filter(e => e.entry_type === 'labour').length;
  const tc = TRADE_COLOR[template.trade_key || template.trade] || TRADE_COLOR['általános'];

  return (
    <Modal isOpen={!!template} onClose={onClose} title={template.name} maxWidth="600px">
      {/* Meta badges */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
        <span style={{ height: 24, padding: '0 10px', borderRadius: 12, background: tc.bg, color: tc.fg, fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center' }}>
          {template.trade}
        </span>
        <span style={{ height: 24, padding: '0 10px', borderRadius: 12, background: '#0D336E', color: '#D0E6FF', fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center' }}>
          {t('labourEntries', { count: totalLabour })}
        </span>
        <span style={{ height: 24, padding: '0 10px', borderRadius: 12, background: '#1A4E28', color: '#D4F0DC', fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center' }}>
          {t('materialEntries', { count: totalMaterial })}
        </span>
      </div>
      {template.description && (
        <p style={{ margin: '0 0 16px', fontSize: 13, color: '#5A5F68', lineHeight: 1.5 }}>{template.description}</p>
      )}

      {/* Entry list */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        {entries.map((entry, idx) => {
          const ec = ENTRY_TYPE_COLOR[entry.entry_type] || ENTRY_TYPE_COLOR.other;
          const fc = FORMULA_COLOR[entry.qty_formula] || FORMULA_COLOR.fixed;
          return (
            <div key={entry.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderTop: idx > 0 ? '1px solid #F1F5F9' : 'none' }}>
              <span style={{ width: 24, height: 24, borderRadius: 12, background: '#F1F5F9', color: '#5A5F68', fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                {idx + 1}
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#0E1116', lineHeight: 1.3 }}>{entry.name}</div>
                <div style={{ display: 'flex', gap: 5, marginTop: 4, flexWrap: 'wrap' }}>
                  <span style={{ height: 20, padding: '0 8px', borderRadius: 10, background: ec.bg, color: ec.fg, fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center' }}>
                    {t(ENTRY_TYPE_TKEY[entry.entry_type] || 'entryTypeOther')}
                  </span>
                  <span style={{ height: 20, padding: '0 8px', borderRadius: 10, background: fc.bg, color: fc.fg, fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center' }}>
                    {entry.qty_formula === 'fixed'
                      ? `${entry.qty_rate} ${entry.unit}`
                      : `${entry.qty_rate} ${entry.unit}/${t(FORMULA_TKEY[entry.qty_formula] || 'formulaArea')}`}
                  </span>
                </div>
              </div>
              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                {entry.suggested_price_huf != null ? (
                  <>
                    <div style={{ fontSize: 13, fontWeight: 800, color: '#0E1116', whiteSpace: 'nowrap' }}>
                      {entry.suggested_price_huf.toLocaleString('hu-HU')} Ft
                    </div>
                    <div style={{ fontSize: 11, color: '#5A5F68', marginTop: 1 }}>/ {entry.unit}</div>
                  </>
                ) : (
                  <span style={{ fontSize: 12, color: '#94A3B8', fontStyle: 'italic' }}>{t('ownPrice')}</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Duplicate */}
      {onDuplicate && (
        <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid #F1F5F9' }}>
          <button
            type="button"
            onClick={async () => {
              setDuplicating(true);
              try { await onDuplicate(template); } catch {}
              setDuplicating(false);
            }}
            disabled={duplicating}
            className="dk-btn dk-btn-l"
            style={{ width: '100%', opacity: duplicating ? 0.6 : 1 }}
          >
            <Copy size={16} aria-hidden="true" />
            {duplicating ? '…' : t('duplicateBtn')}
          </button>
        </div>
      )}
    </Modal>
  );
}
