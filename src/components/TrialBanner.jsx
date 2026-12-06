'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import useMobile from '@/hooks/useMobile';
import { useApp } from '@/context/AppContext';

const CLOCK_ICON = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="10"/>
    <polyline points="12 6 12 12 16 14"/>
  </svg>
);

function formatTrialEnd(dateStr, locale) {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleDateString(
    locale === 'de' ? 'de-DE' : locale === 'en' ? 'en-GB' : 'hu-HU',
    { year: 'numeric', month: 'short', day: 'numeric' },
  );
}

// Desktop variant — rendered inside the sidebar between nav and user card.
export function TrialBannerDesktop() {
  const t = useTranslations('common');
  const { currentUser, isDemoMode } = useApp();
  if (!currentUser || currentUser.subscription_tier !== 'trial') return null;

  const href      = `${isDemoMode ? '/demo' : ''}/elofizetes`;
  const expiresOn = formatTrialEnd(currentUser.trial_ends_at, currentUser.locale);

  return (
    <div style={{
      margin: '0 0 8px',
      padding: '10px 12px',
      borderRadius: 16,
      background: '#FFF7E6',
      border: '1px solid #FDE68A',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, color: '#92400E' }}>
        {CLOCK_ICON}
        <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase' }}>
          {t('trialBannerKicker')}
        </span>
      </div>
      {expiresOn && (
        <div style={{ fontSize: 12, fontWeight: 600, color: '#78350F', lineHeight: 1.4, marginBottom: 8 }}>
          {t('trialBannerExpires', { date: expiresOn })}
        </div>
      )}
      <Link
        href={href}
        style={{
          display: 'block',
          textAlign: 'center',
          padding: '7px 12px',
          borderRadius: 20,
          background: '#92400E',
          color: '#fff',
          fontSize: 12,
          fontWeight: 700,
          textDecoration: 'none',
        }}
      >
        {t('trialBannerBtn')}
      </Link>
    </div>
  );
}

// Mobile variant — fixed chip above the dock.
export function TrialBannerMobile() {
  const t = useTranslations('common');
  const { currentUser, isDemoMode } = useApp();
  const isMobile = useMobile();
  if (!isMobile || !currentUser || currentUser.subscription_tier !== 'trial') return null;

  const href      = `${isDemoMode ? '/demo' : ''}/elofizetes`;
  const expiresOn = formatTrialEnd(currentUser.trial_ends_at, currentUser.locale);

  return (
    <Link
      href={href}
      style={{
        position: 'fixed',
        bottom: 'calc(env(safe-area-inset-bottom) + 80px)',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 18,
        display: 'inline-flex',
        alignItems: 'center',
        gap: 7,
        padding: '9px 16px',
        borderRadius: 999,
        background: '#92400E',
        color: '#fff',
        fontSize: 13,
        fontWeight: 700,
        textDecoration: 'none',
        whiteSpace: 'nowrap',
        boxShadow: '0 4px 16px rgba(146,64,14,0.45)',
      }}
    >
      {CLOCK_ICON}
      {t('trialBannerChip', { date: expiresOn })}
    </Link>
  );
}
