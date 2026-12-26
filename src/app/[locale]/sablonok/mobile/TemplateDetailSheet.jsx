'use client';

import { useState } from 'react';
import { useLocale } from 'next-intl';
import { useApp } from '@/context/AppContext';
import { TEMPLATE_SECTIONS, groupEntriesBySections } from '@/lib/templateSections';
import Sheet from '@/components/mobile/Sheet';
import { useScrollLock } from '@/hooks/useScrollLock';
import { ENTRY_TYPE_COLOR, ENTRY_TYPE_TKEY, FORMULA_TKEY, FORMULA_COLOR } from '@/lib/templateStyles';
import { TRADE_COLOR, sectionTint } from './sablonShared';

export function TemplateDetailSheet({ template, onClose, onDuplicate, t, canDuplicate = true }) {
  const [duplicating,       setDuplicating]       = useState(false);
  const [openSection,       setOpenSection]        = useState(null); // one at a time
  const [dupeUpgradeOpen,   setDupeUpgradeOpen]    = useState(false);
  const { isDemoMode } = useApp();
  const locale = useLocale();
  useScrollLock(Boolean(template));
  if (!template) return null;

  const toggleSection = (key) => setOpenSection(prev => prev === key ? null : key);
  const entries = [...(template.template_entries || [])].sort((a, b) => a.sort_order - b.sort_order);
  const totalMaterial = entries.filter(e => e.entry_type === 'material').length;
  const totalLabour   = entries.filter(e => e.entry_type === 'labour').length;
  const tc = TRADE_COLOR[template.trade_key || template.trade] || TRADE_COLOR['általános'];
  const isAiTemplate  = template.source === 'ai_generated';
  const sectionGroups = isAiTemplate
    ? []
    : groupEntriesBySections(entries, template, locale).filter(sg => sg.entries.length > 0);
  const flatEntries   = isAiTemplate
    ? [...entries].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
    : [];

  return (
    <>
      <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(14,17,22,0.55)', zIndex: 400, backdropFilter: 'blur(2px)' }} />
      <div style={{ position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 401, background: '#fff', borderRadius: '28px 28px 0 0', boxShadow: '0 -4px 32px rgba(0,0,0,0.22)', height: '92svh', maxHeight: '92svh', display: 'flex', flexDirection: 'column', paddingBottom: 'env(safe-area-inset-bottom)' }}>
        {/* Sticky header — handle + title + close only */}
        <div style={{ flexShrink: 0, padding: '10px 16px 12px', borderBottom: '1px solid #F1F5F9' }}>
          <div style={{ width: 40, height: 4, borderRadius: 2, background: '#E2E8F0', margin: '0 auto 12px' }} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h2 style={{ flex: 1, margin: 0, fontSize: 18, fontWeight: 800, lineHeight: 1.2, color: '#0E1116',
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {template.name}
            </h2>
            <button onClick={onClose} aria-label={t('closeBtn')}
              style={{ width: 36, height: 36, borderRadius: 18, border: 0, background: '#F1F5F9', color: '#5A5F68',
                display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>
            </button>
          </div>
        </div>
        {/* Scrollable body — trade badge, description, counts, section pods */}
        <div className="scroll-y-hidden" style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '12px 16px 0', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ flexShrink: 0, paddingBottom: 4 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', height: 22, padding: '0 10px', borderRadius: 11,
              background: tc.bg, color: tc.fg, fontSize: 11, fontWeight: 700, marginBottom: 8 }}>
              {template.trade}
            </span>
            {template.description && (
              <p style={{ margin: '0 0 10px', fontSize: 13, color: '#5A5F68', lineHeight: 1.4 }}>{template.description}</p>
            )}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ height: 24, padding: '0 10px', borderRadius: 12, background: '#0D336E', color: '#D0E6FF',
                fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center' }}>
                {t('labourEntries', { count: totalLabour })}
              </span>
              <span style={{ height: 24, padding: '0 10px', borderRadius: 12, background: '#1A4E28', color: '#D4F0DC',
                fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center' }}>
                {t('materialEntries', { count: totalMaterial })}
              </span>
            </div>
          </div>
          {sectionGroups.map((sg) => {
            const secDef  = TEMPLATE_SECTIONS.find(s => s.key === sg.key);
            const color   = secDef?.color ?? '#888';
            const isOpen  = openSection === sg.key;
            return (
              <div key={sg.key} style={{ borderRadius: 16, overflow: 'hidden', flexShrink: 0,
                boxShadow: '0 2px 8px -4px rgba(0,0,0,0.18), 0 1px 2px rgba(0,0,0,0.06)' }}>
                {/* Pod header */}
                <button type="button" onClick={() => toggleSection(sg.key)}
                  style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10,
                    padding: '0 14px', height: 48, background: sectionTint(color, 0.09),
                    border: 0, cursor: 'pointer', textAlign: 'left' }}>
                  <span style={{ flex: 1, fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{sg.name}</span>
                  <span style={{ height: 20, padding: '0 8px', borderRadius: 10, background: sectionTint(color, 0.15),
                    color: color, fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
                    {sg.entries.length}
                  </span>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round"
                    style={{ transform: isOpen ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s', flexShrink: 0 }} aria-hidden="true">
                    <path d="M9 18l6-6-6-6"/>
                  </svg>
                </button>
                {/* Pod body */}
                {isOpen && (
                  <div style={{ background: '#fff' }}>
                    {sg.entries.map((entry, ei) => {
                      const ec = ENTRY_TYPE_COLOR[entry.entry_type] || ENTRY_TYPE_COLOR.other;
                      const fc = FORMULA_COLOR[entry.qty_formula] || FORMULA_COLOR.fixed;
                      return (
                        <div key={entry.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 16px',
                          borderTop: ei === 0 ? `1px solid ${sectionTint(color, 0.15)}` : '1px solid #F5F3EE' }}>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: 14, fontWeight: 700, color: '#0E1116', lineHeight: 1.3 }}>{entry.name}</div>
                            <div style={{ display: 'flex', gap: 5, marginTop: 4, flexWrap: 'wrap' }}>
                              <span style={{ height: 20, padding: '0 8px', borderRadius: 10, background: ec.bg, color: ec.fg,
                                fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center' }}>
                                {t(ENTRY_TYPE_TKEY[entry.entry_type] || 'entryTypeOther')}
                              </span>
                              <span style={{ height: 20, padding: '0 8px', borderRadius: 10, background: fc.bg, color: fc.fg,
                                fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center' }}>
                                {entry.qty_formula === 'fixed'
                                  ? `${entry.qty_rate} ${entry.unit}`
                                  : `${entry.qty_rate} ${entry.unit}/${t(FORMULA_TKEY[entry.qty_formula] || 'formulaArea')}`}
                              </span>
                            </div>
                          </div>
                          <div style={{ textAlign: 'right', flexShrink: 0 }}>
                            {entry.suggested_price_huf != null ? (
                              <>
                                <div style={{ fontSize: 13, fontWeight: 800, color: '#0E1116', fontFamily: 'var(--font-mono)', whiteSpace: 'nowrap' }}>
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
                )}
              </div>
            );
          })}
          {/* Flat list for AI-generated templates — no section taxonomy */}
          {isAiTemplate && flatEntries.length > 0 && (
            <div style={{ borderRadius: 16, overflow: 'hidden', flexShrink: 0,
              boxShadow: '0 2px 8px -4px rgba(0,0,0,0.18), 0 1px 2px rgba(0,0,0,0.06)' }}>
              {flatEntries.map((entry, ei) => {
                const ec = ENTRY_TYPE_COLOR[entry.entry_type] || ENTRY_TYPE_COLOR.other;
                const fc = FORMULA_COLOR[entry.qty_formula] || FORMULA_COLOR.fixed;
                return (
                  <div key={entry.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 16px',
                    background: '#fff', borderTop: ei === 0 ? 'none' : '1px solid #F5F3EE' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 700, color: '#0E1116', lineHeight: 1.3 }}>{entry.name}</div>
                      <div style={{ display: 'flex', gap: 5, marginTop: 4, flexWrap: 'wrap' }}>
                        <span style={{ height: 20, padding: '0 8px', borderRadius: 10, background: ec.bg, color: ec.fg,
                          fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center' }}>
                          {t(ENTRY_TYPE_TKEY[entry.entry_type] || 'entryTypeOther')}
                        </span>
                        <span style={{ height: 20, padding: '0 8px', borderRadius: 10, background: fc.bg, color: fc.fg,
                          fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center' }}>
                          {entry.qty_formula === 'fixed'
                            ? `${entry.qty_rate} ${entry.unit}`
                            : `${entry.qty_rate} ${entry.unit}/${t(FORMULA_TKEY[entry.qty_formula] || 'formulaArea')}`}
                        </span>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      {entry.suggested_price_huf != null ? (
                        <>
                          <div style={{ fontSize: 13, fontWeight: 800, color: '#0E1116', fontFamily: 'var(--font-mono)', whiteSpace: 'nowrap' }}>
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
          )}
          {!isAiTemplate && sectionGroups.length === 0 && (
            <div style={{ padding: '20px', fontSize: 13, color: '#8A8F97', textAlign: 'center' }}>
              {t('aiPreviewEmpty')}
            </div>
          )}
          <div style={{ height: 20, flexShrink: 0 }} />
        </div>
        {onDuplicate && (
          <div style={{ padding: '8px 20px 12px', flexShrink: 0, borderTop: '1px solid #F1F5F9' }}>
            <button
              type="button"
              onClick={async () => { if (!canDuplicate) { setDupeUpgradeOpen(true); return; } setDuplicating(true); try { await onDuplicate(template); } catch {} setDuplicating(false); }}
              disabled={duplicating}
              style={{ width: '100%', height: 54, border: 0, borderRadius: 27, background: '#1E293B', color: '#fff', fontSize: 16, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: duplicating ? 0.6 : 1 }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
              {duplicating ? '…' : t('duplicateBtn')}
            </button>
          </div>
        )}
      </div>

      {dupeUpgradeOpen && (
        <Sheet isOpen onClose={() => setDupeUpgradeOpen(false)} title={t('addTmplUpgradeTitle')} zIndex={402}>
          <p style={{ margin: '0 0 16px', fontSize: 14, color: '#5A5F68', lineHeight: 1.6 }}>{t('addTmplUpgradeBody')}</p>
          <a
            href={isDemoMode ? '/demo/elofizetes' : '/elofizetes'}
            onClick={() => setDupeUpgradeOpen(false)}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 60, borderRadius: 30, background: 'var(--m-ink, #0E1116)', color: '#fff', fontSize: 15, fontWeight: 800, textDecoration: 'none' }}
          >
            {t('addTmplUpgradeCta')}
          </a>
        </Sheet>
      )}
    </>
  );
}
