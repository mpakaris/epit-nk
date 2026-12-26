const SPARKLE = 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z';

/** Body of the sheet shown while the AI works: a pulsing sparkle, a title, and a note below. */
export default function AiWorking({ title, color, halo, gap = 16, icon = SPARKLE, children }) {
  return (
    <>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 28, padding: '0 24px' }}>
        <div style={{ position: 'relative', width: 100, height: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: halo, animation: 'ai-ring 1.6s ease-in-out infinite' }} />
          <div style={{ width: 72, height: 72, borderRadius: '50%', background: color, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icon}/></svg>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap, textAlign: 'center' }}>
          <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 26, fontWeight: 700, color: '#0E1116', lineHeight: 1.1 }}>{title}</span>
          {children}
        </div>
      </div>
      <style>{`@keyframes ai-ring{0%,100%{transform:scale(1);opacity:.6}50%{transform:scale(1.35);opacity:.15}}`}</style>
    </>
  );
}
