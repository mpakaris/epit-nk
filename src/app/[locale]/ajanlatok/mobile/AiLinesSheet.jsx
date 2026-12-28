'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import Sheet from '@/components/mobile/Sheet';
import SheetActions from '@/components/mobile/SheetActions';
import { ConfirmModal } from '@/components/Modal';
import { ItemExtras } from '@/components/mobile/ItemExtras';
import { TYPE_META } from '@/components/mobile/itemTypeUi';
import { formatMoney } from '@/lib/constants';
import { lineAmount } from '@/lib/aiQuoteLines';

/**
 * AI lines of a section, waiting for review. Nothing is saved until the contractor accepts;
 * "×" on a line rejects it. `onSave(lines, replace)`.
 */
export default function AiLinesSheet({ lines: proposed, hasEntries, busy, currency, onSave, onClose }) {
  const t = useTranslations('mobilePods');
  const [rejected, setRejected] = useState(() => new Set());
  const [confirmReplace, setConfirmReplace] = useState(false);
  const lines = proposed.filter((_, i) => !rejected.has(i));

  return (
    <Sheet onClose={onClose} ariaLabel={t('dictateGenerated', { count: lines.length })} footer={
      <SheetActions onCancel={onClose} label={t('itemsRejectAllBtn')}>
        <button type="button" disabled={busy || !lines.length} onClick={() => onSave(lines, false)}
          style={{ width: '100%', height: 52, border: 0, borderRadius: 26, background: 'var(--m-offer, #6D3FD1)', color: '#fff', fontSize: 15, fontWeight: 700, cursor: 'pointer', opacity: busy || !lines.length ? 0.5 : 1 }}>
          {t('aiAcceptLines', { count: lines.length })}
        </button>
      </SheetActions>
    }>
      <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700, color: 'var(--m-ink)' }}>
        {t('dictateGenerated', { count: lines.length })}
      </span>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {proposed.map((e, i) => {
          if (rejected.has(i)) return null;
          const m = TYPE_META[e.entry_type] || TYPE_META.other;
          const amount = lineAmount(e);
          return (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 4px 4px 12px', borderRadius: 14, background: m.bg }}>
              <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 600, color: '#0E1116' }}>
                {e.work_description}
                <ItemExtras note={e.notes} steps={e.steps} />
              </span>
              {amount > 0 && <span style={{ fontSize: 13, fontWeight: 700, color: '#5A5F68' }}>{formatMoney(amount, currency)}</span>}
              <button type="button" aria-label={`${t('itemsRejectBtn')}: ${e.work_description}`} onClick={() => setRejected(prev => new Set(prev).add(i))}
                style={{ flexShrink: 0, width: 44, height: 44, border: 0, background: 'transparent', color: '#5A5F68', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            </div>
          );
        })}
      </div>
      {hasEntries && lines.length > 0 && (
        <button type="button" disabled={busy} onClick={() => setConfirmReplace(true)}
          style={{ minHeight: 44, border: 0, borderRadius: 22, background: '#F1F1F3', color: '#0E1116', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
          {t('templateReplace')}
        </button>
      )}
      <ConfirmModal isOpen={confirmReplace} title={t('templateReplace')} message={t('aiReplaceMsg')}
        onClose={() => setConfirmReplace(false)} onConfirm={() => { setConfirmReplace(false); onSave(lines, true); }}
        confirmLabel={t('templateReplace')} cancelLabel={t('templateCancel')} />
    </Sheet>
  );
}
