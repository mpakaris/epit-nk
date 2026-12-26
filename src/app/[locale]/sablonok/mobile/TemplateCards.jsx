'use client';

import { TRADE_COLOR } from './sablonShared';

export function TemplateTile({ template, onSelect, t, showTrade = false }) {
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

export function SuggestionCard({ template, onSelect, t }) {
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
