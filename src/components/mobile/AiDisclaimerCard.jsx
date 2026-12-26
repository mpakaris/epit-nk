export function AiDisclaimerCard({ text }) {
  return (
    <div style={{ background: '#FFF3E0', border: '1.5px solid #F59E0B', borderRadius: 16, padding: '14px 16px', display: 'flex', gap: 12, alignItems: 'flex-start', width: '100%', boxSizing: 'border-box', maxWidth: 320 }}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#D97706" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0, marginTop: 1 }}>
        <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
        <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
      </svg>
      <span style={{ fontSize: 13, fontWeight: 600, color: '#78350F', lineHeight: 1.5, textAlign: 'left' }}>{text}</span>
    </div>
  );
}
