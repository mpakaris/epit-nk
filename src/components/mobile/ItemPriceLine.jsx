'use client';

import { useTranslations } from 'next-intl';

const huf = n => Math.round(n).toLocaleString('hu-HU');

/** "150 m² × 11 000 Ft/m²  1 650 000 Ft" under a survey item that has a price. */
export function ItemPriceLine({ item }) {
  const tM = useTranslations('mobilePods');
  if (item.suggested_price_huf == null) return null;
  const hasFormula = item.quantity != null && item.suggested_unit_price_huf != null;
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingLeft: 46 }}>
      <span style={{ fontSize: 12, fontWeight: 600, color: '#8A8F97' }}>
        {hasFormula ? `${Number(item.quantity).toLocaleString('hu-HU')} ${item.unit} × ${huf(item.suggested_unit_price_huf)} Ft/${item.unit}` : ''}
      </span>
      <span style={{ fontSize: 14, fontWeight: 700, color: '#0E1116', whiteSpace: 'nowrap' }}>
        {tM('itemPriceHuf', { amount: huf(item.suggested_price_huf) })}
      </span>
    </div>
  );
}
