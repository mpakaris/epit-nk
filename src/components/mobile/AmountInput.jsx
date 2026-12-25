'use client';

// Whole money amount with grouped thousands (1.250.000 Ft). `value` is the plain digits.
export default function AmountInput({ value, onChange, currency, label, style }) {
  const shown = String(value || '').replace(/\D/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (
    <div style={{ position: 'relative' }}>
      <input
        type="text"
        inputMode="numeric"
        aria-label={label}
        placeholder={label || '0'}
        value={shown}
        onChange={e => onChange(e.target.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 10))}
        style={{ ...style, width: '100%', boxSizing: 'border-box', paddingRight: 60 }}
      />
      <span aria-hidden="true" style={{ position: 'absolute', right: 16, top: '50%', transform: 'translateY(-50%)', fontSize: 16, fontWeight: 700, color: 'var(--m-neutral-text)', pointerEvents: 'none' }}>
        {!currency || currency === 'HUF' ? 'Ft' : currency}
      </span>
    </div>
  );
}
