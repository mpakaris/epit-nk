'use client';

import { useTranslations } from 'next-intl';
import { huf } from '@/components/desktop/ProductPicker';

/** "150 m² × 11 000 · 1 650 000 Ft" under a survey item that has a price. */
export default function ItemPrice({ item }) {
  const t = useTranslations('mobilePods');
  if (item.suggested_price_huf == null) return null;
  const formula = item.quantity != null && item.suggested_unit_price_huf != null
    ? `${Number(item.quantity).toLocaleString('hu-HU')} ${item.unit || ''} × ${huf(item.suggested_unit_price_huf)}`
    : '';
  return (
    <span style={{ display: 'flex', gap: 12, marginTop: 4, fontSize: 12, fontWeight: 600, color: '#8A8F98' }}>
      {formula && <span>{formula}</span>}
      <span style={{ color: '#0E1116', fontWeight: 700 }}>{t('itemPriceHuf', { amount: huf(item.suggested_price_huf) })}</span>
    </span>
  );
}
