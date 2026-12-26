'use client';

import { useTranslations } from 'next-intl';
import CrashScreen from '@/components/feedback/CrashScreen';
import { useApp } from '@/context/AppContext';
import { usePathname } from 'next/navigation';
import WelcomeModal from '@/components/WelcomeModal';
import { PUBLIC_PREFIXES, PUBLIC_EXACT } from '@/lib/publicRoutes';

const IcoMenu = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 7h16M4 12h16M4 17h16"/>
  </svg>
);

export default function LoadingGate({ children }) {
  const { loading, dataReady, loadError, showWelcome, logout } = useApp();
  const t = useTranslations('feedback');
  const pathname = usePathname();
  const isPublic = PUBLIC_EXACT.includes(pathname) || PUBLIC_PREFIXES.some(prefix => pathname.startsWith(prefix));

  // Block render until BOTH the auth check (loading) and the data fetch (dataReady) are done.
  // Without checking dataReady, there is a brief window where loading=false but dataReady=false
  // and per-page guards would flash "Betöltés..." before the gate fires.
  if (!isPublic && !loading && loadError && !dataReady) {
    // A reload repeats the whole startup, for the profile as well as for the data.
    return (
      <CrashScreen
        title={t('loadFailed')}
        action={t('retry')}
        onAction={() => window.location.reload()}
        link={{ href: '/', label: t('signOut'), onClick: (e) => { e.preventDefault(); logout(); } }}
      />
    );
  }

  if (!isPublic && (loading || !dataReady)) {
    return (
      <div style={{
        position: 'fixed',
        inset: 0,
        background: '#EDEBE5',
        zIndex: 9999,
        display: 'flex',
        flexDirection: 'column',
      }}>
        {/* Header — logo + disabled menu button */}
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

        {/* Centered spinner + message */}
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

  return (
    <>
      {children}
      {showWelcome ? <WelcomeModal /> : null}
    </>
  );
}
