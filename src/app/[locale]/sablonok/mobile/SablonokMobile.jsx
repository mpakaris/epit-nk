'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations, useLocale } from 'next-intl';
import { useApp } from '@/context/AppContext';
import { getEffectiveTier } from '@/lib/featureGates';
import { UNIT_I18N } from '@/lib/constants';
import { TEMPLATE_SECTIONS, groupEntriesBySections, getSectionName } from '@/lib/templateSections';
import UpgradeModal from '@/components/UpgradeModal';
import Sheet from '@/components/mobile/Sheet';
import { useScrollLock } from '@/hooks/useScrollLock';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';

// ─── Constants ───────────────────────────────────────────────────────────────

const ENTRY_TYPE_COLOR = {
  material:  { bg: '#1A4E28', fg: '#D4F0DC' },
  labour:    { bg: '#0D336E', fg: '#D0E6FF' },
  equipment: { bg: '#6E2E0A', fg: '#FFE0C8' },
  transport: { bg: '#50167A', fg: '#EDD8FF' },
  other:     { bg: '#303030', fg: '#E8E8E8' },
};

const ENTRY_TYPE_TKEY = {
  material:  'entryTypeMaterial',
  labour:    'entryTypeLabour',
  equipment: 'entryTypeEquipment',
  transport: 'entryTypeTransport',
  other:     'entryTypeOther',
};

const FORMULA_TKEY = {
  area:      'formulaArea',
  perimeter: 'formulaPerimeter',
  wall_area: 'formulaWallArea',
  fixed:     'formulaFixed',
};

const FORMULA_COLOR = {
  area:      { bg: '#0A4E42', fg: '#C8F0EA' },
  perimeter: { bg: '#52360A', fg: '#FFE8BC' },
  wall_area: { bg: '#330A54', fg: '#EDD8FF' },
  fixed:     { bg: '#252535', fg: '#DCDCF0' },
};

const TRADE_ORDER = [
  'burkoló', 'festő', 'gipszkartonos', 'kőműves',
  'vízszerelő', 'fűtésszerelő', 'gázszerelő', 'villanyszerelő',
  'ács', 'parkettás', 'általános',
];

const TRADE_I18N_KEY = {
  'burkoló':        'tradeBurkolo',
  'festő':          'tradeFesto',
  'gipszkartonos':  'tradeGipszkartonos',
  'kőműves':        'tradeKomuves',
  'vízszerelő':     'tradeVizszerelo',
  'villanyszerelő': 'tradeVillanyszerelo',
  'ács':            'tradeAcs',
  'általános':      'tradeAltalanos',
};

const TRADE_COLOR = {
  'burkoló':        { bg: '#C2410C', fg: '#fff' },  // orange-700
  'festő':          { bg: '#7E22CE', fg: '#fff' },  // purple-700
  'gipszkartonos':  { bg: '#1D4ED8', fg: '#fff' },  // blue-700
  'kőműves':        { bg: '#B91C1C', fg: '#fff' },  // red-700
  'vízszerelő':     { bg: '#0369A1', fg: '#fff' },  // sky-700
  'villanyszerelő': { bg: '#B45309', fg: '#fff' },  // amber-700
  'ács':            { bg: '#15803D', fg: '#fff' },  // green-700
  'fűtésszerelő':  { bg: '#0F766E', fg: '#fff' },  // teal-700
  'gázszerelő':    { bg: '#4338CA', fg: '#fff' },  // indigo-700
  'parkettás':     { bg: '#92400E', fg: '#fff' },  // brown/amber-800
  'általános':      { bg: '#374151', fg: '#fff' },  // gray-700
};

function sectionTint(hex, alpha = 0.1) {
  const r = parseInt(hex.slice(1,3),16), g = parseInt(hex.slice(3,5),16), b = parseInt(hex.slice(5,7),16);
  return `rgba(${r},${g},${b},${alpha})`;
}

const HEADER_BG = '#15181E';
const FLD = {
  height: 56, border: 0, borderRadius: 18, background: '#fff', padding: '0 16px',
  fontSize: 17, fontWeight: 500, color: '#0E1116',
  boxShadow: '0 1px 0 rgba(14,17,22,0.05),0 8px 16px -12px rgba(14,17,22,0.4)',
  width: '100%', boxSizing: 'border-box', outline: 'none',
  fontFamily: "'Plus Jakarta Sans', sans-serif",
};

const ENTRY_TYPES = ['labour', 'material', 'other'];
const ENTRY_TYPE_LABEL_KEY = { labour: 'typeLabour', material: 'typeMaterial', other: 'typeFee' };
const TYPE_META_FORM = {
  labour:   { bg: '#fff7ed', fg: '#c2410c', border: '#fed7aa', dark: '#7c2d12' },
  material: { bg: '#eff6ff', fg: '#1d4ed8', border: '#bfdbfe', dark: '#1e3a8a' },
  other:    { bg: '#f1f5f9', fg: '#475569', border: '#cbd5e1', dark: '#1e293b' },
};
const ALL_UNITS = ['m²', 'm', 'fm', 'db', 'kg', 'l', 'zsák', 'h', 'nap', 'm³'];

// ─── TemplateDetailSheet ─────────────────────────────────────────────────────

