'use client';

export default function QuoteDetailPreview({ data }) {
  if (!data) return null;

  const grandTotal = data.sections
    .reduce((sum, s) => sum + parseInt(s.subtotal.replace(/\s/g, ''), 10), 0)
    .toLocaleString('hu-HU');

  return (
    /* Outer: fills the lp-alt-media square, centres the phone */
    <div style={{
      width: '100%', height: '100%',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'linear-gradient(160deg,#f5f2fc 0%,#ddd5f5 100%)',
      fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
    }}>

      {/* Phone frame */}
      <div style={{
        width: '62%',
        aspectRatio: '9/19',
        background: '#111318',
        borderRadius: 36,
        padding: 6,
        boxShadow: '0 32px 64px -16px rgba(0,0,0,0.55), 0 4px 12px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.1)',
        display: 'flex', flexDirection: 'column',
        position: 'relative',
      }}>

        {/* Dynamic island */}
        <div style={{
          width: 72, height: 22,
          background: '#111318',
          borderRadius: 12,
          margin: '0 auto 4px',
          flexShrink: 0,
          zIndex: 1,
        }} />

        {/* Screen */}
        <div style={{
          flex: 1,
          borderRadius: 28,
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          background: '#f0f2f7',
        }}>

          {/* Purple document header */}
          <div style={{ background: '#6D3FD1', padding: '12px 14px 10px', flexShrink: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
              <span style={{ fontSize: 9, fontWeight: 700, color: 'rgba(255,255,255,0.6)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                {data.label}
              </span>
              <span style={{
                fontSize: 9, fontWeight: 700,
                background: 'rgba(255,255,255,0.18)', color: '#fff',
                padding: '2px 8px', borderRadius: 999,
              }}>
                Kiküldve
              </span>
            </div>
            <div style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontWeight: 700, fontSize: 12, color: '#fff', lineHeight: 1.3 }}>
              {data.title}
            </div>
          </div>

          {/* Sections */}
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2, padding: '6px 6px 0', overflowY: 'hidden' }}>
            {data.sections.map((section, si) => (
              <div key={si} style={{ background: '#fff', borderRadius: 8, overflow: 'hidden', flexShrink: 0 }}>

                {/* Navy section header */}
                <div style={{
                  background: '#1e3a5f', padding: '6px 10px',
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                }}>
                  <span style={{ fontWeight: 800, fontSize: 10, color: '#fff' }}>{section.name}</span>
                  <span style={{
                    fontSize: 9, fontWeight: 700, fontFamily: 'monospace',
                    background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)',
                    color: 'rgba(255,255,255,0.9)', padding: '1px 6px', borderRadius: 999,
                  }}>
                    {section.subtotal} Ft
                  </span>
                </div>

                {/* Light blue sub-row */}
                <div style={{ background: '#eef2ff', padding: '2px 10px' }}>
                  <span style={{ fontSize: 8.5, fontWeight: 600, color: '#1e3a5f' }}>{section.items.length} tétel</span>
                </div>

                {/* Line items */}
                <div style={{ padding: '3px 10px 6px' }}>
                  {section.items.map((item, ii) => (
                    <div key={ii} style={{
                      display: 'flex', alignItems: 'center', gap: 6,
                      padding: '3px 0',
                      borderBottom: ii < section.items.length - 1 ? '1px solid #f0f2f5' : 'none',
                    }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: 9.5, color: '#0f1623', lineHeight: 1.3 }}>{item.desc}</div>
                        <div style={{ fontSize: 8.5, color: '#8691a0', marginTop: 1 }}>{item.qty} · {item.unit} Ft</div>
                      </div>
                      <span style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: 9.5, color: '#0f1623', flexShrink: 0 }}>
                        {item.total} Ft
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Net total footer */}
          <div style={{
            background: '#fff', borderTop: '1.5px solid #e4e8f0',
            padding: '7px 14px',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            flexShrink: 0,
          }}>
            <span style={{ fontSize: 8.5, fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              {data.netTotal}
            </span>
            <span style={{ fontFamily: 'monospace', fontWeight: 800, fontSize: 13, color: '#0f1623' }}>
              {grandTotal} Ft
            </span>
          </div>

        </div>
      </div>
    </div>
  );
}
