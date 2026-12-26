const PILL = { flex: 1, height: 34, border: 0, borderRadius: 17, background: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 };
const BOX = 'M20 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2z';

/** The product linked to a material line, or the button that opens the search. */
export default function LinkedProduct({ product, onSearch, onUnlink, labels }) {
  if (!product.id) {
    return (
      <button type="button" onClick={onSearch}
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, height: 44, flexShrink: 0, border: '1.5px solid #D5D2C8', borderRadius: 22, background: '#fff', color: '#5A5F68', fontSize: 14, fontWeight: 700, cursor: 'pointer', width: '100%' }}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/></svg>
        {labels.search}
      </button>
    );
  }
  return (
    <div style={{ borderRadius: 14, border: '1.5px solid #C7D2FE', background: '#EEF2FF', overflow: 'hidden', flexShrink: 0 }}>
      <a href={product.url || undefined} target="_blank" rel="noopener noreferrer" onClick={e => { if (!product.url) e.preventDefault(); }}
        style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', textDecoration: 'none', cursor: product.url ? 'pointer' : 'default' }}>
        {product.image ? (
          <img src={product.image} alt={product.name || ''} style={{ width: 48, height: 48, borderRadius: 8, objectFit: 'cover', flexShrink: 0, display: 'block' }} />
        ) : (
          <div style={{ width: 48, height: 48, borderRadius: 8, background: '#C7D2FE', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#3B5BDB" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={BOX}/><path d="M16 3H8l-2 4h12z"/></svg>
          </div>
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#3B5BDB', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 2 }}>{labels.linked}</div>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#1E3A5F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{product.name}</div>
        </div>
        {product.url && (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#3B5BDB" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" style={{ flexShrink: 0 }}><path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6M15 3h6v6M10 14L21 3"/></svg>
        )}
      </a>
      <div style={{ display: 'flex', gap: 6, padding: '0 10px 10px' }}>
        <button type="button" onClick={onSearch} style={{ ...PILL, color: '#3B5BDB' }}>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>
          {labels.swap}
        </button>
        <button type="button" onClick={onUnlink} style={{ ...PILL, color: '#B71C1C' }}>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
          {labels.unlink}
        </button>
      </div>
    </div>
  );
}
