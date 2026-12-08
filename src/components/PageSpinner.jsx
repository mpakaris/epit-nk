'use client';

import useMobile from '@/hooks/useMobile';

const IcoMenu = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 7h16M4 12h16M4 17h16"/>
  </svg>
);

export default function PageSpinner() {
  const isMobile = useMobile();

  if (isMobile) {
    return (
      <div style={{
        position: 'fixed',
        inset: 0,
        background: '#EDEBE5',
        display: 'flex',
        flexDirection: 'column',
        zIndex: 100,
      }}>
        {/* Header */}
        <div style={{
          flexShrink: 0,
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          padding: 'calc(env(safe-area-inset-top) + 10px) 16px 0 20px',
          height: 'calc(env(safe-area-inset-top) + 56px)',
          boxSizing: 'border-box',
        }}>
          <span style={{
            fontFamily: "'Bricolage Grotesque', sans-serif",
            fontSize: 22,
            fontWeight: 700,
            letterSpacing: '-0.02em',
            color: '#0E1116',
            paddingTop: 4,
          }}>
            okosszaki<span style={{ color: '#2F5BFF' }}>.</span>
          </span>
          <div style={{
            width: 44, height: 44, borderRadius: 22,
            background: '#0E1116',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: '#fff', opacity: 0.35,
            marginTop: 2,
          }}>
            {IcoMenu}
          </div>
        </div>

        {/* Spinner + message */}
        <div style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 20,
          paddingBottom: 'calc(env(safe-area-inset-bottom) + 80px)',
        }}>
          <div className="global-spinner" />
          <p style={{
            margin: 0,
            fontFamily: "'Plus Jakarta Sans', sans-serif",
            fontSize: 15,
            fontWeight: 600,
            color: '#5A6070',
            letterSpacing: '-0.01em',
          }}>
            Egy pillanat…
          </p>
        </div>
      </div>
    );
  }

  // Desktop: simple centered spinner inside the shell
  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '60vh',
      width: '100%',
    }}>
      <div className="global-spinner" />
    </div>
  );
}
