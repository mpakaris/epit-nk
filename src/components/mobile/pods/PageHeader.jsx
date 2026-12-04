'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';

export default function PageHeader({ onMessages, onNotifications, onMenu, msgCount = 0, notifCount = 0, compact: compactProp }) {
  const t = useTranslations('mobilePods');
  const { isDemoMode } = useApp();

  const [scrollCompact, setScrollCompact] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrollCompact(window.scrollY > 48);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const compact = compactProp !== undefined ? compactProp : scrollCompact;

  const IcoBell = (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 17V11a6 6 0 0112 0v6l1.5 2h-15zM10 21h4"/>
    </svg>
  );
  const IcoMenu = (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 7h16M4 12h16M4 17h16"/>
    </svg>
  );

  const btnSize   = compact ? 38 : 44;
  const btnRadius = compact ? 19 : 22;
  const notifBg   = compact ? 'rgba(255,255,255,0.14)' : 'var(--m-card)';
  const notifFg   = compact ? '#fff'                   : 'var(--m-ink)';
  const badgeBdr  = compact ? '2px solid rgba(14,17,22,0.88)' : '2px solid var(--m-canvas)';
  const menuBg    = compact ? 'rgba(255,255,255,0.22)' : 'var(--m-ink)';

  const actions = (
    <div style={{ display: 'flex', gap: 6 }}>
      <button
        onClick={onNotifications}
        aria-label={t('notifications') + (notifCount > 0 ? `, ${notifCount} ${t('unread')}` : '')}
        style={{ position: 'relative', width: btnSize, height: btnSize, borderRadius: btnRadius, border: 0, background: notifBg, color: notifFg, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
      >
        {IcoBell}
        {notifCount > 0 && (
          <span style={{ position: 'absolute', top: -3, right: -3, minWidth: 18, height: 18, padding: '0 4px', boxSizing: 'border-box', borderRadius: 9, background: 'var(--m-ink)', color: '#fff', border: badgeBdr, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 700 }}>
            {notifCount}
          </span>
        )}
      </button>

      <button
        onClick={onMenu}
        aria-label={t('menu')}
        style={{ width: btnSize, height: btnSize, borderRadius: btnRadius, border: 0, background: menuBg, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
      >
        {IcoMenu}
      </button>
    </div>
  );

  return (
    <>
      {/* Full header — absolute, scrolls away */}
      <div style={{
        position: 'absolute', left: 0, right: 0, top: 0, zIndex: 15,
        height: 'calc(env(safe-area-inset-top) + 56px)',
        boxSizing: 'border-box',
        padding: 'calc(env(safe-area-inset-top) + 10px) 16px 0 20px',
        background: 'var(--m-canvas)',
        display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
        // Hide when compact so it doesn't peek behind the sticky header
        opacity: compact ? 0 : 1,
        pointerEvents: compact ? 'none' : 'auto',
        transition: 'opacity 0.15s',
      }}>
        <Link
          href={isDemoMode ? '/demo/dashboard' : '/dashboard'}
          style={{ paddingTop: 4, textDecoration: 'none', fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--m-ink, #0E1116)' }}
        >
          okosszaki<span style={{ color: '#2F5BFF' }}>.</span>
        </Link>
        {actions}
      </div>

      {/* Compact sticky header — slides down from top on scroll */}
      <div style={{
        position: 'fixed', left: 0, right: 0, top: 0, zIndex: 25,
        height: 'calc(env(safe-area-inset-top) + 48px)',
        boxSizing: 'border-box',
        padding: 'calc(env(safe-area-inset-top) + 5px) 14px 5px',
        background: 'rgba(14,17,22,0.88)',
        backdropFilter: 'blur(14px)',
        WebkitBackdropFilter: 'blur(14px)',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        transform: compact ? 'translateY(0)' : 'translateY(-110%)',
        transition: 'transform 0.22s cubic-bezier(0.4,0,0.2,1)',
        boxShadow: compact ? '0 1px 0 rgba(255,255,255,0.06)' : 'none',
      }}>
        <Link
          href={isDemoMode ? '/demo/dashboard' : '/dashboard'}
          style={{ textDecoration: 'none', fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 17, fontWeight: 700, letterSpacing: '-0.02em', color: '#fff' }}
        >
          okosszaki<span style={{ color: '#6F93FF' }}>.</span>
        </Link>
        {actions}
      </div>
    </>
  );
}
