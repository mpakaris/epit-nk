/** options: [{ key, label, color }] shown three per row. */
export default function TypeGrid({ options, value, onChange }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
      {options.map(o => {
        const on = value === o.key;
        return (
          <button key={o.key} type="button" onClick={() => onChange(o.key)}
            style={{ height: 44, border: 0, borderRadius: 22, background: on ? o.color : '#fff', color: on ? '#fff' : '#5A5F68', fontSize: 13, fontWeight: 700, cursor: 'pointer', boxShadow: on ? 'none' : '0 1px 3px rgba(0,0,0,0.08)' }}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
