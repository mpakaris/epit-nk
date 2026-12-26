import { UNIT_I18N } from '@/lib/constants';
import DecimalInput from '@/components/DecimalInput';
import { LABEL } from './styles';

const ROUND = { width: 44, height: 44, border: 0, borderRadius: 22, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' };

/** accent: { strong, tint, ink }. tUnit translates the unit keys of UNIT_I18N. */
export default function QtyUnitField({ label, qty, onQty, units, unit, onUnit, accent, tUnit }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <span style={LABEL}>{label}</span>
      <div style={{ display: 'grid', gridTemplateColumns: '4fr 8fr', gap: 12, alignItems: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
          <button type="button" onClick={() => onQty((Number(qty) || 0) + 1)} aria-label="+1" style={{ ...ROUND, background: accent.strong, color: '#fff' }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
          </button>
          <DecimalInput value={qty} onValue={onQty}
            style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700, width: 72, textAlign: 'center', border: 0, background: 'transparent', outline: 'none', color: '#0E1116', padding: '10px 0' }} />
          <button type="button" onClick={() => onQty(Math.max(0, (Number(qty) || 0) - 1))} aria-label="-1" style={{ ...ROUND, background: '#F1F1F3', color: '#0E1116' }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14"/></svg>
          </button>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {units.map(u => (
            <button key={u} type="button" onClick={() => onUnit(u)}
              style={{ height: 44, padding: '0 14px', border: `1.5px solid ${unit === u ? accent.strong : '#D5D2C8'}`, borderRadius: 22, background: unit === u ? accent.tint : '#fff', color: unit === u ? accent.ink : '#4A4F57', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
              {UNIT_I18N[u] ? tUnit(UNIT_I18N[u]) : u}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
