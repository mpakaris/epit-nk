const BOX = 'M20 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2z';
const ONE_LINE = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };

export default function ProductResultCard({ product: p, onPick }) {
  return (
    <div style={{ display: 'flex', borderRadius: 16, overflow: 'hidden', background: '#fff', boxShadow: '0 2px 8px -3px rgba(0,0,0,0.18)', flexShrink: 0 }}>
      {p.image_url ? (
        <a href={p.product_url || '#'} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}
          style={{ width: 68, flexShrink: 0, display: 'flex', alignItems: 'stretch', textDecoration: 'none' }}>
          <img src={p.image_url} alt={p.name} style={{ width: 68, height: '100%', minHeight: 68, objectFit: 'cover', display: 'block' }} />
        </a>
      ) : (
        <div style={{ width: 68, minHeight: 68, flexShrink: 0, background: '#F1F1F3', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#C0BDB8" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={BOX}/><path d="M16 3H8l-2 4h12z"/></svg>
        </div>
      )}
      <button type="button" onClick={() => onPick(p)}
        style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', background: 'transparent', border: 0, cursor: 'pointer', textAlign: 'left' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ ...ONE_LINE, fontSize: 12, fontWeight: 700, color: '#0E1116', lineHeight: 1.3 }}>{p.name}</div>
          {p.brand && <div style={{ fontSize: 11, color: '#8A8F97', marginTop: 2 }}>{p.brand}</div>}
          {p.pricing_sources?.name && <div style={{ fontSize: 10, color: '#B0ADA6', marginTop: 2 }}>{p.pricing_sources.name}</div>}
        </div>
        {p.price_brutto != null && (
          <div style={{ flexShrink: 0, textAlign: 'right' }}>
            <div style={{ fontSize: 13, fontWeight: 800, color: '#0E1116', whiteSpace: 'nowrap' }}>{Number(p.price_brutto).toLocaleString('hu-HU')} Ft</div>
            <div style={{ fontSize: 10, color: '#8A8F97', whiteSpace: 'nowrap' }}>/{p.price_unit || 'db'}</div>
          </div>
        )}
      </button>
    </div>
  );
}