function TemplateDetailSheet({ template, onClose, onDuplicate, t, canDuplicate = true }) {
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

// ─── TemplateTile ─────────────────────────────────────────────────────────────

function TemplateTile({ template, onSelect, t, showTrade = false }) {
  const tc = TRADE_COLOR[template.trade_key || template.trade] || TRADE_COLOR['általános'];
  const entries  = template.template_entries || [];
  const nLabour  = entries.filter(e => e.entry_type === 'labour').length;
  const nMat     = entries.filter(e => e.entry_type === 'material').length;
  const isAI     = template.source === 'ai_generated';
  return (
    <button
      onClick={() => onSelect(template)}
      style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '14px 12px 12px', borderRadius: 20, border: 0, background: '#fff', textAlign: 'left', cursor: 'pointer', minHeight: 108, width: '100%', boxShadow: 'inset 0 1px 0 #fff, 0 10px 20px -10px rgba(0,0,0,0.5), 0 2px 4px -1px rgba(0,0,0,0.2)', position: 'relative' }}
    >
      {isAI && (
        <span style={{ position: 'absolute', top: 10, right: 10, height: 18, padding: '0 7px', borderRadius: 9, background: '#1E3A5F', color: '#fff', fontSize: 10, fontWeight: 800, letterSpacing: '0.04em', display: 'inline-flex', alignItems: 'center' }}>
          {t('offerAiBadge')}
        </span>
      )}
      <span style={{ fontSize: 14, fontWeight: 800, color: '#0E1116', lineHeight: 1.3, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', paddingRight: isAI ? 28 : 0 }}>
        {template.name}
      </span>
      <div style={{ display: 'flex', gap: 5, marginTop: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        {showTrade && (
          <span style={{ height: 20, padding: '0 8px', borderRadius: 10, background: tc.bg, color: tc.fg, fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {template.trade}
          </span>
        )}
        <span style={{ height: 20, padding: '0 7px', borderRadius: 10, background: '#0D336E', color: '#D0E6FF', fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center' }}>
          {t('labourCount', { count: nLabour })}
        </span>
        <span style={{ height: 20, padding: '0 7px', borderRadius: 10, background: '#1A4E28', color: '#D4F0DC', fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center' }}>
          {t('materialCount', { count: nMat })}
        </span>
      </div>
    </button>
  );
}

// ─── SuggestionCard — full-width card for AI-generated suggestions in POD 2 ──

function SuggestionCard({ template, onSelect, t }) {
  const tc = TRADE_COLOR[template.trade_key || template.trade] || TRADE_COLOR['általános'];
  const nEntries = (template.template_entries || []).length;
  return (
    <button
      type="button"
      onClick={() => onSelect(template)}
      style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '14px', borderRadius: 20,
        border: 0, background: '#fff', textAlign: 'left', cursor: 'pointer', width: '100%',
        boxShadow: 'inset 0 1px 0 #fff, 0 10px 20px -10px rgba(0,0,0,0.5), 0 2px 4px -1px rgba(0,0,0,0.2)',
        position: 'relative' }}
    >
      {/* Lock badge */}
      {template.locked && (
        <span style={{ position: 'absolute', top: 10, right: 10, height: 18, padding: '0 7px',
          borderRadius: 9, background: '#374151', color: '#fff', fontSize: 10, fontWeight: 800,
          letterSpacing: '0.04em', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
          <svg width="9" height="9" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M17 11H7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2zM12 17a1 1 0 1 1 0-2 1 1 0 0 1 0 2zm5-6V9a5 5 0 0 0-10 0v2H5V9a7 7 0 1 1 14 0v2h-2z"/>
          </svg>
        </span>
      )}
      {/* AI badge — only for unlocked suggestions */}
      {!template.locked && template.source === 'ai_generated' && (
        <span style={{ position: 'absolute', top: 10, right: 10, height: 18, padding: '0 7px',
          borderRadius: 9, background: '#1E3A5F', color: '#fff', fontSize: 10, fontWeight: 800,
          letterSpacing: '0.04em', display: 'inline-flex', alignItems: 'center' }}>
          {t('offerAiBadge')}
        </span>
      )}
      {/* Name + chips */}
      <div style={{ paddingRight: 36 }}>
        <div style={{ fontFamily: 'var(--font-heading, "Bricolage Grotesque", sans-serif)',
          fontSize: 15, fontWeight: 800, color: '#0E1116', lineHeight: 1.3, marginBottom: 7 }}>
          {template.name}
        </div>
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
          <span style={{ height: 20, padding: '0 8px', borderRadius: 10, background: tc.bg, color: tc.fg,
            fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center' }}>
            {template.trade}
          </span>
          <span style={{ height: 20, padding: '0 8px', borderRadius: 10, background: '#E8E5DF', color: '#5A5F68',
            fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center' }}>
            {nEntries} {t('aiPreviewItemsShort')}
          </span>
          {template.quote_count > 0 && (
            <span style={{ height: 20, padding: '0 8px', borderRadius: 10, background: '#EEF4FF', color: '#1E3A5F',
              fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center' }}>
              {template.quote_count} {t('suggestionQuoteCount')}
            </span>
          )}
        </div>
      </div>
      {/* Rationale box */}
      {template.description && (
        <div style={{ background: '#F5F3EE', borderRadius: 12, padding: '10px 12px' }}>
          <div style={{ fontSize: 10, fontWeight: 800, color: '#5A5F68', textTransform: 'uppercase',
            letterSpacing: '0.07em', marginBottom: 5 }}>
            {t('suggestionRationaleLabel')}
          </div>
          <p style={{ margin: 0, fontSize: 13, color: '#0E1116', lineHeight: 1.5 }}>
            {template.description}
          </p>
        </div>
      )}
    </button>
  );
}

// ─── TileGrid ─────────────────────────────────────────────────────────────────

function TileGrid({ templates, onSelect, t, showTrade = false }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
      {templates.map(tmpl => (
        <TemplateTile key={tmpl.id} template={tmpl} onSelect={onSelect} t={t} showTrade={showTrade} />
      ))}
    </div>
  );
}

// ─── EntrySheet ───────────────────────────────────────────────────────────────

function EntrySheet({ initial, defaultSection = 'fo_munka', onSave, onSaveAndNext, onDelete, onClose, t }) {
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
            <input type="text" inputMode="decimal" value={qty || 0}
              onChange={e => { const v = parseFloat(e.target.value.replace(/,/g, '.')); setQty(isNaN(v) ? 0 : v); }}
              onFocus={e => e.target.select()}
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

// ─── Stepper UI helpers (defined outside to satisfy react-hooks rules) ────────

function StepHeader({ title, hasBack, onBack, onClose }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      {hasBack ? (
        <button type="button" onClick={onBack}
          style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: '#EFEDE6', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>
        </button>
      ) : <div style={{ width: 44 }} />}
      <span style={{ flex: 1, fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 20, fontWeight: 700, color: '#0E1116' }}>
        {title}
      </span>
      <button type="button" onClick={onClose}
        style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: '#EFEDE6', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
      </button>
    </div>
  );
}

function PrimaryBtn({ onClick, disabled, children }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      style={{ height: 60, border: 0, borderRadius: 30, background: disabled ? '#B9B5AA' : HEADER_BG, color: '#fff', fontSize: 17, fontWeight: 700, cursor: disabled ? 'default' : 'pointer', width: '100%' }}>
      {children}
    </button>
  );
}

// ─── TemplateFormSheet — multi-step stepper ───────────────────────────────────

function TemplateFormSheet({ mode, template, platform = [], onSave, onDelete, onClose, onDuplicate, t, locked = false }) {
  const locale = useLocale();
  const { isDemoMode } = useApp();
  const [lockedUpgradeOpen, setLockedUpgradeOpen] = useState(false);
  useScrollLock(true); // always mounted when open; Sheet children handle their own lock too

  // Navigation stack — allows back-tracking through the stepper
  const initStep   = (mode === 'edit' || mode === 'approve') ? 'manual' : 'start';
  const isApprove  = mode === 'approve';
  const [stepStack, setStepStack] = useState([initStep]);
  const step = stepStack[stepStack.length - 1];
  const goTo = (s) => setStepStack(prev => [...prev, s]);
  const goBack = () => setStepStack(prev => prev.length > 1 ? prev.slice(0, -1) : prev);

  // Shared form state
  const [name,              setName]              = useState(template?.name || '');
  const [trade,             setTrade]             = useState(template?.trade || '');
  const [sectionNamesCustom, setSectionNamesCustom] = useState(template?.section_names || {});
  const [entries,           setEntries]           = useState(() =>
    [...(template?.template_entries || [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
  );

  // Dirty check — only relevant in edit mode
  const entrySnapshot = (arr) => arr.map(e =>
    `${e.name}|${e.entry_type}|${e.unit}|${e.qty_rate}|${e.suggested_price_huf ?? ''}|${e.section ?? ''}|${e.pricing_product_id ?? ''}`
  ).join(';');
  const isDirty = mode !== 'edit' || (
    name !== (template?.name || '') ||
    trade !== (template?.trade || '') ||
    JSON.stringify(sectionNamesCustom) !== JSON.stringify(template?.section_names || {}) ||
    entrySnapshot(entries) !== entrySnapshot([...(template?.template_entries || [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)))
  );

  // Manual step — section expand state
  const [expandedSection, setExpandedSection] = useState('fo_munka');

  // Entry editing overlay
  const [entrySheet, setEntrySheet] = useState(null); // { section, entry: obj|null }

  // Section renaming
  const [renamingSection, setRenamingSection] = useState(null);
  const [renameValue,     setRenameValue]     = useState('');

  // Which path was chosen at start (determines where 'name' step leads)
  const [targetMethod, setTargetMethod] = useState('manual');

  // pick-default step — which trade pod is open, which template is expanded, which section open
  const [openTradePod,        setOpenTradePod]        = useState(null);
  const [openTemplate,        setOpenTemplate]        = useState(null); // template id
  const [openPreviewSection,  setOpenPreviewSection]  = useState(null); // section key

  // AI preview — which section pod is expanded
  const [expandedPreviewSection, setExpandedPreviewSection] = useState(null);

  // Save/delete state
  const [saving,      setSaving]      = useState(false);
  const [deleting,    setDeleting]    = useState(false);
  const [confirmDel,  setConfirmDel]  = useState(false);
  const [duplicating, setDuplicating] = useState(false);
  const [error,       setError]       = useState('');

  // AI generation state
  const [aiContext,    setAiContext]    = useState('');
  const [aiHourlyRate, setAiHourlyRate] = useState(10000);
  const [aiPhase,      setAiPhase]     = useState('idle'); // idle | analyzing | questions | generating | preview | error
  const [aiQuestions,  setAiQuestions] = useState([]);
  const [aiAnswers,    setAiAnswers]   = useState({});
  const [aiResult,     setAiResult]    = useState(null);
  const [aiError,      setAiError]     = useState('');
  const [aiLoadingMsg, setAiLoadingMsg] = useState(0); // cycles 0-2 during generating


  // Computed grouped entries
  const grouped = groupEntriesBySections(entries, { section_names: sectionNamesCustom }, locale);

  // ─── Entry sheet handlers ───────────────────────────────────────────────────

  const openEntryNew  = (sectionKey) => { if (locked) { setLockedUpgradeOpen(true); return; } setEntrySheet({ section: sectionKey, entry: null }); };
  const openEntryEdit = (entry)      => { if (locked) { setLockedUpgradeOpen(true); return; } setEntrySheet({ section: entry.section || 'fo_munka', entry }); };

  const handleSaveEntry = (fields) => {
    if (entrySheet.entry) {
      setEntries(prev => prev.map(e => e.id === entrySheet.entry.id ? { ...e, ...fields } : e));
    } else {
      setEntries(prev => [...prev, { ...fields, id: `local-${Date.now()}`, section: entrySheet.section }]);
    }
    setEntrySheet(null);
  };

  const handleSaveEntryAndNext = (fields) => {
    setEntries(prev => [...prev, { ...fields, id: `local-${Date.now()}`, section: entrySheet.section }]);
    setEntrySheet({ section: entrySheet.section, entry: null });
  };

  const handleDeleteEntry = () => {
    setEntries(prev => prev.filter(e => e.id !== entrySheet?.entry?.id));
    setEntrySheet(null);
  };

  // ─── Template save / delete ─────────────────────────────────────────────────

  const handleSave = async () => {
    if (locked) { setLockedUpgradeOpen(true); return; }
    if (!name.trim()) { setError(t('formNameRequired')); return; }
    setSaving(true); setError('');
    try {
      await onSave({
        name: name.trim(),
        trade: trade.trim() || 'általános',
        section_names: Object.keys(sectionNamesCustom).length ? sectionNamesCustom : null,
        entries,
      }, template?.id, isApprove);
      onClose();
    } catch (e) { setError(e.message || t('formNameRequired')); }
    finally { setSaving(false); }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try { await onDelete(template.id); onClose(); }
    catch (e) { setError(e.message); setDeleting(false); }
  };

  const handleDuplicate = async () => {
    if (locked) { setLockedUpgradeOpen(true); return; }
    setDuplicating(true);
    try { await onDuplicate(template); }
    catch {}
    setDuplicating(false);
  };

  // ─── Section rename ─────────────────────────────────────────────────────────

  const startRename = (key, currentName) => { setRenamingSection(key); setRenameValue(currentName); };
  const commitRename = () => {
    if (renamingSection && renameValue.trim()) {
      setSectionNamesCustom(prev => ({ ...prev, [renamingSection]: renameValue.trim() }));
    }
    setRenamingSection(null); setRenameValue('');
  };

  // ─── Entry sheet override — renders on top ──────────────────────────────────

  if (entrySheet !== null) {
    return (
      <EntrySheet
        initial={entrySheet.entry}
        defaultSection={entrySheet.section}
        onSave={handleSaveEntry}
        onSaveAndNext={!entrySheet.entry ? handleSaveEntryAndNext : undefined}
        onDelete={entrySheet.entry ? handleDeleteEntry : undefined}
        onClose={() => setEntrySheet(null)}
        t={t}
      />
    );
  }

  // ─── STEP: start ────────────────────────────────────────────────────────────

  if (step === 'start') {
    const startCard = (icon, accent, title, desc, onClick) => (
      <button type="button" onClick={onClick}
        style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '20px', borderRadius: 22, border: '1.5px solid #E8E5DF', background: '#fff', cursor: 'pointer', textAlign: 'left', boxShadow: '0 6px 20px -8px rgba(0,0,0,0.25)', width: '100%' }}>
        <div style={{ width: 52, height: 52, borderRadius: 26, background: accent, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          {icon}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 16, fontWeight: 800, color: '#0E1116' }}>{title}</div>
          <div style={{ fontSize: 13, color: '#5A5F68', marginTop: 3, lineHeight: 1.4 }}>{desc}</div>
        </div>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#C0BDB8" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>
      </button>
    );

    return (
      <Sheet onClose={onClose} ariaLabel={t('stepNewTitle')} maxHeight="96svh" zIndex={401} gap={14}>
        <StepHeader title={t('stepNewTitle')} hasBack={false} onBack={goBack} onClose={onClose} />

        {/* Option 1: Empty — manual */}
        {startCard(
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M12 8v8M8 12h8"/></svg>,
          HEADER_BG,
          t('startEmpty'),
          t('startEmptyDesc'),
          () => { setTargetMethod('manual'); goTo('name'); }
        )}

        {/* Option 2: Empty — AI fills */}
        {startCard(
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 2l1.6 4.8H18l-3.6 2.8 1.4 4.4L12 11.6 8.2 14l1.4-4.4L6 6.8h4.4z"/><circle cx="12" cy="20" r="1.5" fill="#fff" stroke="none"/></svg>,
          '#1E3A5F',
          t('startAi'),
          t('startAiDesc'),
          () => { setTargetMethod('ai'); goTo('name'); }
        )}

        {/* Option 3: From platform default */}
        {platform.length > 0 && startCard(
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>,
          '#C4860A',
          t('startFromDefault'),
          t('startFromDefaultDesc'),
          () => { setTargetMethod('manual'); goTo('pick-default'); }
        )}
      </Sheet>
    );
  }

  // ─── STEP: pick-default ─────────────────────────────────────────────────────

  if (step === 'pick-default') {
    const groups = {};
    for (const tmpl of platform) {
      const key = tmpl.trade_key || tmpl.trade;
      if (!groups[key]) groups[key] = { label: tmpl.trade, items: [] };
      groups[key].items.push(tmpl);
    }
    const orderedTrades = [
      ...TRADE_ORDER.filter(k => groups[k]),
      ...Object.keys(groups).filter(k => !TRADE_ORDER.includes(k)).sort(),
    ];

    const pickTemplate = (tmpl) => {
      setName(tmpl.name);
      setTrade(tmpl.trade_key || tmpl.trade);
      setEntries([...(tmpl.template_entries || [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)));
      goTo('name');
    };

    return (
      <>
        {/* Backdrop */}
        <div onClick={onClose} aria-hidden="true"
          style={{ position: 'fixed', inset: 0, zIndex: 400,
            background: 'rgba(13,15,19,.45)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' }} />
        {/* Panel — explicit height:95dvh so flex:1 scroll child gets a concrete size */}
        <div role="dialog" aria-modal="true" aria-label={t('pickDefaultTitle')}
          style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 401,
            height: '96svh', display: 'flex', flexDirection: 'column',
            background: 'var(--m-sheet, #F5F5F5)',
            borderRadius: 'var(--m-r-sheet, 32px 32px 0 0)' }}>
          {/* Handle */}
          <div style={{ flexShrink: 0, padding: '10px 0 0', display: 'flex', justifyContent: 'center' }}>
            <div style={{ width: 44, height: 5, borderRadius: 3, background: '#D5D2C8' }} />
          </div>
          {/* Sticky header */}
          <div style={{ flexShrink: 0, padding: '8px 16px 12px' }}>
            <StepHeader title={t('pickDefaultTitle')} hasBack onBack={goBack} onClose={onClose} />
          </div>
          {/* Scrollable body */}
          <div className="scroll-y-hidden" style={{ flex: 1, minHeight: 0, overflowY: 'auto',
            padding: '0 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {orderedTrades.map(key => {
            const tc     = TRADE_COLOR[key] || TRADE_COLOR['általános'];
            const isOpen = openTradePod === key;
            return (
              <div key={key} style={{ borderRadius: 20, boxShadow: '0 4px 16px rgba(0,0,0,0.22)', overflow: 'hidden', flexShrink: 0 }}>
                {/* Pod header */}
                <button type="button"
                  onClick={() => { setOpenTradePod(isOpen ? null : key); setOpenTemplate(null); }}
                  style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '0 16px', height: 56,
                    background: tc.bg, border: 0, cursor: 'pointer', textAlign: 'left' }}>
                  <span style={{ flex: 1, fontFamily: 'var(--font-heading, "Bricolage Grotesque", sans-serif)', fontSize: 15, fontWeight: 800, color: '#fff', letterSpacing: '-0.02em' }}>
                    {groups[key].label}
                  </span>
                  <span style={{ height: 22, padding: '0 9px', borderRadius: 11, background: 'rgba(255,255,255,0.18)', color: '#fff', fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
                    {groups[key].items.length}
                  </span>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"
                    style={{ color: 'rgba(255,255,255,0.7)', transform: isOpen ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s', flexShrink: 0 }} aria-hidden="true">
                    <path d="M9 18l6-6-6-6"/>
                  </svg>
                </button>

                {/* Pod body — template rows */}
                {isOpen && (
                  <div style={{ background: '#F7F5EF' }}>
                    {groups[key].items.map((tmpl, idx) => {
                      const sortedEntries = [...(tmpl.template_entries || [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
                      const nEntries      = sortedEntries.length;
                      const isExpanded    = openTemplate === tmpl.id;
                      return (
                        <div key={tmpl.id} style={{
                          borderTop: isExpanded ? 'none' : (idx > 0 ? '1px solid rgba(0,0,0,0.07)' : 'none'),
                          ...(isExpanded ? {
                            margin: '6px 8px',
                            borderRadius: 16,
                            background: '#fff',
                            boxShadow: `0 0 0 2px ${tc.bg}, 0 4px 16px -6px rgba(0,0,0,0.18)`,
                            overflow: 'hidden',
                          } : {}),
                        }}>
                          {/* Template row header — tap to expand */}
                          <button type="button"
                            onClick={() => { setOpenTemplate(isExpanded ? null : tmpl.id); setOpenPreviewSection(null); }}
                            style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '13px 16px', width: '100%',
                              background: 'transparent', border: 0, cursor: 'pointer', textAlign: 'left' }}>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontSize: 14, fontWeight: 700, color: '#0E1116', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {tmpl.name}
                              </div>
                              {tmpl.description && (
                                <div style={{ fontSize: 12, color: '#8A8F97', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {tmpl.description}
                                </div>
                              )}
                            </div>
                            <span style={{ fontSize: 12, fontWeight: 700, color: isExpanded ? tc.bg : '#8A8F97', flexShrink: 0, whiteSpace: 'nowrap' }}>
                              {nEntries} {t('aiPreviewItemsShort')}
                            </span>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={isExpanded ? tc.bg : '#C0BDB8'} strokeWidth="2.4" strokeLinecap="round"
                              style={{ transform: isExpanded ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s', flexShrink: 0 }} aria-hidden="true">
                              <path d="M9 18l6-6-6-6"/>
                            </svg>
                          </button>

                          {/* Expanded: section pods + use button */}
                          {isExpanded && (() => {
                            const sectionGroups = groupEntriesBySections(sortedEntries, tmpl, locale)
                              .filter(sg => sg.entries.length > 0);
                            return (
                              <div style={{ background: '#F5F4F0', borderTop: '1px solid rgba(0,0,0,0.06)',
                                padding: '10px 12px 12px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                                {sectionGroups.length === 0 && (
                                  <div style={{ padding: '10px', fontSize: 13, color: '#8A8F97' }}>
                                    {t('aiPreviewEmpty')}
                                  </div>
                                )}
                                {sectionGroups.map((sg) => {
                                  const secDef  = TEMPLATE_SECTIONS.find(s => s.key === sg.key);
                                  const color   = secDef?.color ?? '#888';
                                  const isSecOpen = openPreviewSection === sg.key;
                                  return (
                                    <div key={sg.key} style={{ borderRadius: 12, overflow: 'hidden',
                                      boxShadow: '0 1px 4px rgba(0,0,0,0.1)', flexShrink: 0 }}>
                                      {/* Section pod header */}
                                      <button type="button"
                                        onClick={() => setOpenPreviewSection(prev => prev === sg.key ? null : sg.key)}
                                        style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8,
                                          padding: '0 12px', height: 42,
                                          background: sectionTint(color, 0.09),
                                          border: 0, cursor: 'pointer', textAlign: 'left' }}>
                                        <span style={{ flex: 1, fontSize: 12, fontWeight: 700, color: '#0E1116' }}>{sg.name}</span>
                                        <span style={{ height: 18, padding: '0 7px', borderRadius: 9,
                                          background: sectionTint(color, 0.15), color: color,
                                          fontSize: 10, fontWeight: 700, display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
                                          {sg.entries.length}
                                        </span>
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round"
                                          style={{ transform: isSecOpen ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s', flexShrink: 0 }} aria-hidden="true">
                                          <path d="M9 18l6-6-6-6"/>
                                        </svg>
                                      </button>
                                      {/* Section pod body */}
                                      {isSecOpen && (
                                        <div style={{ background: '#fff' }}>
                                          {sg.entries.map((entry, ei) => {
                                            const ec = ENTRY_TYPE_COLOR[entry.entry_type] || ENTRY_TYPE_COLOR.other;
                                            return (
                                              <div key={entry.id ?? ei} style={{ display: 'flex', alignItems: 'center', gap: 8,
                                                padding: '8px 12px',
                                                borderTop: ei === 0 ? `1px solid ${sectionTint(color, 0.15)}` : '1px solid #F5F3EE' }}>
                                                <span style={{ height: 18, padding: '0 6px', borderRadius: 9, background: ec.bg, color: ec.fg,
                                                  fontSize: 10, fontWeight: 700, display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
                                                  {t(ENTRY_TYPE_TKEY[entry.entry_type] || 'entryTypeOther')}
                                                </span>
                                                <span style={{ flex: 1, fontSize: 13, fontWeight: 600, color: '#0E1116',
                                                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                  {entry.name}
                                                </span>
                                              </div>
                                            );
                                          })}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                                {/* Use as template button */}
                                <button type="button" onClick={() => pickTemplate(tmpl)}
                                  style={{ width: '100%', height: 48, borderRadius: 24, background: tc.bg, color: '#fff',
                                    border: 0, fontSize: 15, fontWeight: 700, cursor: 'pointer', letterSpacing: '-0.01em',
                                    marginTop: 8, marginBottom: 4, flexShrink: 0 }}>
                                  {t('useAsTemplateBtn')}
                                </button>
                              </div>
                            );
                          })()}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
          {/* Trailing spacer — keeps last pod clear of safe-area edge */}
          <div style={{ height: 'calc(20px + env(safe-area-inset-bottom))', flexShrink: 0 }} />
        </div>
        </div>
      </>
    );
  }

  // ─── STEP: name ─────────────────────────────────────────────────────────────

  if (step === 'name') {
    const activeTrade = TRADE_ORDER.includes(trade) ? trade : null;

    return (
      <Sheet onClose={onClose} ariaLabel={t('stepNameTitle')} maxHeight="94svh" zIndex={401} gap={16}
        footer={<PrimaryBtn onClick={() => goTo(targetMethod)} disabled={!name.trim() && targetMethod !== 'ai'}>{t('nextBtn')}</PrimaryBtn>}>
        <StepHeader title={t('stepNameTitle')} hasBack onBack={goBack} onClose={onClose} />

        {/* Template name */}
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{t('formNameLabel')}</span>
          {name.trim().length < 12 && (
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '10px 14px', borderRadius: 12, background: 'rgba(196,134,10,0.08)', borderLeft: '3px solid #C4860A' }}>
              <span style={{ width: 6, height: 6, borderRadius: 3, background: '#C4860A', flexShrink: 0, marginTop: 5 }} aria-hidden="true" />
              <span style={{ fontSize: 13, color: '#7A5500', lineHeight: 1.5 }}>
                {t('nameDescriptiveHint')}
              </span>
            </div>
          )}
          <input maxLength={LIMIT.name}
            autoFocus
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder={t('formNamePlaceholder')}
            style={FLD}
          />
        </label>

        {/* Trade picker */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{t('formTradeLabel')}</span>
          {/* Chip grid */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
            {TRADE_ORDER.map(key => {
              const tc = TRADE_COLOR[key];
              const isActive = activeTrade === key;
              return (
                <button key={key} type="button" onClick={() => setTrade(key)}
                  style={{ height: 40, padding: '0 16px', border: 0, borderRadius: 20, flexShrink: 0, background: isActive ? tc.bg : '#F1F1F3', color: isActive ? tc.fg : '#5A5F68', fontSize: 13, fontWeight: 700, cursor: 'pointer', transition: 'background 0.15s' }}>
                  {TRADE_I18N_KEY[key] ? t(TRADE_I18N_KEY[key]) : key}
                </button>
              );
            })}
          </div>
          {/* Free-text input — shows localised label when a chip is active, raw text otherwise */}
          <input maxLength={LIMIT.name}
            value={TRADE_I18N_KEY[trade] ? t(TRADE_I18N_KEY[trade]) : trade}
            onChange={e => setTrade(e.target.value)}
            placeholder={t('formTradePlaceholder')}
            style={{ ...FLD, height: 46 }}
          />
        </div>
      </Sheet>
    );
  }


  // ─── STEP: ai ───────────────────────────────────────────────────────────────

  if (step === 'ai') {
    const LOADING_MSGS = [t('aiLoadingMsg1'), t('aiLoadingMsg2'), t('aiLoadingMsg3')];

    const handleAnalyze = async () => {
      if (!aiContext.trim()) return;
      setAiPhase('analyzing');
      setAiError('');
      try {
        const res = await apiFetch('/api/sablonok/ai-generate', { quiet: true,
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ description: aiContext, work_type: trade || undefined, phase: 'analyze', locale, hourly_rate: aiHourlyRate }),
        });
        if (!res.ok) { const { error } = await res.json().catch(() => ({})); throw new Error(error || t('aiError')); }
        const data = await res.json();
        if (data.status === 'needs_clarification' && data.questions?.length) {
          setAiQuestions(data.questions);
          setAiAnswers({});
          setAiPhase('questions');
        } else {
          await handleGenerate({});
        }
      } catch (e) { setAiError(e.message || t('aiError')); setAiPhase('error'); }
    };

    const handleGenerate = async (overrideAnswers) => {
      const answers = overrideAnswers ?? aiAnswers;
      setAiPhase('generating');
      setAiError('');
      let msgTick = 0;
      const msgInterval = setInterval(() => { msgTick = (msgTick + 1) % 3; setAiLoadingMsg(msgTick); }, 3000);
      try {
        const res = await apiFetch('/api/sablonok/ai-generate', { quiet: true,
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ description: aiContext, work_type: trade || undefined, phase: 'generate', answers, locale, hourly_rate: aiHourlyRate }),
        });
        if (!res.ok) { const { error } = await res.json().catch(() => ({})); throw new Error(error || t('aiError')); }
        const data = await res.json();
        setAiResult(data);
        setAiPhase('preview');
      } catch (e) { setAiError(e.message || t('aiError')); setAiPhase('error'); }
      finally { clearInterval(msgInterval); }
    };

    const handleUseResult = () => {
      if (!aiResult) return;
      const SK = ['bontas','terulet_elokezes','aljzat_elokezes','fo_munka','takaritas','befejezas'];
      const newEntries = SK.flatMap((k, si) =>
        (aiResult.sections[k] ?? []).map((entry, ei) => ({
          ...entry,
          id:         `local-${si}-${ei}-${Date.now()}`,
          section:    k,
          sort_order: si * 100 + ei,
        }))
      );
      setEntries(newEntries);
      if (!name.trim() && aiResult.template_name) setName(aiResult.template_name);
      goTo('manual');
    };

    // ── idle / input ──
    if (aiPhase === 'idle' || aiPhase === 'error') {
      return (
        <Sheet onClose={onClose} ariaLabel={t('stepAiTitle')} maxHeight="94svh" zIndex={401} gap={16}
          footer={<PrimaryBtn onClick={handleAnalyze} disabled={!aiContext.trim()}>{t('aiAnalyzeBtn')}</PrimaryBtn>}>
          <StepHeader title={t('stepAiTitle')} hasBack onBack={goBack} onClose={onClose} />

          <div style={{ background: '#EEF2FF', borderRadius: 16, padding: '14px 16px', display: 'flex', gap: 12, alignItems: 'flex-start' }}>
            <span style={{ fontSize: 20, flexShrink: 0 }}>✦</span>
            <p style={{ margin: 0, fontSize: 14, color: '#1E3A5F', lineHeight: 1.5 }}>{t('methodAiDesc')}</p>
          </div>

          <div style={{ background: '#F7F5EF', borderRadius: 16, padding: '14px 16px' }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#8A8F97', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>{t('stepNameTitle')}</div>
            <div style={{ fontSize: 15, fontWeight: 700, color: '#0E1116' }}>{name}</div>
            {trade && <div style={{ fontSize: 13, color: '#5A5F68', marginTop: 2 }}>{trade}</div>}
          </div>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{t('aiDescriptionLabel')}</span>
            <textarea maxLength={LIMIT.prompt}
              value={aiContext}
              onChange={e => setAiContext(e.target.value)}
              placeholder={t('aiDescriptionPlaceholder')}
              rows={4}
              style={{ ...FLD, height: 'auto', padding: '14px 16px', resize: 'none', lineHeight: 1.5, fontSize: 14 }}
            />
          </label>

          {/* Hourly rate reference */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#F7F5EF', borderRadius: 14, padding: '10px 14px' }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#5A5F68', marginBottom: 2 }}>{t('aiHourlyRateLabel')}</div>
              <div style={{ fontSize: 11, color: '#8A8F97', lineHeight: 1.4 }}>{t('aiHourlyRateHint')}</div>
            </div>
            <div style={{ position: 'relative', flexShrink: 0 }}>
              <input
                type="text"
                inputMode="numeric"
                value={aiHourlyRate}
                onFocus={e => e.target.select()}
                onChange={e => {
                  const raw = e.target.value.replace(/\D/g, '');
                  setAiHourlyRate(raw === '' ? '' : Number(raw));
                }}
                onBlur={e => {
                  const v = parseInt(e.target.value) || 10000;
                  setAiHourlyRate(Math.max(1000, v));
                }}
                style={{ width: 110, height: 40, borderRadius: 10, border: '1.5px solid #D5D2C8', background: '#fff', fontSize: 15, fontWeight: 700, color: '#0E1116', paddingLeft: 10, paddingRight: 34, outline: 'none', fontFamily: 'inherit' }}
              />
              <span style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', fontSize: 11, fontWeight: 700, color: '#8A8F97', pointerEvents: 'none' }}>Ft/h</span>
            </div>
          </div>

          {aiPhase === 'error' && (
            <div style={{ background: '#FDECEC', borderRadius: 12, padding: '12px 14px', fontSize: 13, fontWeight: 600, color: '#B71C1C' }}>{aiError}</div>
          )}
        </Sheet>
      );
    }

    // ── analyzing / generating — loading ──
    if (aiPhase === 'analyzing' || aiPhase === 'generating') {
      return (
        <Sheet onClose={onClose} ariaLabel={t('stepAiTitle')} maxHeight="94svh" zIndex={401} gap={16}>
          <StepHeader title={t('stepAiTitle')} hasBack={false} onClose={onClose} />
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '40px 16px 24px', gap: 20, textAlign: 'center' }}>
            <div style={{ width: 72, height: 72, borderRadius: 36, background: '#EEF2FF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
                <circle cx="16" cy="16" r="12" stroke="#3B5BDB" strokeWidth="2.5" strokeDasharray="60 20"
                  style={{ transformOrigin: '50% 50%', animation: 'spin 1.2s linear infinite' }} />
              </svg>
            </div>
            <div>
              <div style={{ fontSize: 16, fontWeight: 800, color: '#0E1116', marginBottom: 6 }}>
                {aiPhase === 'analyzing' ? t('aiAnalyzing') : LOADING_MSGS[aiLoadingMsg]}
              </div>
              {aiPhase === 'generating' && (
                <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginBottom: 8 }}>
                  {[0,1,2].map(i => (
                    <div key={i} style={{ width: 8, height: 8, borderRadius: 4, background: i === aiLoadingMsg ? '#3B5BDB' : '#D0D5DD', transition: 'background 0.3s' }} />
                  ))}
                </div>
              )}
            </div>
            <div style={{ background: '#FFF8E6', borderRadius: 14, padding: '12px 16px', display: 'flex', gap: 10, alignItems: 'flex-start', textAlign: 'left' }}>
              <span style={{ fontSize: 16, flexShrink: 0 }}>⚠</span>
              <span style={{ fontSize: 13, fontWeight: 600, color: '#7A5500', lineHeight: 1.5 }}>{t('aiLoadingWarning')}</span>
            </div>
          </div>
          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </Sheet>
      );
    }

    // ── questions ──
    if (aiPhase === 'questions') {
      const allAnswered = aiQuestions.every(q => aiAnswers[q.key] !== undefined);
      return (
        <Sheet onClose={onClose} ariaLabel={t('stepAiTitle')} maxHeight="94svh" zIndex={401} gap={16}
          footer={<PrimaryBtn onClick={() => handleGenerate(aiAnswers)} disabled={!allAnswered}>{t('aiContinueBtn')}</PrimaryBtn>}>
          <StepHeader title={t('stepAiTitle')} hasBack onBack={() => setAiPhase('idle')} onClose={onClose} />

          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ fontSize: 17, fontWeight: 800, color: '#0E1116' }}>{t('aiQuestionsTitle')}</div>
            <p style={{ margin: 0, fontSize: 14, color: '#5A5F68', lineHeight: 1.5 }}>{t('aiQuestionsSubtitle')}</p>
          </div>

          {aiQuestions.map(q => (
            <div key={q.key} style={{ background: '#F7F5EF', borderRadius: 16, padding: '16px' }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: '#0E1116', marginBottom: 12 }}>
                {q.text && q.text.includes(' ') ? q.text : q.text.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase())}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {(q.options?.length ? q.options : [t('aiYes'), t('aiNo')]).slice(0, 5).map(opt => {
                  const selected = aiAnswers[q.key] === opt;
                  return (
                    <button key={opt} type="button"
                      onClick={() => setAiAnswers(prev => ({ ...prev, [q.key]: opt }))}
                      style={{ padding: '10px 18px', borderRadius: 22, border: 'none', cursor: 'pointer', fontSize: 13, fontWeight: 700,
                        background: selected ? '#0E1116' : '#fff', color: selected ? '#fff' : '#0E1116',
                        boxShadow: selected ? 'none' : '0 1px 3px rgba(0,0,0,0.12)', transition: 'all 0.15s' }}>
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </Sheet>
      );
    }

    // ── preview ──
    if (aiPhase === 'preview' && aiResult) {
      const SK = ['bontas','terulet_elokezes','aljzat_elokezes','fo_munka','takaritas','befejezas'];
      const SEC_COLORS = Object.fromEntries(TEMPLATE_SECTIONS.map(s => [s.key, s.color]));
      const SECTION_LABELS = { bontas: t('sectionBontas'), terulet_elokezes: t('sectionTeruletElokezes'),
        aljzat_elokezes: t('sectionAljzatElokezes'), fo_munka: t('sectionFoMunka'),
        takaritas: t('sectionTakaritas'), befejezas: t('sectionBefejezas') };
      const TYPE_LABELS = { labor: t('typeLabour'), labour: t('typeLabour'), material: t('typeMaterial'), other: t('typeOther') };
      const totalItems = SK.reduce((s, k) => s + (aiResult.sections[k]?.length ?? 0), 0);
      const nonEmpty   = SK.filter(k => (aiResult.sections[k]?.length ?? 0) > 0);

      return (
        <Sheet onClose={onClose} ariaLabel={t('stepAiTitle')} maxHeight="96svh" zIndex={401} gap={12}
          footer={
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" onClick={() => { setAiPhase('idle'); setAiResult(null); setExpandedPreviewSection(null); }}
                style={{ flex: 1, height: 52, borderRadius: 14, border: '2px solid #E5E7EB', background: '#fff',
                  fontSize: 15, fontWeight: 700, color: '#0E1116', cursor: 'pointer' }}>
                {t('aiRetryBtn')}
              </button>
              <button type="button" onClick={handleUseResult}
                style={{ flex: 1, height: 52, borderRadius: 14, border: 0, background: HEADER_BG,
                  fontSize: 15, fontWeight: 700, color: '#fff', cursor: 'pointer' }}>
                {t('aiUseBtn')}
              </button>
            </div>
          }>
          <StepHeader title={t('stepAiTitle')} hasBack={false} onClose={onClose} />

          {/* flexShrink:0 wrapper prevents flex compression — forces the scroll area to actually scroll */}
          <div style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>

            {/* Draft info banner */}
            <div style={{ background: '#F0FDF4', borderRadius: 14, padding: '12px 14px', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
              <div style={{ width: 28, height: 28, borderRadius: 14, background: '#16A34A', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
              </div>
              <div>
                <div style={{ fontSize: 14, fontWeight: 800, color: '#15803D', marginBottom: 2 }}>{t('aiPreviewTitle')}</div>
                <div style={{ fontSize: 13, color: '#166534', lineHeight: 1.5 }}>{t('aiPreviewDraftInfo')}</div>
              </div>
            </div>

            {/* Summary line */}
            <div style={{ fontSize: 13, color: '#5A5F68', textAlign: 'center' }}>
              {nonEmpty.length} {t('aiPreviewSections')} · {totalItems} {t('aiPreviewItems')}
            </div>

            {/* Section pods */}
            {SK.map(k => {
              const items  = aiResult.sections[k] ?? [];
              const color  = SEC_COLORS[k];
              const isOpen = expandedPreviewSection === k;
              if (items.length === 0) return null;
              return (
                <div key={k} style={{ borderRadius: 18, overflow: 'hidden', boxShadow: '0 2px 10px -4px rgba(0,0,0,0.3)' }}>
                  {/* Pod header */}
                  <button type="button" onClick={() => setExpandedPreviewSection(isOpen ? null : k)}
                    style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '14px 16px',
                      background: color, border: 0, cursor: 'pointer', textAlign: 'left' }}>
                    <span style={{ flex: 1, fontSize: 14, fontWeight: 800, color: '#fff' }}>{SECTION_LABELS[k]}</span>
                    <span style={{ height: 20, padding: '0 8px', borderRadius: 10, background: 'rgba(255,255,255,0.18)', color: '#fff',
                      fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center' }}>{items.length}</span>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth="2.5" strokeLinecap="round"
                      style={{ transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s', flexShrink: 0 }} aria-hidden="true">
                      <polyline points="6 9 12 15 18 9"/>
                    </svg>
                  </button>
                  {/* Pod body */}
                  {isOpen && (
                    <div style={{ background: '#fff' }}>
                      {items.map((entry, i) => {
                        const hasPrice = entry.suggested_price_huf != null;
                        const hasQty   = entry.qty_rate != null && entry.unit;
                        const sum      = hasPrice && hasQty ? Math.round(entry.qty_rate * entry.suggested_price_huf) : null;
                        return (
                          <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '11px 16px',
                            borderTop: i > 0 ? '1px solid #F0F0F0' : 'none' }}>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontSize: 14, fontWeight: 700, color: '#0E1116', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {entry.name}
                              </div>
                              {entry.pricing_product_name && (
                                <div style={{ fontSize: 11, color: '#9CA3AF', marginTop: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {entry.pricing_product_name}
                                </div>
                              )}
                              <div style={{ display: 'flex', gap: 5, marginTop: 4, alignItems: 'center' }}>
                                <span style={{ height: 18, padding: '0 7px', borderRadius: 9, background: '#F1F1F3', fontSize: 11, fontWeight: 700, color: '#5A5F68', display: 'inline-flex', alignItems: 'center' }}>
                                  {TYPE_LABELS[entry.entry_type] ?? entry.entry_type}
                                </span>
                                {hasQty && (
                                  <span style={{ fontSize: 11, fontWeight: 600, color: '#9CA3AF' }}>
                                    {entry.qty_rate} {entry.unit}
                                  </span>
                                )}
                              </div>
                            </div>
                            {hasPrice && (
                              <div style={{ flexShrink: 0, textAlign: 'right' }}>
                                <div style={{ fontSize: 13, fontWeight: 700, color: '#0E1116', whiteSpace: 'nowrap' }}>
                                  {Number(entry.suggested_price_huf).toLocaleString('hu-HU')} Ft/{entry.unit ?? 'db'}
                                </div>
                                {sum != null && (
                                  <div style={{ fontSize: 12, fontWeight: 600, color: '#5A5F68', whiteSpace: 'nowrap', marginTop: 2 }}>
                                    {t('formEntryTotal')}: {sum.toLocaleString('hu-HU')} Ft
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Sheet>
      );
    }

    return null;
  }


  // ─── STEP: manual — section pods editor ─────────────────────────────────────

  const totalEntries = entries.length;

  const deleteBtn = (
    <button type="button" onClick={() => setConfirmDel(true)} aria-label={isApprove ? t('suggestionDeleteBtn') : t('formDeleteTemplateBtn')}
      style={{ flex: 2, height: 60, border: 0, borderRadius: 30, background: '#7F1D1D', color: '#fff',
        display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
        <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/>
      </svg>
    </button>
  );

  const saveBtn = (canSave) => (
    <button type="button" onClick={handleSave} disabled={saving || !canSave}
      style={{ flex: 8, height: 60, border: 0, borderRadius: 30,
        background: (saving || !canSave) ? '#B9B5AA' : '#1E293B',
        color: '#fff', fontSize: 17, fontWeight: 700,
        cursor: (saving || !canSave) ? 'default' : 'pointer' }}>
      {saving ? t('formSaving') : isApprove ? t('approveBtn') : t('formSaveTemplateBtn')}
    </button>
  );

  const manualFooter = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {error && (
        <div style={{ background: '#FDECEC', borderRadius: 12, padding: '10px 14px', fontSize: 13, fontWeight: 600, color: '#B71C1C' }}>{error}</div>
      )}
      {mode === 'edit' ? (
        /* Edit: Delete | Save | Duplicate  2:8:2 */
        <div style={{ display: 'flex', gap: 8 }}>
          {deleteBtn}
          {saveBtn(isDirty && !!name.trim())}
          {onDuplicate && (
            <button type="button" onClick={handleDuplicate} disabled={duplicating} aria-label={t('duplicateBtn')}
              style={{ flex: 2, height: 60, border: 0, borderRadius: 30, background: '#E8E5DF', color: '#15181E',
                display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: duplicating ? 'default' : 'pointer',
                opacity: duplicating ? 0.5 : 1, flexShrink: 0 }}>
              {duplicating ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"
                  style={{ animation: 'spin 1s linear infinite' }} aria-hidden="true">
                  <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
                </svg>
              ) : (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
                </svg>
              )}
            </button>
          )}
        </div>
      ) : isApprove ? (
        /* Approve: Delete | Save  2:10 */
        <div style={{ display: 'flex', gap: 8 }}>
          {deleteBtn}
          {saveBtn(!!name.trim())}
        </div>
      ) : (
        /* Create: handled in start/name steps */
        <PrimaryBtn onClick={handleSave} disabled={saving || !name.trim()}>
          {saving ? t('formSaving') : t('formSaveTemplateBtn')}
        </PrimaryBtn>
      )}
    </div>
  );

  return (
    <>
    {lockedUpgradeOpen && (
      <Sheet isOpen onClose={() => setLockedUpgradeOpen(false)} title={t('addTmplUpgradeTitle')} zIndex={403}>
        <p style={{ margin: '0 0 16px', fontSize: 14, color: '#5A5F68', lineHeight: 1.6 }}>{t('addTmplUpgradeBody')}</p>
        <a
          href={isDemoMode ? '/demo/elofizetes' : '/elofizetes'}
          onClick={() => setLockedUpgradeOpen(false)}
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 60, borderRadius: 30, background: 'var(--m-ink, #0E1116)', color: '#fff', fontSize: 15, fontWeight: 800, textDecoration: 'none' }}
        >
          {t('addTmplUpgradeCta')}
        </a>
      </Sheet>
    )}
    {confirmDel && (
      <Sheet
        onClose={() => setConfirmDel(false)}
        title={t('formDeleteTemplateBtn')}
        maxHeight="auto"
        zIndex={402}
        footer={
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" onClick={() => setConfirmDel(false)} aria-label={t('closeBtn')}
              style={{ flex: 2, height: 60, border: 0, borderRadius: 30, background: '#F1F1F3', color: '#0E1116',
                display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>
            </button>
            <button type="button" onClick={handleDelete} disabled={deleting}
              style={{ flex: 10, height: 60, border: 0, borderRadius: 30, background: '#7F1D1D', color: '#fff',
                fontSize: 17, fontWeight: 700, cursor: deleting ? 'default' : 'pointer', opacity: deleting ? 0.6 : 1 }}>
              {deleting ? '…' : t('formDeleteTemplateBtn')}
            </button>
          </div>
        }
      >
        <p style={{ margin: 0, fontSize: 14, color: '#5A5F68', lineHeight: 1.6 }}>
          {t('formDeleteConfirm')}
        </p>
      </Sheet>
    )}
    <Sheet
      onClose={onClose}
      ariaLabel={mode === 'edit' ? t('formEditTitle') : t('formCreateTitle')}
      maxHeight="96svh"
      zIndex={401}
      gap={0}
      footer={manualFooter}
    >
      {/* Header area */}
      <div style={{ paddingTop: 25, paddingBottom: 14 }}>
        {/* Row 1 — title + close */}
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
          {mode === 'create' && (
            <button type="button" onClick={goBack}
              style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: '#EFEDE6', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>
            </button>
          )}
          <div style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700, color: '#0E1116', flex: 1, minWidth: 0, lineHeight: 1.25 }}>
            {name || (mode === 'edit' ? t('formEditTitle') : t('formCreateTitle'))}
          </div>
          <button type="button" onClick={onClose}
            style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: '#EFEDE6', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
          </button>
        </div>
        {/* Locked read-only banner */}
        {locked && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, padding: '8px 12px', borderRadius: 12, background: '#FFF3CD' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="#92610A" aria-hidden="true"><path d="M17 11H7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2zM12 17a1 1 0 1 1 0-2 1 1 0 0 1 0 2zm5-6V9a5 5 0 0 0-10 0v2H5V9a7 7 0 1 1 14 0v2h-2z"/></svg>
            <span style={{ flex: 1, fontSize: 12, fontWeight: 600, color: '#92610A', lineHeight: 1.4 }}>{t('lockedReadOnly')}</span>
          </div>
        )}
        {/* Row 2 — trade chip + items chip */}
        <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
          {trade && (
            <span style={{ height: 22, padding: '0 10px', borderRadius: 11, background: (TRADE_COLOR[trade] || TRADE_COLOR['általános']).bg, color: '#fff', fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center' }}>
              {TRADE_I18N_KEY[trade] ? t(TRADE_I18N_KEY[trade]) : trade}
            </span>
          )}
          <span style={{ height: 22, padding: '0 10px', borderRadius: 11, background: '#F1F1F3', color: '#5A5F68', fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center' }}>
            {t('sectionEntries', { count: totalEntries })}
          </span>
        </div>
      </div>

      {/* Approve mode: flat list with section chips */}
      {isApprove && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <div style={{ background: '#fff', borderRadius: 20, overflow: 'hidden', boxShadow: '0 4px 20px rgba(0,0,0,0.12)' }}>
            {[...entries].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)).map((entry, idx) => {
              const m       = TYPE_META_FORM[entry.entry_type] || TYPE_META_FORM.other;
              const typeKey = entry.entry_type === 'labour' ? 'typeLabour' : entry.entry_type === 'material' ? 'typeMaterial' : 'typeOther';
              const sec     = TEMPLATE_SECTIONS.find(s => s.key === (entry.section || 'fo_munka'));
              const hasPrice = entry.suggested_price_huf != null;
              return (
                <button key={entry.id || idx} type="button" onClick={() => openEntryEdit(entry)}
                  style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', width: '100%',
                    background: 'transparent', border: 0, borderTop: idx > 0 ? '1px solid #F1F0ED' : 'none',
                    cursor: 'pointer', textAlign: 'left' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: '#0E1116', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginBottom: 5 }}>
                      {entry.name}
                    </div>
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                      <span style={{ height: 20, padding: '0 8px', borderRadius: 10, background: m.bg, color: m.fg, fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center' }}>
                        {t(typeKey)}
                      </span>
                      {sec && (
                        <span style={{ height: 20, padding: '0 8px', borderRadius: 10, background: `${sec.color}22`, color: sec.color, fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center' }}>
                          {getSectionName({ section_names: {} }, entry.section || 'fo_munka', locale)}
                        </span>
                      )}
                    </div>
                  </div>
                  {hasPrice && (
                    <div style={{ flexShrink: 0, textAlign: 'right' }}>
                      <div style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontWeight: 700, fontSize: 13, color: '#0E1116', whiteSpace: 'nowrap' }}>
                        {Number(entry.suggested_price_huf).toLocaleString('hu-HU')} Ft
                      </div>
                      <div style={{ fontSize: 11, color: '#8A8F97' }}>/ {entry.unit ?? 'db'}</div>
                    </div>
                  )}
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#C0BDB8" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" style={{ flexShrink: 0 }}>
                    <path d="M9 18l6-6-6-6"/>
                  </svg>
                </button>
              );
            })}
          </div>
          <button type="button" onClick={() => openEntryNew('fo_munka')}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
              height: 56, width: '100%', marginTop: 10,
              border: '2px dashed rgba(0,0,0,0.18)', borderRadius: 20,
              background: 'transparent', cursor: 'pointer',
              color: '#5A5F68', fontSize: 15, fontWeight: 700 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
            {t('addEntryInSection')}
          </button>
        </div>
      )}

      {/* Section pods — edit mode only */}
      {!isApprove && <div style={{ padding: '0 0 12px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {grouped.map(({ key, name: sectionDisplayName, entries: sectionEntries }) => {
          const sec      = TEMPLATE_SECTIONS.find(s => s.key === key);
          const isExp    = expandedSection === key;
          const isRename = renamingSection === key;

          return (
            <div key={key} style={{ borderRadius: isExp ? 20 : 20, overflow: 'hidden', boxShadow: '0 4px 16px rgba(0,0,0,0.25)' }}>
              {/* Pod header */}
              <div
                role="button"
                tabIndex={0}
                onClick={() => setExpandedSection(prev => prev === key ? null : key)}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setExpandedSection(prev => prev === key ? null : key); } }}
                style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '0 14px', height: 56, background: sec.color, color: sec.fg, cursor: 'pointer', userSelect: 'none' }}
              >

                {/* Section name or inline rename input */}
                {isRename ? (
                  <input maxLength={LIMIT.name}
                    value={renameValue}
                    onChange={e => setRenameValue(e.target.value)}
                    onBlur={commitRename}
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); commitRename(); } }}
                    autoFocus
                    onClick={e => e.stopPropagation()}
                    placeholder={t('renameSectionPlaceholder')}
                    style={{ flex: 1, background: 'rgba(255,255,255,0.18)', border: 0, borderRadius: 8, color: '#fff', fontSize: 15, fontWeight: 700, padding: '5px 10px', outline: 'none', fontFamily: "'Plus Jakarta Sans', sans-serif" }}
                  />
                ) : (
                  <span style={{ flex: 1, fontFamily: 'var(--font-heading, "Bricolage Grotesque", sans-serif)', fontSize: 15, fontWeight: 800, letterSpacing: '-0.02em', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {sectionDisplayName}
                  </span>
                )}

                {/* Pencil icon — rename */}
                {!isRename && (
                  <button
                    type="button"
                    onClick={e => { e.stopPropagation(); startRename(key, sectionDisplayName); }}
                    aria-label="Átnevezés"
                    style={{ width: 32, height: 32, border: 0, borderRadius: 16, background: 'rgba(255,255,255,0.14)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                  </button>
                )}

                {/* Entry count chip */}
                {sectionEntries.length > 0 && (
                  <span style={{ height: 22, padding: '0 9px', borderRadius: 11, background: 'rgba(255,255,255,0.18)', color: '#fff', fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
                    {sectionEntries.length}
                  </span>
                )}

                {/* Chevron */}
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
                  style={{ transform: isExp ? 'rotate(90deg)' : 'rotate(0)', transition: 'transform 0.2s', flexShrink: 0 }} aria-hidden="true">
                  <path d="M9 18l6-6-6-6"/>
                </svg>
              </div>

              {/* Expanded content */}
              {isExp && (
                <div style={{ background: '#F7F5EF' }}>
                  {sectionEntries.length === 0 && (
                    <p style={{ margin: 0, padding: '12px 16px', fontSize: 13, color: '#8A8F97' }}>
                      {t('noEntriesInSection')}
                    </p>
                  )}

                  {sectionEntries.map((entry, idx) => {
                    const m       = TYPE_META_FORM[entry.entry_type] || TYPE_META_FORM.other;
                    const typeKey = entry.entry_type === 'labour' ? 'typeLabour' : entry.entry_type === 'material' ? 'typeMaterial' : 'typeOther';
                    const hasPrice = entry.suggested_price_huf != null;
                    const hasQty   = entry.qty_rate != null && entry.unit;
                    return (
                      <button key={entry.id || idx} type="button" onClick={() => openEntryEdit(entry)}
                        style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '11px 16px', width: '100%', background: 'transparent', border: 0, borderTop: idx > 0 ? '1px solid rgba(0,0,0,0.07)' : 'none', cursor: 'pointer', textAlign: 'left' }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 14, fontWeight: 700, color: '#0E1116', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{entry.name}</div>
                          <div style={{ display: 'flex', gap: 5, marginTop: 3, alignItems: 'center' }}>
                            <span style={{ height: 17, padding: '0 6px', borderRadius: 8, background: m.bg, color: m.fg, fontSize: 10, fontWeight: 700, display: 'inline-flex', alignItems: 'center' }}>
                              {t(typeKey)}
                            </span>
                            {hasQty && (
                              <span style={{ fontSize: 11, color: '#8A8F97', fontWeight: 600 }}>{entry.qty_rate} {entry.unit}</span>
                            )}
                          </div>
                        </div>
                        {hasPrice && (
                          <div style={{ flexShrink: 0, textAlign: 'right' }}>
                            <div style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontWeight: 700, fontSize: 14, color: '#0E1116', whiteSpace: 'nowrap' }}>
                              {Number(entry.suggested_price_huf).toLocaleString('hu-HU')} Ft/{entry.unit ?? 'db'}
                            </div>
                          </div>
                        )}
                      </button>
                    );
                  })}

                  {/* Add entry button */}
                  <button type="button" onClick={() => openEntryNew(key)}
                    style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '8px 14px 12px', height: 48, border: '1.5px dashed rgba(0,0,0,0.18)', borderRadius: 14, background: 'transparent', color: '#5A5F68', fontSize: 14, fontWeight: 700, cursor: 'pointer', paddingLeft: 14, width: 'calc(100% - 28px)', boxSizing: 'border-box' }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
                    {t('addEntryInSection')}
                  </button>
                </div>
              )}
            </div>
          );
        })}

      </div>}
    </Sheet>
    </>
  );
}

// ─── QuoteGallerySheet ───────────────────────────────────────────────────────

function QuoteGallerySheet({ onClose, onStartGenerate, initialError = '', t }) {
  const [uploads,    setUploads]    = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [uploading,  setUploading]  = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [error,      setError]      = useState(initialError);
  const fileInputRef = useRef(null);
  const MAX = 20;
  const MIN = 5;

  useEffect(() => {
    let alive = true;
    async function load() {
      setLoading(true);
      try {
        const res = await apiFetch('/api/uploaded-quotes');
        if (res.ok && alive) { const d = await res.json(); setUploads(d.uploads || []); }
      } finally { if (alive) setLoading(false); }
    }
    load();
    return () => { alive = false; };
  }, []);

  const handleFileChange = async (e) => {
    const fileList = Array.from(e.target.files || []);
    if (!fileList.length) return;
    e.target.value = '';
    setError('');
    const remaining = MAX - uploads.length;
    const toUpload = fileList.slice(0, remaining);
    const ACCEPTED_EXT = /\.(pdf|docx|doc|jpg|jpeg|png|webp|heic|heif)$/i;
    const invalid = toUpload.find(f => !ACCEPTED_EXT.test(f.name || ''));
    if (invalid) { setError(t('offerInvalidType')); return; }
    const tooBig = toUpload.find(f => f.size > 10 * 1024 * 1024);
    if (tooBig) { setError(t('offerFileTooLarge')); return; }
    setUploading(true);
    try {
      const fd = new FormData();
      toUpload.forEach(f => fd.append('file', f));
      const res = await apiFetch('/api/uploaded-quotes', { quiet: true, method: 'POST', body: fd });
      if (!res.ok) { const d = await res.json().catch(() => ({})); throw new Error(d.error || t('offerUploadError')); }
      const { uploaded, errors } = await res.json();
      if (uploaded?.length) setUploads(prev => [...uploaded, ...prev]);
      if (errors?.length) setError(errors.map(e => `${e.file_name}: ${e.error}`).join('\n'));
    } catch (err) { setError(err.message || t('offerUploadError')); }
    finally { setUploading(false); }
  };

  const handleDelete = async (id) => {
    setDeletingId(id);
    try {
      const res = await apiFetch(`/api/uploaded-quotes/${id}`, { method: 'DELETE' });
      if (!res.ok) { const d = await res.json().catch(() => ({})); throw new Error(d.error); }
      setUploads(prev => prev.filter(u => u.id !== id));
    } catch {}
    setDeletingId(null);
  };

  const canAdd      = uploads.length < MAX && !uploading;
  const canGenerate = uploads.length >= MIN && !uploading;
  const need        = Math.max(0, MIN - uploads.length);

  return (
    <Sheet
      onClose={onClose}
      title={t('gallerySheetTitle')}
      maxHeight="96svh"
      zIndex={401}
      gap={12}
      footer={
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button
            type="button"
            onClick={() => { setError(''); fileInputRef.current?.click(); }}
            disabled={!canAdd}
            style={{ height: 50, border: 0, borderRadius: 25,
              background: canAdd ? '#1E3A5F' : '#E8E5DF',
              color: canAdd ? '#fff' : '#94A3B8',
              fontSize: 15, fontWeight: 700, cursor: canAdd ? 'pointer' : 'default',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%' }}
          >
            {uploading ? (
              <>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"
                  style={{ animation: 'spin 1s linear infinite' }} aria-hidden="true">
                  <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
                </svg>
                {t('offerUploading')}
              </>
            ) : uploads.length >= MAX ? (
              t('galleryMaxNote')
            ) : (
              <>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                  <polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>
                </svg>
                {t('galleryAddBtn')}
              </>
            )}
          </button>

          {!canGenerate && need > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ flex: 1, height: 4, borderRadius: 2, background: '#E8E5DF', overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${(uploads.length / MIN) * 100}%`,
                  background: '#1E3A5F', borderRadius: 2, transition: 'width 0.3s' }} />
              </div>
              <span style={{ fontSize: 11, color: '#8A8F97', fontWeight: 600, whiteSpace: 'nowrap', flexShrink: 0 }}>
                {t('galleryMinHint', { need })}
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={() => onStartGenerate(uploads)}
            disabled={!canGenerate}
            style={{ height: 60, border: 0, borderRadius: 30,
              background: canGenerate ? '#15181E' : '#B9B5AA',
              color: '#fff', fontSize: 17, fontWeight: 700,
              cursor: canGenerate ? 'pointer' : 'default', width: '100%' }}
          >
            {t('galleryGenerateBtn')}
          </button>
        </div>
      }
    >
      {/* Info banner */}
      <div style={{ background: '#EEF4FF', borderRadius: 16, padding: '14px 16px' }}>
        <div style={{ fontSize: 11, fontWeight: 800, color: '#1E3A5F', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 6 }}>
          {t('galleryInfoTitle')}
        </div>
        <p style={{ margin: 0, fontSize: 13, color: '#344D6E', lineHeight: 1.5 }}>
          {t('galleryInfoDesc')}
        </p>
      </div>

      {/* Error */}
      {error && (
        <div style={{ background: '#FDECEC', borderRadius: 10, padding: '10px 14px',
          fontSize: 13, fontWeight: 600, color: '#B71C1C' }}>
          {error}
        </div>
      )}

      {/* Count header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116' }}>
          {t('galleryCountLabel', { count: uploads.length })}
        </span>
        <span style={{ fontSize: 11, fontWeight: 600, color: '#8A8F97' }}>
          {t('galleryMaxNote')}
        </span>
      </div>

      {/* Gallery list */}
      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {[0, 1, 2].map(i => (
            <div key={i} style={{ height: 56, borderRadius: 14, background: '#F1F1F3',
              animation: 'shimmer 1.4s ease-in-out infinite' }} />
          ))}
        </div>
      ) : uploads.length === 0 ? (
        <div style={{ padding: '32px 0', textAlign: 'center' }}>
          <div style={{ width: 52, height: 52, borderRadius: 26, background: '#F1F1F3',
            display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
              <polyline points="14 2 14 8 20 8"/>
            </svg>
          </div>
          <p style={{ margin: '0 0 4px', fontSize: 14, fontWeight: 700, color: '#0E1116' }}>{t('offerNoUploads')}</p>
          <p style={{ margin: 0, fontSize: 13, color: '#8A8F97' }}>{t('galleryEmptyHint')}</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {uploads.map(u => {
            const isDeleting = deletingId === u.id;
            return (
              <div key={u.id} style={{ display: 'flex', alignItems: 'center', gap: 10,
                padding: '12px 14px', borderRadius: 14, background: '#fff',
                boxShadow: '0 2px 8px -4px rgba(0,0,0,0.15)' }}>
                <div style={{ width: 36, height: 36, borderRadius: 10, background: '#EEF4FF',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#1E3A5F" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                    <polyline points="14 2 14 8 20 8"/>
                  </svg>
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#0E1116',
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {u.file_name}
                  </div>
                  {(u.trade || u.file_format) && (
                    <div style={{ marginTop: 3, display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      {u.trade && (
                        <span style={{ height: 18, padding: '0 7px', borderRadius: 9,
                          background: '#E8E5DF', color: '#5A5F68', fontSize: 10, fontWeight: 700,
                          display: 'inline-flex', alignItems: 'center' }}>
                          {u.trade}
                        </span>
                      )}
                      {u.file_format && u.file_format !== 'pdf_digital' && (
                        <span style={{ height: 18, padding: '0 7px', borderRadius: 9,
                          background: '#FEF3C7', color: '#92400E', fontSize: 10, fontWeight: 700,
                          display: 'inline-flex', alignItems: 'center' }}>
                          {u.file_format === 'pdf_scanned' ? 'scan' : u.file_format === 'image' ? 'kép' : u.file_format}
                        </span>
                      )}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(u.id)}
                  disabled={isDeleting}
                  aria-label={t('offerDeleteBtn')}
                  style={{ width: 34, height: 34, border: 0, borderRadius: 17,
                    background: '#FDECEC', color: '#B71C1C',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    cursor: isDeleting ? 'default' : 'pointer', opacity: isDeleting ? 0.5 : 1,
                    flexShrink: 0 }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" aria-hidden="true">
                    <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/>
                    <path d="M10 11v6M14 11v6"/>
                  </svg>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.docx,.doc,.jpg,.jpeg,.png,.webp,.heic,.heif,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/*"
        multiple
        onChange={handleFileChange}
        style={{ display: 'none' }}
        aria-hidden="true"
      />
    </Sheet>
  );
}

// ─── GenerateProgressSheet ───────────────────────────────────────────────────

function GenerateProgressSheet({ uploads, progressState, t }) {
  const [stepIdx, setStepIdx] = useState(0);
  const [history, setHistory] = useState([]);
  const isDone  = progressState === 'done';
  const isError = progressState === 'error';

  // Build steps once — uploads and t are stable for the lifetime of this component
  const steps = useMemo(() => {
    const trunc = (name, max = 30) => name.length > max ? name.slice(0, max - 1) + '…' : name;
    const result = [];
    for (const u of uploads) result.push({ label: t('progressAnalyse', { name: trunc(u.file_name) }), duration: 1300 });
    for (const u of uploads) result.push({ label: t('progressEmbed',   { name: trunc(u.file_name) }), duration: 1600 });
    result.push({ label: t('progressCross'),    duration: 10000 });
    result.push({ label: t('progressAssemble'), duration: 120000 });
    return result;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // uploads/t are stable at mount — intentionally empty deps

  useEffect(() => {
    if (isDone || isError) return;
    if (stepIdx >= steps.length - 1) return;
    const timer = setTimeout(() => {
      setHistory(prev => [...prev, steps[stepIdx]?.label].slice(-3));
      setStepIdx(prev => prev + 1);
    }, steps[stepIdx]?.duration || 2000);
    return () => clearTimeout(timer);
  }, [stepIdx, isDone, isError, steps]);

  const currentLabel = steps[stepIdx]?.label || t('progressAssemble');

  return (
    <>
      {/* Backdrop — not tappable to close */}
      <div style={{ position: 'fixed', inset: 0, background: 'rgba(8,12,20,0.88)', zIndex: 500,
        backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' }} />

      {/* Sheet panel */}
      <div style={{ position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 501,
        background: '#0F1A2E', borderRadius: '32px 32px 0 0',
        paddingBottom: 'max(28px, env(safe-area-inset-bottom))',
        display: 'flex', flexDirection: 'column' }}>

        {/* Handle */}
        <div style={{ display: 'flex', justifyContent: 'center', padding: '14px 0 0' }}>
          <div style={{ width: 44, height: 5, borderRadius: 3, background: 'rgba(255,255,255,0.12)' }} />
        </div>

        {/* Body */}
        <div style={{ padding: '24px 24px 20px', display: 'flex', flexDirection: 'column', gap: 20, alignItems: 'center' }}>

          {/* Icon circle */}
          <div style={{ width: 72, height: 72, borderRadius: 36,
            background: isError ? 'rgba(220,38,38,0.15)' : isDone ? 'rgba(34,197,94,0.15)' : 'rgba(100,149,237,0.15)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            animation: (isDone || isError) ? 'none' : 'ai-pulse 2s ease-in-out infinite' }}>
            {isError ? (
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#EF4444" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
                <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
              </svg>
            ) : isDone ? (
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#22C55E" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M20 6L9 17l-5-5"/>
              </svg>
            ) : (
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#6495ED" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 2l1.6 4.8H18l-3.6 2.8 1.4 4.4L12 11.6 8.2 14l1.4-4.4L6 6.8h4.4z"/>
                <circle cx="12" cy="20" r="1.5" fill="#6495ED" stroke="none"/>
              </svg>
            )}
          </div>

          {/* Title + subtitle */}
          <div style={{ textAlign: 'center' }}>
            <h2 style={{ margin: 0, fontFamily: "'Bricolage Grotesque', sans-serif",
              fontSize: 24, fontWeight: 700, color: '#fff', letterSpacing: '-0.02em' }}>
              {isError ? t('progressErrorTitle') : isDone ? t('progressDoneTitle') : t('progressTitle')}
            </h2>
            {!isDone && !isError && (
              <p style={{ margin: '6px 0 0', fontSize: 13, color: 'rgba(255,255,255,0.45)' }}>
                {t('progressSubtitle')}
              </p>
            )}
          </div>

          {/* Step log — only during active processing */}
          {!isDone && !isError && (
            <div style={{ width: '100%', background: 'rgba(255,255,255,0.05)',
              borderRadius: 16, padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
              {history.slice(-2).map((label, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, opacity: 0.3 }}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#6B9E9A" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
                    <path d="M20 6L9 17l-5-5"/>
                  </svg>
                  <span style={{ fontSize: 11, color: '#B0C8D0', fontWeight: 600 }}>{label}</span>
                </div>
              ))}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#6495ED" strokeWidth="2.2" strokeLinecap="round"
                  style={{ animation: 'spin 1s linear infinite', flexShrink: 0 }} aria-hidden="true">
                  <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
                </svg>
                <span style={{ fontSize: 13, color: '#E8F0FF', fontWeight: 700 }}>{currentLabel}</span>
              </div>
            </div>
          )}
        </div>

        {/* Warning bar — only during active processing */}
        {!isDone && !isError && (
          <div style={{ margin: '0 20px 4px', padding: '12px 16px',
            background: 'rgba(234,179,8,0.10)', borderRadius: 14,
            display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#EAB308" strokeWidth="2.2"
              strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true">
              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
              <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
            </svg>
            <span style={{ fontSize: 12, color: '#EAB308', fontWeight: 600, lineHeight: 1.5 }}>
              {t('progressWarning')}
            </span>
          </div>
        )}
      </div>
    </>
  );
}

// ─── AiGeneratorSection ──────────────────────────────────────────────────────

function AiGeneratorSection({ t, onGenerated, canUseAI = true, used = false }) {
  const [galleryOpen,       setGalleryOpen]       = useState(false);
  const [generating,        setGenerating]        = useState(false);
  const [generatingUploads, setGeneratingUploads] = useState([]);
  const [progressState,     setProgressState]     = useState('working');
  const [galleryError,      setGalleryError]      = useState('');
  const [aiUpgradeOpen,     setAiUpgradeOpen]     = useState(false);
  const { isDemoMode } = useApp();

  const handleStartGenerate = async (uploads) => {
    setGeneratingUploads(uploads);
    setGalleryOpen(false);
    setGenerating(true);
    setProgressState('working');
    setGalleryError('');
    try {
      const res = await apiFetch('/api/uploaded-quotes/generate-templates', { quiet: true, method: 'POST' });
      if (!res.ok) { const d = await res.json().catch(() => ({})); throw new Error(d.error || t('offerUploadError')); }
      const { templates } = await res.json();
      setProgressState('done');
      await new Promise(r => setTimeout(r, 1800));
      onGenerated?.(templates || []);
    } catch (err) {
      setProgressState('error');
      await new Promise(r => setTimeout(r, 2200));
      setGalleryError(err.message || t('offerUploadError'));
      setGalleryOpen(true);
    } finally {
      setGenerating(false);
      setProgressState('working');
    }
  };

  return (
    <>
      {/* Entry button */}
      <button
        type="button"
        onClick={() => { if (!canUseAI || used) { setAiUpgradeOpen(true); return; } setGalleryError(''); setGalleryOpen(true); }}
        style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px',
          background: '#1E3A5F', borderRadius: 20, border: 0, cursor: 'pointer', textAlign: 'left',
          boxShadow: '0 4px 16px rgba(0,0,0,0.3)' }}
      >
        <div style={{ width: 38, height: 38, borderRadius: 19, background: 'rgba(255,255,255,0.14)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 2l1.6 4.8H18l-3.6 2.8 1.4 4.4L12 11.6 8.2 14l1.4-4.4L6 6.8h4.4z"/>
            <circle cx="12" cy="20" r="1.5" fill="#fff" stroke="none"/>
          </svg>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <span style={{ fontFamily: 'var(--font-heading, "Bricolage Grotesque", sans-serif)', fontSize: 15, fontWeight: 800, color: '#fff', letterSpacing: '-0.02em' }}>
              {t('galleryOpenBtn')}
            </span>
            <span style={{ height: 18, padding: '0 7px', borderRadius: 9, background: '#C4860A', color: '#fff',
              fontSize: 10, fontWeight: 800, letterSpacing: '0.05em', display: 'inline-flex', alignItems: 'center' }}>
              {t('offerUploadBeta')}
            </span>
          </div>
          <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.55)', marginTop: 2 }}>
            {t('galleryOpenSubtitle')}
          </div>
        </div>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
          <path d="M9 18l6-6-6-6"/>
        </svg>
      </button>

      {galleryOpen && (
        <QuoteGallerySheet
          onClose={() => setGalleryOpen(false)}
          onStartGenerate={handleStartGenerate}
          initialError={galleryError}
          t={t}
        />
      )}

      {generating && (
        <GenerateProgressSheet
          uploads={generatingUploads}
          progressState={progressState}
          t={t}
        />
      )}

      {aiUpgradeOpen && (
        <Sheet isOpen onClose={() => setAiUpgradeOpen(false)} title={used ? t('aiUsedTitle') : t('aiUpgradeTitle')}>
          <p style={{ margin: '0 0 16px', fontSize: 14, color: '#5A5F68', lineHeight: 1.6 }}>{used ? t('aiUsedBody') : t('aiUpgradeBody')}</p>
          <a
            href={isDemoMode ? '/demo/elofizetes' : '/elofizetes'}
            onClick={() => setAiUpgradeOpen(false)}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 60, borderRadius: 30, background: 'var(--m-ink, #0E1116)', color: '#fff', fontSize: 15, fontWeight: 800, textDecoration: 'none' }}
          >
            {t('addTmplUpgradeCta')}
          </a>
        </Sheet>
      )}
    </>
  );
}

// ─── Main page ───────────────────────────────────────────────────────────────

export default function SablonokMobile() {
  const t      = useTranslations('sablonok');
  const router = useRouter();
  const { currentUser, isDemoMode } = useApp();
  const tier = getEffectiveTier(currentUser ?? {});
  const canCreateOwn  = tier !== 'free'; // Basic+ can create own templates
  const canUseAI      = tier !== 'free'; // Basic+ can use AI generator
  const canDuplicate  = tier !== 'free'; // Basic+ can duplicate platform templates

  const [aiGenerated, setAiGenerated] = useState(false);
  const [platform, setPlatform]   = useState([]);
  const [userTmpls, setUserTmpls] = useState([]);
  const [loading, setLoading]     = useState(true);
  const [tab, setTab]             = useState('platform');
  const [selected, setSelected]   = useState(null);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [query, setQuery]         = useState('');
  const [openTrade, setOpenTrade] = useState(null);
  const [compactBar, setCompactBar] = useState(false);
  const [formOpen,       setFormOpen]       = useState(false);
  const [formMode,       setFormMode]       = useState('create');
  const [formTemplate,   setFormTemplate]   = useState(null);
  const [openPod, setOpenPod] = useState(1); // 1 | 2 | 3 | null
  const togglePod = (n) => setOpenPod(prev => prev === n ? null : n);

  // Split user templates: suggestions (ai_generated, pending review) vs finalized
  const finalTmpls  = userTmpls.filter(tmpl => tmpl.source !== 'ai_generated');
  const suggestions = userTmpls.filter(tmpl => tmpl.source === 'ai_generated');

  // Open POD 2 when suggestions exist
  useEffect(() => {
    if (suggestions.length > 0) {
      const timer = setTimeout(() => setOpenPod(2), 0);
      return () => clearTimeout(timer);
    }
  }, [suggestions.length]);

  const [addTmplUpgradeOpen, setAddTmplUpgradeOpen] = useState(false);
  function openCreate()          { setFormTemplate(null); setFormMode('create');  setFormOpen(true); }
  function openAddTemplate()     { if (!canCreateOwn) { setAddTmplUpgradeOpen(true); return; } openCreate(); }
  // "New template" in the dashboard's + sheet lands here; wait for the user so the tier is known
  const wantsNew = useSearchParams().get('new') === '1';
  const userId = currentUser?.id;
  useEffect(() => {
    if (!wantsNew || !userId) return;
    const timer = setTimeout(openAddTemplate, 0);
    return () => clearTimeout(timer);
  }, [wantsNew, userId]); // eslint-disable-line react-hooks/exhaustive-deps
  function openEdit(tmpl)     { setFormTemplate(tmpl); setFormMode('edit');    setFormOpen(true); }
  function openApprove(tmpl)  { setFormTemplate(tmpl); setFormMode('approve'); setFormOpen(true); }
  function handleUserSelect(tmpl) {
    tmpl.source === 'ai_generated' ? openApprove(tmpl) : openEdit(tmpl);
  }

  async function handleSaveTemplate({ name, trade, section_names, entries }, id, approve = false) {
    if (id) {
      const body = { name, trade, section_names, entries };
      if (approve) body.source = 'manual';
      const res = await apiFetch(`/api/sablonok/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        if (d.limit_reached) { setUpgradeOpen(true); return; }
        throw new Error(d.error);
      }
      await fetchTemplates();
    } else {
      const res = await apiFetch('/api/sablonok', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, trade, section_names, entries }) });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        if (d.limit_reached) { setUpgradeOpen(true); return; }
        throw new Error(d.error);
      }
      await fetchTemplates();
    }
  }

  async function handleDeleteTemplate(id) {
    const res = await apiFetch(`/api/sablonok/${id}`, { method: 'DELETE' });
    if (!res.ok) { const d = await res.json(); throw new Error(d.error); }
    await fetchTemplates();
  }

  async function handleDuplicate(template) {
    if (!canDuplicate) { setUpgradeOpen(true); return; }
    const entries = (template.template_entries || []).map(e => ({
      name: e.name,
      entry_type: e.entry_type,
      unit: e.unit,
      qty_formula: e.qty_formula || 'fixed',
      qty_rate: e.qty_rate ?? 1,
      suggested_price_huf: e.suggested_price_huf ?? null,
      section: e.section || 'fo_munka',
    }));
    const res = await apiFetch('/api/sablonok', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: `${template.name}_copy`,
        trade: template.trade_key || template.trade || 'általános',
        entries,
        source: 'duplicated',
      }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      if (d.limit_reached || d.upgrade_required) { setUpgradeOpen(true); return; }
      throw new Error(d.error || 'Hiba történt');
    }
    await fetchTemplates();
    setTab('user');
    setSelected(null);
    setFormOpen(false);
  }

  const scrollRef = useRef(null);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => setCompactBar(el.scrollTop > 100);
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  const fetchTemplates = useCallback(async () => {
    setLoading(true);
    try {
      const res  = await apiFetch('/api/sablonok');
      const data = await res.json();
      if (res.ok) {
        setPlatform(data.platform || []);
        setUserTmpls(data.user || []);
        setAiGenerated(!!data.ai_templates_generated);
      }
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { fetchTemplates(); }, [fetchTemplates]);

  // Group by trade_key for ordered sections
  const groups     = {};
  const tradeLabel = {};
  for (const tmpl of platform) {
    const key = tmpl.trade_key || tmpl.trade;
    if (!groups[key]) groups[key] = [];
    groups[key].push(tmpl);
    tradeLabel[key] = tmpl.trade;
  }
  const orderedTrades = [
    ...TRADE_ORDER.filter(k => groups[k]),
    ...Object.keys(groups).filter(k => !TRADE_ORDER.includes(k)).sort(),
  ];

  // Search
  const q = query.trim().toLowerCase();
  const activeList = tab === 'platform' ? platform : userTmpls;
  const searchResults = q
    ? activeList.filter(tmpl =>
        tmpl.name.toLowerCase().includes(q) ||
        tmpl.trade.toLowerCase().includes(q) ||
        (tmpl.description || '').toLowerCase().includes(q)
      )
    : [];

  const BTN = { width: 48, height: 48, border: 0, borderRadius: 24, background: 'rgba(255,255,255,0.18)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 };

  return (
    <div className="m-screen-2">

      {/* Compact sticky bar */}
      <div style={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 28, background: HEADER_BG, padding: '10px 16px', paddingTop: 'max(10px, env(safe-area-inset-top))', display: 'flex', alignItems: 'center', gap: 10, borderRadius: '0 0 22px 22px', boxShadow: '0 4px 20px rgba(0,0,0,0.3)', transform: compactBar ? 'translateY(0)' : 'translateY(-110%)', transition: 'transform 0.22s cubic-bezier(0.4,0,0.2,1)', pointerEvents: compactBar ? 'auto' : 'none' }}>
        <button aria-label={t('backBtn')} onClick={() => router.back()} style={{ ...BTN, width: 40, height: 40, borderRadius: 20 }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>
        </button>
        <span style={{ flex: 1, fontSize: 16, fontWeight: 700, color: '#fff' }}>{t('title')}</span>
        {tab === 'user' && (
          <button onClick={openAddTemplate} aria-label={t('addTemplateBtn')} style={{ width: 36, height: 36, borderRadius: 18, border: 0, background: 'rgba(255,255,255,0.18)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', marginRight: 4 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
          </button>
        )}
        {[
          { key: 'platform', label: t('tabPlatform') },
          { key: 'user',     label: t('tabMine')     },
        ].map(({ key, label }) => (
          <button key={key} onClick={() => { setTab(key); setQuery(''); }}
            style={{ height: 32, padding: '0 14px', borderRadius: 16, border: 0, cursor: 'pointer', fontSize: 12, fontWeight: 700, background: tab === key ? '#fff' : 'rgba(255,255,255,0.14)', color: tab === key ? '#0E1116' : 'rgba(255,255,255,0.7)' }}>
            {label}
          </button>
        ))}
      </div>

      {/* Scroll container */}
      <div ref={scrollRef} style={{ overflowY: 'auto', height: '100%', background: 'var(--m-canvas)',
        paddingBottom: 'calc(env(safe-area-inset-bottom) + 80px)' }}>

        {/* Full header */}
        <header style={{ position: 'relative', overflow: 'hidden', boxSizing: 'border-box', padding: '18px 16px 0', paddingTop: 'max(18px, env(safe-area-inset-top))', borderRadius: '0 0 32px 32px', background: HEADER_BG, color: '#fff', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <span aria-hidden="true" style={{ position: 'absolute', right: -80, top: -100, width: 280, height: 280, borderRadius: 140, background: 'rgba(255,255,255,0.07)', pointerEvents: 'none' }} />
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <button aria-label={t('backBtn')} onClick={() => router.back()} style={BTN}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>
            </button>
            <span style={{ height: 36, padding: '0 14px', borderRadius: 18, fontSize: 13, fontWeight: 700, background: 'rgba(255,255,255,0.14)', display: 'inline-flex', alignItems: 'center', color: '#fff' }}>
              {tab === 'user'
                ? t('templateCount', { count: userTmpls.length })
                : platform.length > 0 ? t('templateCount', { count: platform.length }) : ''}
            </span>
            {tab === 'user' ? (
              <button onClick={openAddTemplate} aria-label={t('addTemplateBtn')} style={{ ...BTN, background: 'rgba(255,255,255,0.18)' }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
              </button>
            ) : (
              <div style={{ width: 48 }} />
            )}
          </div>
          <span style={{ position: 'relative', fontSize: 13, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#C4860A' }}>
            {t('kicker')}
          </span>
          <h1 style={{ position: 'relative', margin: 0, fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 32, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.1 }}>
            {t('title')}
          </h1>
          <div style={{ position: 'relative', display: 'flex', marginTop: 6, borderBottom: '1px solid rgba(255,255,255,0.12)' }}>
            {[
              { key: 'platform', label: t('tabPlatform') },
              { key: 'user',     label: t('tabMine')     },
            ].map(({ key, label }) => (
              <button key={key} onClick={() => { setTab(key); setQuery(''); }}
                style={{ flex: 1, height: 46, background: 'transparent', border: 0, borderBottom: tab === key ? '2.5px solid #C4860A' : '2.5px solid transparent', marginBottom: -1, color: tab === key ? '#fff' : 'rgba(255,255,255,0.4)', fontSize: 14, fontWeight: 700, cursor: 'pointer', transition: 'color 0.15s, border-color 0.15s' }}>
                {label}
              </button>
            ))}
          </div>
        </header>

        {/* Content */}
        <div style={{ padding: '0 14px' }}>
          {/* Search bar */}
          <div style={{ position: 'relative', padding: '14px 0 16px' }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#8A8F9A" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}>
              <circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/>
            </svg>
            <input maxLength={LIMIT.search} type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder={t('searchPlaceholder')}
              style={{ width: '100%', boxSizing: 'border-box', height: 46, paddingLeft: 40, paddingRight: query ? 42 : 16, borderRadius: 14, border: 0, background: '#fff', fontSize: 15, fontWeight: 500, color: '#0E1116', outline: 'none', boxShadow: '0 2px 10px rgba(0,0,0,0.08)', WebkitAppearance: 'none', appearance: 'none' }}
            />
            {query && (
              <button onClick={() => setQuery('')} aria-label={t('closeBtn')}
                style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: '#E8E5DF', border: 0, borderRadius: '50%', width: 22, height: 22, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#5A5F68" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>
              </button>
            )}
          </div>

          {/* Platform tab */}
          {tab === 'platform' && (
            loading ? (
              <div style={{ display: 'flex', justifyContent: 'center', padding: '48px 0' }}>
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" aria-hidden="true" style={{ animation: 'spin 1s linear infinite' }}>
                  <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
                </svg>
              </div>
            ) : q ? (
              searchResults.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '48px 24px', color: '#8A8F9A' }}>
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true" style={{ marginBottom: 10 }}><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/></svg>
                  <p style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{t('searchEmpty')}</p>
                </div>
              ) : <TileGrid templates={searchResults} onSelect={setSelected} t={t} showTrade={true} />
            ) : (
              orderedTrades.map((key) => {
                const tc = TRADE_COLOR[key] || TRADE_COLOR['általános'];
                const isOpen = openTrade === key;
                return (
                  <div key={key} style={{ marginBottom: 8 }}>
                    <button onClick={() => setOpenTrade(isOpen ? null : key)}
                      style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '0 16px', height: 54, background: tc.bg, color: tc.fg, border: 0, borderRadius: isOpen ? '20px 20px 0 0' : '20px', cursor: 'pointer', textAlign: 'left', boxShadow: '0 4px 16px rgba(0,0,0,0.3)' }}>
                      <span style={{ width: 10, height: 10, borderRadius: 5, background: 'rgba(255,255,255,0.3)', flexShrink: 0 }} aria-hidden="true" />
                      <span style={{ flex: 1, fontSize: 15, fontWeight: 800, textTransform: 'capitalize', letterSpacing: '-0.01em' }}>{tradeLabel[key] || key}</span>
                      <span style={{ height: 22, padding: '0 10px', borderRadius: 11, background: 'rgba(255,255,255,0.18)', fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
                        {t('templateCount', { count: groups[key].length })}
                      </span>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
                        style={{ transform: isOpen ? 'rotate(90deg)' : 'rotate(0)', transition: 'transform 0.2s', flexShrink: 0 }} aria-hidden="true">
                        <path d="M9 18l6-6-6-6"/>
                      </svg>
                    </button>
                    {isOpen && (
                      <div style={{ borderRadius: '0 0 20px 20px', background: '#0D0F13', padding: 12, boxShadow: '0 6px 20px rgba(0,0,0,0.25)' }}>
                        <TileGrid templates={groups[key]} onSelect={setSelected} t={t} showTrade={false} />
                      </div>
                    )}
                  </div>
                );
              })
            )
          )}

          {/* My templates tab */}
          {tab === 'user' && (
            <>
              {q ? (
                  searchResults.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '48px 24px', color: '#8A8F9A' }}>
                      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true" style={{ marginBottom: 10 }}><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/></svg>
                      <p style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{t('searchEmpty')}</p>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {searchResults.map(tmpl => (
                        <SuggestionCard key={tmpl.id} template={tmpl} onSelect={handleUserSelect} t={t} />
                      ))}
                    </div>
                  )
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>

                    {/* ── POD 1: Sablonok (finalized / approved only) ── */}
                    <div>
                      <button
                        type="button"
                        onClick={() => togglePod(1)}
                        style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '0 16px', height: 68,
                          background: '#15181E', color: '#fff', border: 0,
                          borderRadius: openPod === 1 ? '20px 20px 0 0' : '20px',
                          cursor: 'pointer', textAlign: 'left',
                          boxShadow: openPod === 1 ? 'none' : '0 4px 16px rgba(0,0,0,0.3)' }}>
                        <span style={{ flex: 1, fontFamily: 'var(--font-heading, "Bricolage Grotesque", sans-serif)', fontSize: 15, fontWeight: 800, letterSpacing: '-0.02em' }}>{t('pod1Title')}</span>
                        <span style={{ height: 22, padding: '0 9px', borderRadius: 11, background: 'rgba(255,255,255,0.18)', color: '#fff', fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
                          {t('templateCount', { count: finalTmpls.length })}
                        </span>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.6)" strokeWidth="2.5" strokeLinecap="round"
                          style={{ transform: openPod === 1 ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s', flexShrink: 0 }} aria-hidden="true">
                          <path d="M9 18l6-6-6-6"/>
                        </svg>
                      </button>
                      {openPod === 1 && (
                        <div style={{ background: '#0D0F13', padding: '18px 14px 22px', borderRadius: '0 0 20px 20px', boxShadow: '0 6px 20px rgba(0,0,0,0.25)', minHeight: 72 }}>
                          {loading ? (
                            <div style={{ display: 'flex', justifyContent: 'center', padding: '24px 0' }}>
                              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth="2" strokeLinecap="round" aria-hidden="true" style={{ animation: 'spin 1s linear infinite' }}>
                                <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
                              </svg>
                            </div>
                          ) : finalTmpls.length === 0 ? (
                            <div style={{ textAlign: 'center', padding: '24px 16px' }}>
                              {tier === 'free' ? (
                                <>
                                  <p style={{ margin: '0 0 10px', fontSize: 14, fontWeight: 700, color: '#fff' }}>{t('pod1EmptyFreeTitle')}</p>
                                  <p style={{ margin: '0 0 16px', fontSize: 12, color: 'rgba(255,255,255,0.4)', lineHeight: 1.5 }}>{t('pod1EmptyFreeSub')}</p>
                                  <a href={isDemoMode ? '/demo/elofizetes' : '/elofizetes'} style={{ display: 'inline-flex', alignItems: 'center', height: 40, padding: '0 20px', borderRadius: 20, background: 'rgba(255,255,255,0.14)', color: '#fff', fontSize: 13, fontWeight: 700, textDecoration: 'none' }}>
                                    {t('upgradeCta')}
                                  </a>
                                </>
                              ) : (
                                <>
                                  <p style={{ margin: '0 0 4px', fontSize: 14, fontWeight: 700, color: '#fff' }}>{t('pod1EmptyTitle')}</p>
                                  <p style={{ margin: '0 0 16px', fontSize: 12, color: 'rgba(255,255,255,0.4)', lineHeight: 1.4 }}>{t('pod1EmptySub')}</p>
                                  <button type="button" onClick={openAddTemplate}
                                    style={{ height: 40, padding: '0 20px', borderRadius: 20, border: 0, background: 'rgba(255,255,255,0.14)', color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                                    {t('newTemplateBtn')}
                                  </button>
                                </>
                              )}
                            </div>
                          ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                              {finalTmpls.some(tmpl => tmpl.locked) && (
                                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '12px 14px', borderRadius: 14, background: 'rgba(255,255,255,0.07)', marginBottom: 4 }}>
                                  <svg width="15" height="15" viewBox="0 0 24 24" fill="rgba(255,255,255,0.5)" style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true"><path d="M17 11H7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2zM12 17a1 1 0 1 1 0-2 1 1 0 0 1 0 2zm5-6V9a5 5 0 0 0-10 0v2H5V9a7 7 0 1 1 14 0v2h-2z"/></svg>
                                  <div style={{ flex: 1, minWidth: 0 }}>
                                    <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.65)', lineHeight: 1.5, display: 'block' }}>
                                      {tier === 'free' ? t('lockedBannerFree') : t('lockedBanner', { count: finalTmpls.filter(tmpl => tmpl.locked).length })}
                                    </span>
                                    <a href={isDemoMode ? '/demo/elofizetes' : '/elofizetes'} style={{ display: 'inline-flex', alignItems: 'center', marginTop: 8, height: 28, padding: '0 12px', borderRadius: 14, background: 'rgba(255,255,255,0.14)', color: '#fff', fontSize: 11, fontWeight: 700, textDecoration: 'none' }}>
                                      {t('upgradeCta')}
                                    </a>
                                  </div>
                                </div>
                              )}
                              {finalTmpls.map(tmpl => (
                                <SuggestionCard key={tmpl.id} template={tmpl} onSelect={handleUserSelect} t={t} />
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* ── POD 2: Generator + unapproved suggestions — always visible ── */}
                    {true && (
                      <div>
                        <button
                          type="button"
                          onClick={() => togglePod(2)}
                          style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '0 16px', height: 68,
                            background: '#1E3A5F', color: '#fff', border: 0,
                            borderRadius: openPod === 2 ? '20px 20px 0 0' : '20px',
                            cursor: 'pointer', textAlign: 'left',
                            boxShadow: openPod === 2 ? 'none' : '0 4px 16px rgba(0,0,0,0.3)' }}>
                          <span style={{ flex: 1, fontFamily: 'var(--font-heading, "Bricolage Grotesque", sans-serif)', fontSize: 15, fontWeight: 800, letterSpacing: '-0.02em' }}>{t('pod2Title')}</span>
                          {suggestions.length > 0 && (
                            <span style={{ height: 22, padding: '0 9px', borderRadius: 11, background: 'rgba(255,255,255,0.18)', color: '#fff', fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
                              {t('pod2Count', { count: suggestions.length })}
                            </span>
                          )}
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.6)" strokeWidth="2.5" strokeLinecap="round"
                            style={{ transform: openPod === 2 ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s', flexShrink: 0 }} aria-hidden="true">
                            <path d="M9 18l6-6-6-6"/>
                          </svg>
                        </button>
                        {openPod === 2 && (
                          <div style={{ background: '#0A1225', padding: '18px 14px 22px', borderRadius: '0 0 20px 20px', boxShadow: '0 6px 20px rgba(0,0,0,0.25)', display: 'flex', flexDirection: 'column', gap: 18 }}>
                            <AiGeneratorSection t={t} canUseAI={canUseAI} used={tier === 'basic' && aiGenerated} onGenerated={newTmpls => {
                                if (newTmpls.length) setAiGenerated(true);
                                setUserTmpls(prev => [...newTmpls, ...prev]);
                              }} />
                            {suggestions.length > 0 ? (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                                <p style={{ margin: 0, fontFamily: 'var(--font-heading, "Bricolage Grotesque", sans-serif)', fontSize: 16, fontWeight: 700, color: '#fff', letterSpacing: '-0.01em', paddingLeft: 2 }}>
                                  {t('suggestionsHeader')}
                                </p>
                                {suggestions.map(tmpl => (
                                  <SuggestionCard key={tmpl.id} template={tmpl} onSelect={openApprove} t={t} />
                                ))}
                              </div>
                            ) : null}
                          </div>
                        )}
                      </div>
                    )}

                    {/* ── POD 3: Sablon Ajánlások (placeholder) ── */}
                    <div>
                      <button
                        type="button"
                        onClick={() => togglePod(3)}
                        style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '0 16px', height: 68,
                          background: '#1F2D3D', color: '#fff', border: 0,
                          borderRadius: openPod === 3 ? '20px 20px 0 0' : '20px',
                          cursor: 'pointer', textAlign: 'left',
                          boxShadow: openPod === 3 ? 'none' : '0 4px 16px rgba(0,0,0,0.3)' }}>
                        <span style={{ flex: 1, fontFamily: 'var(--font-heading, "Bricolage Grotesque", sans-serif)', fontSize: 15, fontWeight: 800, letterSpacing: '-0.02em' }}>{t('pod3Title')}</span>
                        <span style={{ height: 20, padding: '0 8px', borderRadius: 10, background: 'rgba(255,255,255,0.12)', color: 'rgba(255,255,255,0.5)', fontSize: 10, fontWeight: 800, letterSpacing: '0.06em', display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
                          {t('pod3Badge')}
                        </span>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="2.5" strokeLinecap="round"
                          style={{ transform: openPod === 3 ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s', flexShrink: 0 }} aria-hidden="true">
                          <path d="M9 18l6-6-6-6"/>
                        </svg>
                      </button>
                      {openPod === 3 && (
                        <div style={{ background: '#131C26', padding: 12, borderRadius: '0 0 20px 20px', boxShadow: '0 6px 20px rgba(0,0,0,0.25)' }}>
                          <div style={{ background: 'rgba(255,255,255,0.05)', borderRadius: 16, padding: '18px 16px', display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                            <div style={{ width: 40, height: 40, borderRadius: 20, background: 'rgba(255,255,255,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
                                <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
                              </svg>
                            </div>
                            <p style={{ margin: 0, fontSize: 13, color: 'rgba(255,255,255,0.5)', lineHeight: 1.55 }}>
                              {t('pod3CardText')}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>

                  </div>
                )}
              </>
            )}
        </div>
      </div>

      {/* Template detail sheet (platform templates) */}
      {selected && (
        <TemplateDetailSheet
          template={selected}
          onClose={() => setSelected(null)}
          onDuplicate={handleDuplicate}
          canDuplicate={canDuplicate}
          t={t}
        />
      )}

      {/* Template form (create / edit user templates) */}
      {formOpen && (
        <TemplateFormSheet
          mode={formMode}
          template={formTemplate}
          platform={platform}
          onSave={handleSaveTemplate}
          onDelete={handleDeleteTemplate}
          onClose={() => setFormOpen(false)}
          onDuplicate={handleDuplicate}
          locked={!!formTemplate?.locked}
          t={t}
        />
      )}

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes ai-pulse { 0%,100%{opacity:0.7;transform:scale(1)} 50%{opacity:1;transform:scale(1.06)} }
        @keyframes shimmer { 0%{opacity:.45} 60%{opacity:1} 100%{opacity:.45} }
        input[type=search]::-webkit-search-cancel-button { display: none; }
      `}</style>
      <UpgradeModal isOpen={upgradeOpen} onClose={() => setUpgradeOpen(false)} />

      {/* Add-template upgrade sheet — shown when Free user taps the + button */}
      {addTmplUpgradeOpen && (
        <Sheet isOpen onClose={() => setAddTmplUpgradeOpen(false)} title={t('addTmplUpgradeTitle')}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '4px 0 8px' }}>
            <p style={{ margin: 0, fontSize: 14, color: '#5A5F68', lineHeight: 1.6 }}>{t('addTmplUpgradeBody')}</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', gap: 10, padding: '12px 14px', borderRadius: 14, background: '#F0EDE6' }}>
                <span style={{ fontSize: 20 }}>⭐</span>
                <div>
                  <p style={{ margin: '0 0 2px', fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{t('addTmplUpgradeBasicLabel')}</p>
                  <p style={{ margin: 0, fontSize: 12, color: '#5A5F68' }}>{t('addTmplUpgradeBasicDesc')}</p>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 10, padding: '12px 14px', borderRadius: 14, background: '#F0EDE6' }}>
                <span style={{ fontSize: 20 }}>🚀</span>
                <div>
                  <p style={{ margin: '0 0 2px', fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{t('addTmplUpgradePremiumLabel')}</p>
                  <p style={{ margin: 0, fontSize: 12, color: '#5A5F68' }}>{t('addTmplUpgradePremiumDesc')}</p>
                </div>
              </div>
            </div>
          </div>
          <a
            href={isDemoMode ? '/demo/elofizetes' : '/elofizetes'}
            onClick={() => setAddTmplUpgradeOpen(false)}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 60, borderRadius: 30, background: 'var(--m-ink, #0E1116)', color: '#fff', fontSize: 15, fontWeight: 800, textDecoration: 'none', margin: '8px 0 0' }}
          >
            {t('addTmplUpgradeCta')}
          </a>
        </Sheet>
      )}
    </div>
  );
}
