'use client';

import { useTranslations } from 'next-intl';
import { PendingItemRow } from './ItemRows';

/** AI items of a section that wait for the contractor's accept or reject. */
export default function PendingSuggestions({ items, onAccept, onReject }) {
  const tM = useTranslations('mobilePods');
  if (!items.length) return null;
  const all = { minHeight: 44, border: 0, borderRadius: 22, fontSize: 13, fontWeight: 700, cursor: 'pointer' };
  return (
    <div style={{ marginBottom: 10 }}>
      {items.map(item => (
        <PendingItemRow key={item.id} item={item} onAccept={() => onAccept([item])} onDismiss={() => onReject([item])} />
      ))}
      {items.length > 1 && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <button type="button" onClick={() => onReject(items)} style={{ ...all, background: '#EFEDE8', color: '#0E1116' }}>{tM('itemsRejectAllBtn')}</button>
          <button type="button" onClick={() => onAccept(items)} style={{ ...all, background: '#0E1116', color: '#fff' }}>{tM('itemsAcceptAllBtn')}</button>
        </div>
      )}
    </div>
  );
}
