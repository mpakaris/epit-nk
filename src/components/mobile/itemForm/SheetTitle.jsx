export default function SheetTitle({ title, closeLabel, onClose }) {
  return (
    <div style={{ position: 'sticky', top: 0, zIndex: 2, background: 'var(--m-sheet, #F5F5F5)', paddingBottom: 8, marginBottom: -4, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
      <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 23, fontWeight: 700, color: '#0E1116' }}>{title}</span>
      <button type="button" onClick={onClose} aria-label={closeLabel} style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: '#EFEDE6', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
      </button>
    </div>
  );
}
