'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Loader2, X } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { formatMoney } from '@/lib/constants';
import { lineAmount } from '@/lib/aiQuoteLines';

/**
 * AI lines of a section, waiting for review. Nothing is saved until the contractor accepts;
 * "×" on a line rejects it. `onSave(lines, replace)`.
 */
export default function AiLinesReview({ lines: proposed, hasEntries, busy, error, onSave, onClose }) {
  const t = useTranslations('mobilePods');
  const { userCurrency } = useApp();
  const [rejected, setRejected] = useState(() => new Set());
  const [replacing, setReplacing] = useState(false); // asks once before the old lines go
  const lines = proposed.filter((_, i) => !rejected.has(i));
  const off = busy || !lines.length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, color: 'var(--text-primary)' }}>
      <b>{t('dictateGenerated', { count: lines.length })}</b>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: '50vh', overflowY: 'auto' }}>
        {proposed.map((e, i) => !rejected.has(i) && (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ flex: 1, minWidth: 0 }}>
              {e.work_description}
              <span className="dk-m"> {e.quantity} {e.unit}</span>
            </span>
            {lineAmount(e) > 0 && <b>{formatMoney(lineAmount(e), userCurrency)}</b>}
            <button type="button" className="dk-btn dk-btn-l" aria-label={`${t('itemsRejectBtn')}: ${e.work_description}`} disabled={busy}
              onClick={() => setRejected(prev => new Set(prev).add(i))}>
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
      {replacing && <span className="dk-error" role="alert">{t('aiReplaceMsg')}</span>}
      {error && <span className="dk-error" role="alert">{error}</span>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" className="dk-btn dk-btn-l" disabled={busy} onClick={onClose}>{t('itemsRejectAllBtn')}</button>
        {hasEntries && (
          <button type="button" className="dk-btn dk-btn-l" disabled={off} onClick={() => (replacing ? onSave(lines, true) : setReplacing(true))}>
            {t('templateReplace')}
          </button>
        )}
        <button type="button" className="dk-btn dk-btn-dark" disabled={off} onClick={() => onSave(lines, false)}>
          {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />} {t('aiAcceptLines', { count: lines.length })}
        </button>
      </div>
    </div>
  );
}
