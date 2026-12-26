export function EField({ label, children, style }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 5, ...style }}>
      <label style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: '#5A5F68' }}>
        {label}
      </label>
      {children}
    </div>
  );
}

export const FIELD_INPUT = {
  width: '100%', boxSizing: 'border-box', height: 48, borderRadius: 14,
  border: 'none', background: '#fff', color: 'var(--m-ink)',
  padding: '0 14px', fontSize: 15, fontFamily: 'inherit', outline: 'none',
  boxShadow: 'inset 0 1px 0 #fff, 0 10px 24px -8px rgba(0,0,0,0.12), 0 2px 6px -1px rgba(0,0,0,0.07)',
};
