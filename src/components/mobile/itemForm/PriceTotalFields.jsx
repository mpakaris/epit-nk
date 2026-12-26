import { FIELD, LABEL, COLUMN } from './styles';

const UNIT = { position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 11, fontWeight: 700, pointerEvents: 'none' };

/** Unit price the user types, and the line total next to it. accent: { strong, tint, ink }. */
export default function PriceTotalFields({ priceLabel, totalLabel, price, onPrice, total, currency, accent }) {
  const has = total > 0;
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
      <label style={COLUMN}>
        <span style={LABEL}>{priceLabel}</span>
        <div style={{ position: 'relative' }}>
          <input type="number" inputMode="numeric" min="0" value={price} onChange={e => onPrice(e.target.value)} onFocus={e => e.target.select()} placeholder="0"
            style={{ ...FIELD, paddingRight: 42 }} />
          <span style={{ ...UNIT, color: '#8A8F97' }}>{currency}</span>
        </div>
      </label>
      <div style={COLUMN}>
        <span style={LABEL}>{totalLabel}</span>
        <div style={{ position: 'relative', height: 56, borderRadius: 18, background: has ? accent.tint : '#F7F5EF', display: 'flex', alignItems: 'center', paddingLeft: 14, paddingRight: 42, boxSizing: 'border-box' }}>
          <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: has ? 18 : 15, fontWeight: 700, letterSpacing: '-0.02em', color: has ? accent.strong : '#B0ADA6', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {has ? total.toLocaleString('hu-HU') : '0'}
          </span>
          <span style={{ ...UNIT, color: has ? accent.ink : '#B0ADA6' }}>{currency}</span>
        </div>
      </div>
    </div>
  );
}
